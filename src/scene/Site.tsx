import { useMemo } from "react";
import { difference } from "polyclip-ts";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Home, MaterialRef, SiteRoad, Vec2 } from "../model/types";
import { getMaterial } from "../materials/resolve";
import { archUVs, homeBounds, levelHeight, resolveDefaults } from "./architecture";
import { ensureCCW } from "../model/geometry";
import { select } from "./ArchView";
import { useApp } from "../state/store";

function prism(poly: Vec2[], bottom: number, top: number, holes: Vec2[][] = []): THREE.BufferGeometry {
  const shape = new THREE.Shape(ensureCCW(poly).map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path([...ensureCCW(h)].reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, top - bottom), bevelEnabled: false });
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  g.translate(0, bottom, 0);
  return g;
}

function flatPoly(poly: Vec2[], y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(ensureCCW(poly).map(([x, y2]) => new THREE.Vector2(x, y2)));
  const g = new THREE.ShapeGeometry(shape);
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  g.translate(0, y, 0);
  return g;
}

function roadRibbon(road: SiteRoad, y: number): THREE.BufferGeometry | null {
  const pts = road.path;
  if (pts.length < 2) return null;
  const hw = road.width / 2;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const g = new THREE.PlaneGeometry(len, road.width);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.atan2(dy, dx));
    g.translate((a[0] + b[0]) / 2, y, -(a[1] + b[1]) / 2);
    parts.push(g);
    if (i > 0) {
      const cap = new THREE.CircleGeometry(hw, 10);
      cap.rotateX(-Math.PI / 2);
      cap.translate(a[0], y, -a[1]);
      parts.push(cap);
    }
  }
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : (mergeGeometries(parts, false) ?? parts[0]);
}

