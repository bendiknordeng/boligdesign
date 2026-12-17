import { useEffect, useMemo, useRef, useState } from "react";
import { Line } from "@react-three/drei";
import { Label } from "./Labels";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Home, Level, Vec2, Vec3 } from "../model/types";
import { bounds, interiorPoint, polygonArea } from "../model/geometry";
import { roomClearMetrics } from "../model/areas";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import type { PropDef } from "../props/engine";
import { openingDefaults, levelHeight, wallFrame, wallSides, wallThickness } from "./architecture";
import { useActiveLevel } from "./useHome";
import { wasDrag } from "./dragGuard";
import { targetKey } from "./ArchView";
import { accessLayout } from "./Site";
import { fmtCm, fmtDimsCm, itemClearances, itemDimensions } from "./dimensions";

const fmt = (m: number) => m.toFixed(2).replace(".", ",");

export function RoomLabels({ home, level, showDims }: { home: Home; level: Level; showDims: boolean }) {
  const view = useApp((s) => s.view);
  const set = useApp((s) => s.set);
  return (
    <>
      {level.rooms
        .filter((r) => !r.hideLabel)
        .map((r) => {
          const p = interiorPoint(r.polygon);
          const m = roomClearMetrics(home, level, r);
          const area = r.reportedArea ?? m.netArea;
          const rectangular = Math.abs(m.clearWidth * m.clearLength - m.netArea) < 0.08 && m.clearWidth >= 2.2;
          return (
            <Label key={r.id} position={[p[0], level.elevation + 0.05, -p[1]]} priority={10}>
              <button
                className={`room-label ${view === "plan" ? "plan" : ""}`}
                onClick={(e) => (e.detail === 0 || !wasDrag()) && set({ selection: { kind: "room", level: level.id, id: r.id } })}
              >
                <span className="room-name">{r.name}</span>
                {showDims && (
                  <span className="room-area">
                    {area.toFixed(r.reportedArea === undefined ? 1 : 2).replace(".", ",")} m²<span className="room-sides">{rectangular && view === "plan" ? ` · ${m.clearWidth.toFixed(1).replace(".", ",")}×${m.clearLength.toFixed(1).replace(".", ",")}` : ""}</span>
                  </span>
                )}
              </button>
            </Label>
          );
        })}
    </>
  );
}

/** Etiketter for svalgang, heis og trapp (på leilighetens gulvnivå). */
export function AccessLabels({ home }: { home: Home }) {
  const acc = accessLayout(home);
  if (!acc) return null;
  return (
    <>
      {acc.labels.map((l) => (
        <Label key={l.text} position={[l.at[0], 0.05, -l.at[1]]} priority={4}>
          <div className="room-label access">
            <div className="room-name">{l.text}</div>
          </div>
        </Label>
      ))}
    </>
  );
}

