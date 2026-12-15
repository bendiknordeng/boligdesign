import { useEffect, useMemo, useState } from "react";
import { Line } from "@react-three/drei";
import { Label } from "./Labels";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Home, Level, Vec2, Vec3 } from "../model/types";
import { bounds, interiorPoint, polygonArea, roomArea } from "../model/geometry";
import { useApp } from "../state/store";
import { openingDefaults, levelHeight, wallFrame, wallSides, wallThickness } from "./architecture";
import { useActiveLevel } from "./useHome";
import { wasDrag } from "./dragGuard";
import { targetKey } from "./ArchView";
import { accessLayout } from "./Site";

const fmt = (m: number) => m.toFixed(2).replace(".", ",");

export function RoomLabels({ level, showDims }: { level: Level; showDims: boolean }) {
  const view = useApp((s) => s.view);
  const set = useApp((s) => s.set);
  return (
    <>
      {level.rooms
        .filter((r) => !r.hideLabel)
        .map((r) => {
          const p = interiorPoint(r.polygon);
          const area = roomArea(r);
          const b = bounds(r.polygon);
          const rectangular = Math.abs(b.w * b.h - Math.abs(polygonArea(r.polygon))) < 0.05 && b.w >= 2.8;
          return (
            <Label key={r.id} position={[p[0], level.elevation + 0.05, -p[1]]} priority={10}>
              <button
                className={`room-label ${view === "plan" ? "plan" : ""}`}
                onClick={(e) => (e.detail === 0 || !wasDrag()) && set({ selection: { kind: "room", level: level.id, id: r.id } })}
              >
                <span className="room-name">{r.name}</span>
                {showDims && (
                  <span className="room-area">
                    {area.toFixed(r.reportedArea === undefined ? 1 : 2).replace(".", ",")} m²<span className="room-sides">{rectangular && view === "plan" ? ` · ${b.w.toFixed(1).replace(".", ",")}×${b.h.toFixed(1).replace(".", ",")}` : ""}</span>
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

/** Ramme rundt valgt element + mål på valgt møbel. */
export function SelectionBox() {
  const selection = useApp((s) => s.selection);
  const view = useApp((s) => s.view);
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
  return (
    <group>
      {brackets.map((pts, i) => (
        <Line key={i} points={pts} color="#1d1c19" lineWidth={1.4} transparent opacity={0.75} depthTest={false} renderOrder={10} />
      ))}
      {selection.kind === "item" && view !== "pov" && (
        <Label position={[(min.x + max.x) / 2, min.y, max.z]} priority={20}>
          <div className="sel-dims">
            {fmt(size.x)} × {fmt(size.z)} × {fmt(size.y)}
          </div>
        </Label>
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