export function Site({ home }: { home: Home }) {
  const site = home.site ?? {};
  const b = homeBounds(home);
  const size = site.groundSize ?? Math.max(260, Math.max(b.w, b.h) * 8);
  const bInfo = useMemo(() => buildingInfo(home), [home]);
  const groundY = site.groundElevation ?? bInfo?.ground ?? -0.02;
  const view = useApp((st) => st.view);
  const groundMat = view === "plan" ? "#e4e2dc" : (site.ground ?? "grass");

  const ground = useMemo(() => {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateX(-Math.PI / 2);
    g.translate(b.cx, groundY, -b.cy);
    return archUVs(g, groundMat);
  }, [size, b.cx, b.cy, groundY, groundMat]);

  const zones = useMemo(
    () =>
      (site.zones ?? [])
        .filter((z) => z.polygon.length >= 3)
        .map((z, i) => ({
          key: z.id ?? `z${i}`,
          geo: archUVs(flatPoly(z.polygon, groundY + 0.02 + (z.elevation ?? 0)), z.material),
          mat: z.material,
        })),
    [site.zones, groundY],
  );

  const roads = useMemo(
    () =>
      (site.roads ?? [])
        .map((r, i) => {
          const mat: MaterialRef = r.material ?? "#56585c";
          // Bredere veier ligger hårfint over gangveier, og hvert segment får ørlite offset mot z-fighting.
          const yOff = (r.width >= 5 ? 0.048 : 0.034) + (i % 7) * 0.0006;
          const raw = roadRibbon(r, groundY + yOff);
          if (!raw) return null;
          return { key: r.id ?? `r${i}`, geo: archUVs(raw, mat), mat };
        })
        .filter((x): x is NonNullable<typeof x> => !!x),
    [site.roads, groundY],
  );

  const buildings = useMemo(
    () =>
      (site.buildings ?? []).map((bd, i) => {
        const mat = bd.material ?? "render-grey";
        const baseY = (bd.base ?? groundY) as number;
        return { key: bd.id ?? `b${i}`, geo: archUVs(prism(bd.polygon, baseY, baseY + bd.height), ["roof-dark", mat]), mat };
      }),
    [site.buildings, groundY],
  );

  const host = useMemo(() => {
    const h = site.hostBuilding;
    if (!h) return null;
    const mat = h.material ?? "render-white";
    return { geo: archUVs(prism(h.polygon, h.bottom, h.top), ["roof-dark", mat]), mat };
  }, [site.hostBuilding]);

  return (
    <group>
      <mesh geometry={ground} material={getMaterial(groundMat)} receiveShadow onClick={view === "pov" ? undefined : (e) => select(e, { kind: "ground", id: "ground" })} />
      {view !== "plan" && zones.map((z) => (
        <mesh key={z.key} geometry={z.geo} material={getMaterial(z.mat)} receiveShadow />
      ))}
      {roads.map((r) => (
        <mesh key={r.key} geometry={r.geo} material={getMaterial(view === "plan" ? "#d9d6ce" : r.mat)} receiveShadow />
      ))}
      {buildings.map((bd) => (
        <mesh key={bd.key} geometry={bd.geo} material={view === "plan" ? getMaterial("#d2cec6") : [getMaterial("roof-dark"), getMaterial(bd.mat)]} castShadow receiveShadow />
      ))}
      {bInfo && <BuildingMass home={home} info={bInfo} />}
      {host && <mesh geometry={host.geo} material={[getMaterial("roof-dark"), getMaterial(host.mat)]} castShadow receiveShadow />}
      {(site.trees ?? []).map((t, i) => {
        const crown = t.crown ?? t.height * 0.48;
        const conifer = t.species === "pine" || t.species === "spruce";
        const trunkH = conifer ? t.height * 0.25 : t.height - crown * 0.85;
        const leafMat = getMaterial(t.species === "birch" ? "leaf-light" : "leaf");
        const leafDark = getMaterial("leaf-dark");
        const r = crown / 2;
        return (
          <group key={i} position={[t.at[0], groundY, -t.at[1]]}>
            <mesh position={[0, trunkH / 2, 0]} castShadow material={getMaterial(t.species === "birch" ? "bark-birch" : "bark")}>
              <cylinderGeometry args={[0.1, 0.19, trunkH, 7]} />
            </mesh>
            {conifer ? (
              <>
                <mesh position={[0, trunkH + (t.height - trunkH) * 0.32, 0]} castShadow material={leafDark}>
                  <coneGeometry args={[r, (t.height - trunkH) * 0.65, 9]} />
                </mesh>
                <mesh position={[0, trunkH + (t.height - trunkH) * 0.72, 0]} castShadow material={leafMat}>
                  <coneGeometry args={[r * 0.72, (t.height - trunkH) * 0.56, 9]} />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, t.height - r * 0.9, 0]} castShadow scale={[1.05, 0.86, 1.05]} material={leafMat}>
                  <icosahedronGeometry args={[r * 0.88, 1]} />
                </mesh>
                <mesh position={[r * 0.42, t.height - r * 1.1, r * 0.28]} castShadow scale={[0.85, 0.78, 0.85]} material={leafDark}>
                  <icosahedronGeometry args={[r * 0.72, 1]} />
                </mesh>
                <mesh position={[-r * 0.38, t.height - r * 1.05, -r * 0.3]} castShadow scale={[0.82, 0.76, 0.82]} material={leafMat}>
                  <icosahedronGeometry args={[r * 0.7, 1]} />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
}

export interface BuildingInfo {
  topOfBuilding: number;
  /** Byggets fotavtrykk som akse-justert boks (plan). */
  bbox: { minX: number; maxX: number; minY: number; maxY: number };
  fh: number;
  ground: number;
  footprint: Vec2[];
  hole: Vec2[];
  unitTop: number;
  unitFloors: number;
  floors: number;
  unitFloor: number;
  facade: MaterialRef;
}

/** Geometri for bygget en leilighet ligger i. */
export function buildingInfo(home: Home): BuildingInfo | null {
  const b = home.building;
  if (!b) return null;
  const D = resolveDefaults(home);
  const fh = b.floorHeight ?? 3;
  const pts: Vec2[] = home.levels.flatMap((l) => l.rooms.filter((r) => !r.outdoor).flatMap((r) => r.polygon));
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const t = D.exteriorWallThickness / 2;
  const [minX, maxX, minY, maxY] = [Math.min(...xs) - t, Math.max(...xs) + t, Math.min(...ys) - t, Math.max(...ys) + t];
  const hole: Vec2[] = [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
  const [ml, mr, mf, mb] = b.margin ?? [6, 6, 0, 4];
  const footprint = b.footprint ?? [
    [minX - ml, minY - mf],
    [maxX + mr, minY - mf],
    [maxX + mr, maxY + mb],
    [minX - ml, maxY + mb],
  ];
  const indoorTop = Math.max(...home.levels.filter((l) => l.rooms.some((r) => !r.outdoor)).map((l) => l.elevation + levelHeight(home, l)));
  const unitFloors = Math.max(1, Math.ceil((indoorTop + 0.01) / fh));
  const ground = -(b.unitFloor - 1) * fh;
  const topOfBuilding = ground + b.floors * fh;
  const fxs = footprint.map((p) => p[0]);
  const fys = footprint.map((p) => p[1]);
  return {
    topOfBuilding,
    bbox: { minX: Math.min(...fxs), maxX: Math.max(...fxs), minY: Math.min(...fys), maxY: Math.max(...fys) },
    fh,
    ground,
    footprint,
    hole: b.unitFootprint ?? hole,
    unitTop: Math.min(unitFloors * fh - D.slabThickness, topOfBuilding),
    unitFloors,
    floors: b.floors,
    unitFloor: b.unitFloor,
    facade: typeof b.facade === "object" ? { ...b.facade, textureScale: fh } : { base: b.facade ?? "facade-apartment", textureScale: fh },
  };
}

const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function massMaterial(hidden: boolean, plan: boolean, info: BuildingInfo): THREE.Material | THREE.Material[] {
  if (hidden) return SHADOW_ONLY;
  if (plan) return getMaterial("#d9d5cc");
  return [getMaterial("roof-dark"), getMaterial(info.facade)];
}

/** Plan-tegnet utstrekning av svalgang + tårn (for kamerautsnitt og etiketter). */
export function accessLayout(home: Home) {
  const info = buildingInfo(home);
  const b = home.building;
  if (!info || !b) return null;
  const side = b.gallery?.side ?? "up";
  const d = b.gallery?.depth ?? 1.8;
  const { toPlan } = sideFrame(info, side);
  const hb = homeBounds(home);
  const horizontal = side === "up" || side === "down";
  const mid = horizontal ? hb.cx : hb.cy;
  const labels: { text: string; at: Vec2 }[] = [];
  if (b.gallery && !b.gallery.fireEscape) labels.push({ text: "Svalgang", at: toPlan(mid, d * 0.74) });
  if (b.elevator) labels.push({ text: "Heis", at: toPlan(b.elevator.at, d + (b.elevator.size ?? [2.4, 2.4])[1] / 2) });
  if (b.stairTower) labels.push({ text: "Trapp", at: toPlan(b.stairTower.at, d + (b.stairTower.size ?? [3, 4.5])[1] / 2) });
  const extent = b.gallery ? d + 0.6 : 0;
  return { side, extent, labels };
}
/** Lokal ramme for en fasadeside: along = langs fasaden, out = ut fra bygget. */
function sideFrame(info: BuildingInfo, side: "up" | "down" | "left" | "right") {
  const b = info.bbox;
  const horizontal = side === "up" || side === "down";
  const range: [number, number] = horizontal ? [b.minX, b.maxX] : [b.minY, b.maxY];
  const toPlan = (along: number, out: number): Vec2 => {
    if (side === "up") return [along, b.maxY + out];
    if (side === "down") return [along, b.minY - out];
    if (side === "right") return [b.maxX + out, along];
    return [b.minX - out, along];
  };
  return { range, toPlan };
}

/** Akse-justert boks fra (along, out)-intervaller og høyde. */
function frameBox(toPlan: (a: number, o: number) => Vec2, a0: number, a1: number, o0: number, o1: number, y0: number, y1: number) {
  const p = toPlan(a0, o0);
  const q = toPlan(a1, o1);
  const w = Math.abs(q[0] - p[0]);
  const d = Math.abs(q[1] - p[1]);
  const g = new THREE.BoxGeometry(Math.max(w, 0.01), Math.max(y1 - y0, 0.01), Math.max(d, 0.01));
  g.translate((p[0] + q[0]) / 2, (y0 + y1) / 2, -(p[1] + q[1]) / 2);
  return g;
}

/** Svalgang-rekkverk som 2D-segmenter (for kollisjon i «Inne») på leilighetens gulvnivå. */
export function galleryRailSegments(home: Home): { a: Vec2; b: Vec2 }[] {
  const info = buildingInfo(home);
  const g = home.building?.gallery;
  if (!info || !g) return [];
  const d = g.depth ?? 1.8;
  const { range, toPlan } = sideFrame(info, g.side);
  const gaps = towerGaps(home);
  const segs: { a: Vec2; b: Vec2 }[] = [];
  let a = range[0];
  for (const [g0, g1] of gaps) {
    if (g0 > a) segs.push({ a: toPlan(a, d), b: toPlan(g0, d) });
    a = Math.max(a, g1);
  }
  if (range[1] > a) segs.push({ a: toPlan(a, d), b: toPlan(range[1], d) });
  segs.push({ a: toPlan(range[0], 0), b: toPlan(range[0], d) }, { a: toPlan(range[1], 0), b: toPlan(range[1], d) });
  return segs;
}

function towerGaps(home: Home): [number, number][] {
  const b = home.building;
  const gaps: [number, number][] = [];
  if (b?.elevator) {
    const w = (b.elevator.size ?? [2.4, 2.4])[0];
    gaps.push([b.elevator.at - w / 2 + 0.3, b.elevator.at + w / 2 - 0.3]);
  }
  if (b?.stairTower) {
    const w = (b.stairTower.size ?? [3, 5])[0];
    gaps.push([b.stairTower.at - w / 2 + 0.3, b.stairTower.at + w / 2 - 0.3]);
  }
  return gaps.sort((x, y) => x[0] - y[0]);
}

const planMat = (m: MaterialRef, plan: boolean): MaterialRef => {
  if (!plan) return m;
  if (m === "concrete") return "#ebe8e1";
  if (m === "glass-smoked" || m === "glass") return "#bfc6c9";
  if (m === "anthracite-alu" || m === "brushed-brass" || m === "steel") return "#a9adae";
  return m;
};

function GalleryAndTowers({ home, info, cutaway }: { home: Home; info: BuildingInfo; cutaway: boolean }) {
  const bld = home.building!;
  const view = useApp((st) => st.view);
  const parts = useMemo(() => {
    const out: { geo: THREE.BufferGeometry; mat: MaterialRef; visible: boolean; key: string }[] = [];
    const g = bld.gallery;
    const side = g?.side ?? "up";
    const { range, toPlan } = sideFrame(info, side);
    const d = g?.depth ?? 1.8;
    const visibleAt = (y: number) => !cutaway || y <= 0.05;
    if (g) {
      const gaps = towerGaps(home);
      for (let f = g.fromFloor ?? 2; f <= info.floors; f++) {
        const y = info.ground + (f - 1) * info.fh;
        const v = visibleAt(y) && !(cutaway && g.fireEscape);
        const slab = g.fireEscape ? 0.08 : 0.22;
        out.push({ key: `gs${f}`, geo: archUVs(frameBox(toPlan, range[0], range[1], 0, d, y - slab, y), g.floor ?? "concrete"), mat: g.floor ?? "concrete", visible: v });
        const rail: THREE.BufferGeometry[] = [];
        const h = 1.1;
        let a = range[0];
        const spans: [number, number][] = [];
        for (const [g0, g1] of gaps) {
          if (g0 > a) spans.push([a, g0]);
          a = Math.max(a, g1);
        }
        if (range[1] > a) spans.push([a, range[1]]);
        for (const [s0, s1] of spans) {
          rail.push(frameBox(toPlan, s0, s1, d - 0.05, d, y + h - 0.04, y + h));
          rail.push(frameBox(toPlan, s0, s1, d - 0.05, d, y + 0.08, y + 0.11));
          const style = g.railing ?? "bars";
          const n = Math.max(1, Math.floor((s1 - s0) / (style === "bars" ? 0.12 : 1.5)));
          for (let k = 0; k <= n; k++) {
            const at = s0 + ((s1 - s0) * k) / n;
            rail.push(frameBox(toPlan, at - 0.008, at + 0.008, d - 0.04, d - 0.01, y, y + h));
          }
          if (style === "glass" || style === "solid") {
            const glass = frameBox(toPlan, s0, s1, d - 0.03, d - 0.02, y + 0.11, y + h - 0.04);
            out.push({ key: `gg${f}-${s0}`, geo: glass, mat: style === "glass" ? "glass" : "concrete", visible: v });
          }
        }
        for (const end of [range[0], range[1]]) rail.push(frameBox(toPlan, end - 0.02, end + 0.02, 0, d, y + h - 0.04, y + h));
        const merged = rail.length ? mergeRail(rail) : null;
        if (merged) out.push({ key: `gr${f}`, geo: merged, mat: g.fireEscape ? "steel" : "black-metal", visible: v });
      }
    }
    const towerTop = info.topOfBuilding + 1.4;
    if (bld.elevator) {
      const [w, dd] = bld.elevator.size ?? [2.4, 2.4];
      const at = bld.elevator.at;
      const glassy = bld.elevator.style === "glass";
      const mat: MaterialRef = bld.elevator.material ?? (glassy ? "anthracite-alu" : "concrete");
      if (glassy) {
        for (const [ca, co] of [
          [at - w / 2, d],
          [at + w / 2, d],
          [at - w / 2, d + dd],
          [at + w / 2, d + dd],
        ] as const)
          out.push({ key: `ep${ca}${co}`, geo: frameBox(toPlan, ca - 0.06, ca + 0.06, co - 0.06, co + 0.06, info.ground, towerTop), mat, visible: true });
        out.push({ key: "eglass", geo: frameBox(toPlan, at - w / 2, at + w / 2, d, d + dd, info.ground, towerTop - 0.3), mat: "glass-smoked", visible: true });
        out.push({ key: "eroof", geo: frameBox(toPlan, at - w / 2 - 0.1, at + w / 2 + 0.1, d - 0.1, d + dd + 0.1, towerTop - 0.3, towerTop), mat, visible: true });
        out.push({ key: "ecab", geo: frameBox(toPlan, at - w / 2 + 0.3, at + w / 2 - 0.3, d + 0.3, d + dd - 0.3, 0, 2.3), mat: "brushed-brass", visible: true });
      } else {
        out.push({ key: "etower", geo: archUVs(frameBox(toPlan, at - w / 2, at + w / 2, d, d + dd, info.ground, towerTop), mat), mat, visible: true });
      }
      // heisdører mot svalgangen i hver etasje
      for (let f = 1; f <= info.floors; f++) {
        const y = info.ground + (f - 1) * info.fh;
        out.push({ key: `ed${f}`, geo: frameBox(toPlan, at - 0.5, at + 0.5, d - 0.03, d + 0.02, y, y + 2.1), mat: "steel", visible: visibleAt(y) });
      }
    }
    if (bld.stairTower) {
      const [w, dd] = bld.stairTower.size ?? [3, 5];
      const mat: MaterialRef = bld.stairTower.material ?? "concrete";
      const at = bld.stairTower.at;
      out.push({ key: "stower", geo: archUVs(frameBox(toPlan, at - w / 2, at + w / 2, d, d + dd, info.ground, towerTop - 0.4), mat), mat, visible: true });
      for (let f = 1; f <= info.floors; f++) {
        const y = info.ground + (f - 1) * info.fh;
        out.push({ key: `sd${f}`, geo: frameBox(toPlan, at - 0.5, at + 0.5, d - 0.03, d + 0.02, y, y + 2.1), mat: "anthracite-alu", visible: visibleAt(y) });
        out.push({ key: `sw${f}`, geo: frameBox(toPlan, at - w / 2 - 0.02, at - w / 2 + 0.01, d + 1, d + dd - 1, y + 1.2, y + 2.2), mat: "glass-smoked", visible: visibleAt(y) });
      }
    }
    return out;
  }, [home, info, cutaway]);
  return (
    <>
      {parts.map((p) => (
        <mesh
          key={p.key}
          geometry={p.geo}
          material={p.visible ? getMaterial(planMat(p.mat, view === "plan")) : SHADOW_ONLY}
          castShadow={p.mat !== "glass" && p.mat !== "glass-smoked"}
          receiveShadow={p.visible}
        />
      ))}
    </>
  );
}

function mergeRail(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => g.index ? g.toNonIndexed() : g);
  const pos: number[] = [];
  const nrm: number[] = [];
  for (const g of parts) {
    pos.push(...(g.getAttribute("position").array as Float32Array));
    nrm.push(...(g.getAttribute("normal").array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  return out;
}

function BuildingMass({ home, info }: { home: Home; info: BuildingInfo }) {
  const D = resolveDefaults(home);
  const view = useApp((st) => st.view);
  const levelId = useApp((st) => st.levelId);
  // I plan/3D for én etasje: vis bare bygget under – resten kaster bare skygge
  const cutaway = view !== "pov" && levelId !== "all";
  const geos = useMemo(() => {
    const out: { geo: THREE.BufferGeometry; below: boolean }[] = [];
    const mats: MaterialRef[] = ["roof-dark", info.facade, "roof-dark"];
    const below = -D.slabThickness;
    if (info.ground < below - 0.05) out.push({ geo: archUVs(prism(info.footprint, info.ground, below), mats), below: true });
    // Et hull som berører ytterkanten får doble sidevegger ved ekstrudering.
    // Trekk fra boligen først, slik at bare naboleilighetene får fasade.
    const penthouse = home.building?.penthouse && info.unitFloor === info.floors;
    if (!penthouse) {
      for (const [outline, ...holes] of difference([info.footprint], [info.hole])) {
        out.push({ geo: archUVs(prism(outline, below, info.unitTop, holes), mats), below: false });
      }
    }
    const topOfBuilding = info.topOfBuilding;
    if (topOfBuilding > info.unitTop + 0.1) out.push({ geo: archUVs(prism(info.footprint, info.unitTop, topOfBuilding), mats), below: false });
    return out;
  }, [home, info]);
  return (
    <>
      <GalleryAndTowers home={home} info={info} cutaway={cutaway} />
      {geos.map((g, i) => (
        <mesh
          key={i}
          geometry={g.geo}
          material={massMaterial(cutaway && !g.below, view === "plan", info)}
          castShadow
          receiveShadow={!(cutaway && !g.below)}
        />
      ))}
    </>
  );
}