/** Målsetting av yttervegger + dørslag i plan. */
export function PlanDimensions({ home, level }: { home: Home; level: Level }) {
  const y = level.elevation + levelHeight(home, level) + 0.1;
  const items = useMemo(() => {
    const out: { key: string; a: Vec3; b: Vec3; ticks: [Vec3, Vec3][]; label: string; mid: Vec3 }[] = [];
    for (const w of level.walls ?? []) {
      const s = wallSides(home, level, w);
      if (!s.exterior) continue;
      const t = wallThickness(w, home, level);
      const f = wallFrame(w, 0);
      const outSign = s.leftExterior ? 1 : -1;
      const off = t / 2 + 0.55;
      const n: Vec2 = [f.left[0] * outSign * off, f.left[1] * outSign * off];
      const a: Vec2 = [w.from[0] + n[0], w.from[1] + n[1]];
      const b: Vec2 = [w.to[0] + n[0], w.to[1] + n[1]];
      const tk = 0.12;
      const tn: Vec2 = [f.left[0] * tk, f.left[1] * tk];
      const v = (p: Vec2): Vec3 => [p[0], y, -p[1]];
      out.push({
        key: w.id,
        a: v(a),
        b: v(b),
        ticks: [
          [v([a[0] - tn[0], a[1] - tn[1]]), v([a[0] + tn[0], a[1] + tn[1]])],
          [v([b[0] - tn[0], b[1] - tn[1]]), v([b[0] + tn[0], b[1] + tn[1]])],
        ],
        label: fmt(f.L),
        mid: v([(a[0] + b[0]) / 2 + n[0] * 0.35, (a[1] + b[1]) / 2 + n[1] * 0.35]),
      });
    }
    return out;
  }, [home, level, y]);

  const arcs = useMemo(() => {
    const out: { key: string; pts: Vec3[] }[] = [];
    const H = levelHeight(home, level);
    for (const w of level.walls ?? []) {
      const f = wallFrame(w, 0);
      const t = wallThickness(w, home, level);
      for (const o of w.openings ?? []) {
        if (!["door", "doubleDoor"].includes(o.type)) continue;
        openingDefaults(o, H);
        const leaves = o.type === "doubleDoor" ? 2 : 1;
        const lw = o.width / leaves;
        const swing = o.swing === "right" ? -1 : 1;
        for (let k = 0; k < leaves; k++) {
          const hingeLeft = leaves === 2 ? k === 0 : (o.hinge ?? "left") === "left";
          const s0 = hingeLeft ? o.at - o.width / 2 : o.at + o.width / 2;
          const dirSign = hingeLeft ? 1 : -1;
          const hinge: Vec2 = [w.from[0] + f.dir[0] * s0 + f.left[0] * swing * (t / 2), w.from[1] + f.dir[1] * s0 + f.left[1] * swing * (t / 2)];
          const pts: Vec3[] = [[hinge[0], 0, -hinge[1]]];
          for (let i = 0; i <= 16; i++) {
            const a = (i / 16) * (Math.PI / 2);
            const along = Math.cos(a) * lw * dirSign;
            const across = Math.sin(a) * lw * swing;
            pts.push([hinge[0] + f.dir[0] * along + f.left[0] * across, 0, -(hinge[1] + f.dir[1] * along + f.left[1] * across)]);
          }
          pts.push(pts[0]);
          out.push({ key: `${o.id}-${k}`, pts: pts.map((p) => [p[0], level.elevation + 0.02, p[2]] as Vec3) });
        }
      }
    }
    return out;
  }, [home, level]);

  return (
    <>
      {items.map((d) => (
        <group key={d.key}>
          <Line points={[d.a, d.b]} color="#4a4a52" lineWidth={1} />
          {d.ticks.map((tk, i) => (
            <Line key={i} points={tk} color="#4a4a52" lineWidth={1.4} />
          ))}
          <Label position={d.mid} priority={5}>
            <div className="dim-label">{d.label}</div>
          </Label>
        </group>
      ))}
      {arcs.map((a) => (
        <Line key={a.key} points={a.pts} color="#6b6b75" lineWidth={0.8} dashed dashSize={0.08} gapSize={0.05} />
      ))}
    </>
  );
}

/** Ramme rundt valgt element + eksakte lokale mål og fri passasje (klaring) rundt valgt møbel. */
export function SelectionBox({ home, props }: { home: Home; props: Map<string, PropDef> }) {
  const selection = useApp((s) => s.selection);
  const propGen = useData((s) => s.propGeneration);
  const { scene } = useThree();
  const [box, setBox] = useState<THREE.Box3 | null>(null);
  useEffect(() => {
    if (!selection) {
      setBox(null);
      return;
    }
    const update = () => {
      const obj = scene.getObjectByName(targetKey(selection));
      if (!obj) return setBox(null);
      const b = new THREE.Box3().setFromObject(obj);
      setBox(b.isEmpty() ? null : b);
    };
    update();
    const id = setInterval(update, 600);
    return () => clearInterval(id);
  }, [selection, scene]);

  const itemContext = useMemo(() => {
    if (!selection || selection.kind !== "item") return null;
    const level = home.levels.find((l) => l.id === selection.level);
    const item = level?.items?.find((i) => i.id === selection.id);
    if (!level || !item) return null;
    const def = props.get(item.prop);
    const dims = itemDimensions(def, item, propGen);
    const clearances = itemClearances(home, level, item, props, propGen).filter((c) => c.dist >= 0.04);
    return { dims, clearances };
  }, [home, props, selection, propGen]);

  if (!box || !selection || selection.kind === "ground") return null;
  const { min, max } = box;
  const size = box.getSize(new THREE.Vector3());
  // Hjørneklammer i stedet for full boks – roligere
  const lx = Math.min(0.22, size.x * 0.25);
  const ly = Math.min(0.22, size.y * 0.25);
  const lz = Math.min(0.22, size.z * 0.25);
  const brackets: Vec3[][] = [];
  for (const x of [min.x, max.x])
    for (const y of [min.y, max.y])
      for (const z of [min.z, max.z]) {
        const sx = x === min.x ? 1 : -1;
        const sy = y === min.y ? 1 : -1;
        const sz = z === min.z ? 1 : -1;
        brackets.push([[x + sx * lx, y, z], [x, y, z], [x, y + sy * ly, z]]);
        brackets.push([[x, y, z], [x, y, z + sz * lz]]);
      }

  const dimsLabel = itemContext?.dims
    ? fmtDimsCm(itemContext.dims.w, itemContext.dims.d, itemContext.dims.h)
    : fmtDimsCm(size.x, size.z, size.y);

  return (
    <group>
      {brackets.map((pts, i) => (
        <Line key={i} points={pts} color="#1d1c19" lineWidth={1.4} transparent opacity={0.75} depthTest={false} renderOrder={10} />
      ))}
      {selection.kind === "item" && (
        <>
          <Label position={[(min.x + max.x) / 2, min.y, max.z]} priority={20}>
            <div className="sel-dims">{dimsLabel}</div>
          </Label>
          {itemContext?.clearances.map((c) => {
            const tight = c.dist < 0.6;
            const color = tight ? "#c85a32" : "#3a6b5c";
            const mid: Vec3 = [(c.from[0] + c.to[0]) / 2, c.y + 0.02, -(c.from[1] + c.to[1]) / 2];
            return (
              <group key={`clr-${c.dir}`}>
                <Line
                  points={[
                    [c.from[0], c.y, -c.from[1]],
                    [c.to[0], c.y, -c.to[1]],
                  ]}
                  color={color}
                  lineWidth={1.3}
                  dashed
                  dashSize={0.07}
                  gapSize={0.05}
                  depthTest={false}
                  renderOrder={11}
                />
                <Label position={mid} priority={15}>
                  <div className={`clr-label ${tight ? "tight" : ""}`}>{fmtCm(c.dist)}</div>
                </Label>
              </group>
            );
          })}
        </>
      )}
    </group>
  );
}

/** Interaktivt målebånd (R): klikk punkt A og B i Plan eller 3D for eksakt avstand. */
export function MeasureTool({ level }: { level: Level | undefined }) {
  const active = useApp((s) => s.measureMode);
  const { gl, camera, scene, invalidate } = useThree();
  const [pts, setPts] = useState<[THREE.Vector3 | null, THREE.Vector3 | null]>([null, null]);
  const [hover, setHover] = useState<THREE.Vector3 | null>(null);
  const ptsRef = useRef(pts);
  ptsRef.current = pts;

  useEffect(() => {
    if (!active) {
      setPts([null, null]);
      setHover(null);
      return;
    }
    const el = gl.domElement;
    const surface = el.parentElement ?? el;
    const prevCursor = surface.style.cursor;
    surface.style.cursor = "crosshair";
    const ray = new THREE.Raycaster();
    const planeY = level?.elevation ?? 0;
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);

    const pick = (e: PointerEvent): THREE.Vector3 | null => {
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(scene.children, true);
      for (const h of hits) {
        const obj = h.object as THREE.Mesh;
        if (!obj.isMesh || !obj.visible) continue;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat && (mat.colorWrite === false || mat.transparent)) continue;
        return h.point.clone();
      }
      const p = new THREE.Vector3();
      return ray.ray.intersectPlane(floorPlane, p) ? p : null;
    };

    const onClick = (e: PointerEvent) => {
      if (e.button !== 0 || wasDrag()) return;
      if (e.target !== el && e.target !== surface) return;
      const p = pick(e);
      if (!p) return;
      const [a, b] = ptsRef.current;
      if (!a || b) setPts([p, null]);
      else setPts([a, p]);
      invalidate();
    };
    const onMove = (e: PointerEvent) => {
      const [a, b] = ptsRef.current;
      if (!a || b) return;
      const p = pick(e);
      if (p) {
        setHover(p);
        invalidate();
      }
    };
    surface.addEventListener("pointerup", onClick);
    surface.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      surface.style.cursor = prevCursor;
      surface.removeEventListener("pointerup", onClick);
      surface.removeEventListener("pointermove", onMove);
    };
  }, [active, gl, camera, scene, level?.elevation, invalidate]);

  if (!active || !pts[0]) return null;
  const a = pts[0];
  const b = pts[1] ?? hover;
  const dist = b ? a.distanceTo(b) : 0;
  const horiz = b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
  const dy = b ? Math.abs(b.y - a.y) : 0;
  const mid: Vec3 = b ? [(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.08, (a.z + b.z) / 2] : [a.x, a.y + 0.08, a.z];

  return (
    <group>
      <mesh position={a} renderOrder={15}>
        <sphereGeometry args={[0.045, 12, 12]} />
        <meshBasicMaterial color="#c85a32" depthTest={false} />
      </mesh>
      {b && (
        <>
          <mesh position={b} renderOrder={15}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshBasicMaterial color="#c85a32" depthTest={false} />
          </mesh>
          <Line
            points={[
              [a.x, a.y, a.z],
              [b.x, b.y, b.z],
            ]}
            color="#c85a32"
            lineWidth={2.2}
            depthTest={false}
            renderOrder={14}
          />
          <Label position={mid} priority={40}>
            <div className="measure-label">
              {dist >= 1 ? `${fmt(dist)} m` : fmtCm(dist)}
              {dist >= 1 && <span className="measure-sub"> ({fmtCm(dist)})</span>}
              {dy > 0.03 && horiz > 0.03 && <span className="measure-sub"> · Δh {fmtCm(dy)}</span>}
            </div>
          </Label>
        </>
      )}
    </group>
  );
}

/** Nåler for annotasjoner (fra appen) og designnotater (fra boligfila). */
export function AnnotationPins({ home }: { home: Home }) {
  const annotations = useApp((s) => s.annotations);
  const versionId = useApp((s) => s.versionId);
  const set = useApp((s) => s.set);
  const { level, all } = useActiveLevel(home);
  const open = annotations.filter((a) => a.status === "open" && a.version === versionId &&
    (!a.target.level || all || level?.id === a.target.level));
  return (
    <>
      {open.map((a) => {
        const idx = annotations.indexOf(a) + 1;
        return (
          <Label key={a.id} position={a.point} priority={30}>
            <button className="pin" aria-label={a.text} onClick={(e) => (e.detail === 0 || !wasDrag()) && set({ selection: { ...a.target, point: a.point } })}>
              <span className="pin-dot" />
              <span className="pin-text">
                <b>{idx}</b> {a.text}
              </span>
            </button>
          </Label>
        );
      })}

    </>
  );
}
