/**
 * Prop-engine: parametriske, gjenbrukbare 3D-objekter bygget av primitiver.
 *
 * Lokalt koordinatsystem for en prop (meter):
 *   x = bredde (høyre), y = opp, z = mot fronten (front peker +z).
 *   Origo = midt på fotavtrykket, på gulvet.
 *
 * Primitiver (se hjelpefunksjonene nederst):
 *   box      – boks, `at` = senter i x/z, BUNN i y. Valgfri `r` for avrundede kanter.
 *   cyl      – sylinder/kjegle, `at` = senter av bunnen.
 *   sphere   – kule, `at` = senter. Bruk `scale` for ellipsoider.
 *   lathe    – rotasjonslegeme fra profil [radius, høyde][] (vaser, lampeskjermer, potter).
 *   extrude  – 2D-form i XY-planet ekstrudert langs z (sentrert). Hull støttes.
 *   tube     – rør langs en kurve av punkter (bøyde stålrør, buelamper).
 *   plane    – flat rektangel i XY, normal +z.
 *   leaf     – parametrisk blad fra basen langs +y (planter).
 *   group    – gruppe med felles transform.
 *   light    – lyskilde (tennes når det er mørkt).
 *
 * Felles opsjoner: at (posisjon), rot (grader XYZ), scale, uv ('world' | 'fit' | 'native'), noShadow.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MaterialRef, Vec2, Vec3 } from "../model/types";
import { materialKey, uvParams } from "../materials/resolve";

export interface PartOpts {
  /** Vis begge sider (åpne skall: lampeskjermer, parasoller, potter). Blader er alltid tosidige. */
  doubleSided?: boolean;
  at?: Vec3;
  /** Rotasjon i grader [x, y, z]. */
  rot?: Vec3;
  scale?: number | Vec3;
  /** 'world' = tekstur i meter, 'fit' = strekk over delen, 'native' = behold geometriens egne UV-er. */
  uv?: "world" | "fit" | "native";
  noShadow?: boolean;
  /** Navn på animert delgruppe (holdes adskilt fra statisk sammenslåing så `animate()` kan flytte/rotere den). */
  anim?: string;
}

export type LeafShape = "oval" | "lance" | "heart" | "monstera" | "round" | "frond" | "needle" | "sword";

export type Part = PartOpts &
  (
    | { t: "box"; size: Vec3; r?: number; seg?: number; material: MaterialRef }
    | { t: "cyl"; rTop: number; rBottom: number; h: number; seg?: number; open?: boolean; material: MaterialRef }
    | { t: "sphere"; r: number; seg?: number; material: MaterialRef }
    | { t: "lathe"; profile: Vec2[]; seg?: number; material: MaterialRef }
    | { t: "extrude"; shape: Vec2[]; holes?: Vec2[][]; depth: number; bevel?: number; material: MaterialRef }
    | { t: "tube"; path: Vec3[]; r: number; seg?: number; radial?: number; closed?: boolean; material: MaterialRef }
    | { t: "plane"; size: Vec2; material: MaterialRef }
    | { t: "leaf"; length: number; width: number; shape: LeafShape; bend?: number; fold?: number; twist?: number; material: MaterialRef }
    | { t: "group"; children: Part[] }
    | { t: "light"; color?: string; kelvin?: number; intensity?: number; distance?: number; spot?: boolean; angle?: number; penumbra?: number; aim?: Vec3 }
    | { t: "geometry"; geometry: THREE.BufferGeometry; material: MaterialRef }
  );

export type PropCategory =
  | "seating"
  | "tables"
  | "storage"
  | "beds"
  | "kitchen"
  | "bath"
  | "lighting"
  | "decor"
  | "textiles"
  | "plants"
  | "outdoor"
  | "structure"
  | "appliances"
  | "custom";

export interface PropDef<P extends Record<string, any> = Record<string, any>> {
  id: string;
  name: string;
  category: PropCategory;
  description?: string;
  /** Standardparametre. Alle nøkler her kan overstyres via `item.params`. */
  params: P;
  /** Forklaring av parametre (vises i inspektøren og leses av AI). */
  docs?: Partial<Record<keyof P, string>>;
  build: (p: P) => Part[];
  /** Valgfri animasjonsfunksjon per frame for navngitte `anim`-grupper. */
  animate?: (parts: Record<string, THREE.Object3D>, t: number, params: P) => void;
}

export function defineProp<P extends Record<string, any>>(def: PropDef<P>): PropDef<P> {
  return def;
}

// ─── Hjelpefunksjoner for å bygge props ────────────────────────────────────────

export const box = (size: Vec3, material: MaterialRef, o: PartOpts & { r?: number; seg?: number } = {}): Part => ({ t: "box", size, material, ...o });
export const cyl = (r: number, h: number, material: MaterialRef, o: PartOpts & { rTop?: number; seg?: number; open?: boolean } = {}): Part => ({
  ...o,
  t: "cyl",
  rTop: o.rTop ?? r,
  rBottom: r,
  h,
  material,
});
export const sphere = (r: number, material: MaterialRef, o: PartOpts & { seg?: number } = {}): Part => ({ t: "sphere", r, material, ...o });
export const lathe = (profile: Vec2[], material: MaterialRef, o: PartOpts & { seg?: number } = {}): Part => ({ t: "lathe", profile, material, ...o });
export const extrude = (shape: Vec2[], depth: number, material: MaterialRef, o: PartOpts & { holes?: Vec2[][]; bevel?: number } = {}): Part => ({
  t: "extrude",
  shape,
  depth,
  material,
  ...o,
});
export const tube = (path: Vec3[], r: number, material: MaterialRef, o: PartOpts & { seg?: number; radial?: number; closed?: boolean } = {}): Part => ({
  t: "tube",
  path,
  r,
  material,
  ...o,
});
export const plane = (size: Vec2, material: MaterialRef, o: PartOpts = {}): Part => ({ t: "plane", size, material, ...o });
export const leaf = (
  length: number,
  width: number,
  material: MaterialRef,
  o: PartOpts & { shape?: LeafShape; bend?: number; fold?: number; twist?: number } = {},
): Part => ({ t: "leaf", length, width, shape: o.shape ?? "oval", material, ...o });
export const group = (children: Part[], o: PartOpts = {}): Part => ({ t: "group", children, ...o });
/**
 * Lyskilde (tennes når det er mørkt / lamper på). `intensity` 1 ≈ 800 lumen (60 W-pære).
 * `kelvin` = fargetemperatur (2200 stearinlys, 2700 varm, 3000, 4000 nøytral). `spot: true` gir lyskjegle
 * nedover (-y i delens rom) med `angle` (grader, hele kjeglen) og `penumbra` (myk kant 0–1); `aim` = egen retning.
 */
export const light = (o: PartOpts & { color?: string; kelvin?: number; intensity?: number; distance?: number; spot?: boolean; angle?: number; penumbra?: number; aim?: Vec3 } = {}): Part => ({ t: "light", ...o });

/** Fargetemperatur (K) → hex. */
export function kelvinToHex(k: number): string {
  const t = k / 100;
  let r = 255;
  let g: number;
  let b = 255;
  if (t <= 66) {
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332);
    g = 288.12 * Math.pow(t - 60, -0.0755);
  }
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Gjenta n ganger. */
export const rep = <T>(n: number, fn: (i: number) => T): T[] => Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => fn(i));

/** Deterministisk tilfeldighet (samme seed → samme plante). */
export function seeded(seed: number | string) {
  let s = typeof seed === "number" ? seed : [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  s = (s >>> 0) || 1;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return {
    next,
    range: (a: number, b: number) => a + (b - a) * next(),
    pick: <T>(arr: T[]) => arr[Math.floor(next() * arr.length)],
  };
}

/** Avrundet rektangel som 2D-form (for bordplater, speil, puter i extrude). */
export function roundedRect(w: number, h: number, r: number, seg = 6): Vec2[] {
  const rr = Math.min(r, w / 2, h / 2);
  const pts: Vec2[] = [];
  const corners: [number, number, number][] = [
    [w / 2 - rr, h / 2 - rr, 0],
    [-w / 2 + rr, h / 2 - rr, 90],
    [-w / 2 + rr, -h / 2 + rr, 180],
    [w / 2 - rr, -h / 2 + rr, 270],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = ((a0 + (90 * i) / seg) * Math.PI) / 180;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  }
  return pts;
}

/** Ellipse/sirkel som 2D-form. */
export function ellipse(w: number, h: number, seg = 48): Vec2[] {
  return rep(seg, (i) => {
    const a = (i / seg) * Math.PI * 2;
    return [(Math.cos(a) * w) / 2, (Math.sin(a) * h) / 2] as Vec2;
  });
}

// ─── Bygging av geometri ───────────────────────────────────────────────────────

export interface BuiltMesh {
  geometry: THREE.BufferGeometry;
  material: MaterialRef;
  castShadow: boolean;
}
export interface BuiltLight {
  position: THREE.Vector3;
  color: string;
  intensity: number;
  distance: number;
  spot: boolean;
  /** Retning (enhetsvektor, propens rom). */
  direction: THREE.Vector3;
  angle: number;
  penumbra: number;
}
export interface BuiltAnimNode {
  name: string;
  position: Vec3;
  meshes: BuiltMesh[];
  children: BuiltAnimNode[];
}
export interface BuiltProp {
  meshes: BuiltMesh[];
  lights: BuiltLight[];
  box: THREE.Box3;
  animated?: BuiltAnimNode[];
}

function leafWidthAt(shape: LeafShape, t: number): number {
  switch (shape) {
    case "lance":
      return Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - t * 0.3);
    case "heart":
      return Math.sin(Math.PI * Math.pow(t, 0.55)) * (t < 0.15 ? 0.6 + t * 2.6 : 1);
    case "round":
      return Math.sqrt(Math.max(0, 1 - Math.pow(2 * t - 1, 2)));
    case "frond":
      return Math.sin(Math.PI * t) * 0.9 + 0.1 * (1 - t);
    case "needle":
      return 0.3 * (1 - t);
    case "sword":
      return t < 0.85 ? 1 - t * 0.2 : (1 - t) * 5.5;
    case "monstera":
      return Math.sin(Math.PI * Math.pow(t, 0.6));
    default:
      return Math.sin(Math.PI * Math.pow(t, 0.7));
  }
}

function leafGeometry(p: Extract<Part, { t: "leaf" }>): THREE.BufferGeometry {
  const segL = 8;
  const segW = p.shape === "monstera" || p.shape === "frond" ? 10 : 4;
  const pos: number[] = [];
  const idx: number[] = [];
  const bend = p.bend ?? 0.3;
  const fold = p.fold ?? 0.15;
  const twist = ((p.twist ?? 0) * Math.PI) / 180;
  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    const half = (leafWidthAt(p.shape, t) * p.width) / 2;
    for (let j = 0; j <= segW; j++) {
      const s = (j / segW) * 2 - 1; // -1..1
      let x = s * half;
      // Monstera-snitt / palmeblad: smale finger-striper
      if (p.shape === "monstera" && t > 0.25 && Math.abs(s) > 0.35) {
        const k = Math.sin((t * 7 + Math.abs(s)) * Math.PI);
        x *= k > 0.7 ? 0.82 : 1;
      }
      let y = t * p.length;
      let z = Math.abs(s) * half * fold * 2;
      // bøy: bladet krummer mot +z og ned
      const b = bend * t * t;
      z += Math.sin(b) * p.length * t * 0.6;
      y -= (1 - Math.cos(b)) * p.length * t * 0.6;
      if (twist) {
        const a = twist * t;
        const nx = x * Math.cos(a) - z * Math.sin(a);
        z = x * Math.sin(a) + z * Math.cos(a);
        x = nx;
      }
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + segW + 1;
      if (p.shape === "frond" && j % 2 === 1 && i > 0) continue; // fjærblad
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function primitiveGeometry(p: Part): THREE.BufferGeometry | null {
  switch (p.t) {
    case "box": {
      const [w, h, d] = p.size;
      const r = Math.min(p.r ?? 0, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
      const seg = p.seg ?? (r < 0.006 ? 1 : 3);
      const g = r > 0.001 ? new RoundedBoxGeometry(w, h, d, seg, r) : new THREE.BoxGeometry(w, h, d);
      g.translate(0, h / 2, 0);
      return g;
    }
    case "cyl": {
      const g = new THREE.CylinderGeometry(p.rTop, p.rBottom, p.h, p.seg ?? 24, 1, p.open ?? false);
      g.translate(0, p.h / 2, 0);
      return g;
    }
    case "sphere":
      return new THREE.SphereGeometry(p.r, p.seg ?? 24, Math.max(8, Math.round((p.seg ?? 24) * 0.66)));
    case "lathe":
      return new THREE.LatheGeometry(
        p.profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)),
        p.seg ?? 32,
      );
    case "extrude": {
      const shape = new THREE.Shape(p.shape.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const h of p.holes ?? []) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
      const bevel = p.bevel ?? 0;
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.0005, p.depth - bevel * 2),
        bevelEnabled: bevel > 0,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 2,
        curveSegments: 12,
      });
      g.translate(0, 0, -p.depth / 2 + bevel);
      return g;
    }
    case "tube": {
      const curve = new THREE.CatmullRomCurve3(
        p.path.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
        p.closed ?? false,
        "centripetal",
      );
      return new THREE.TubeGeometry(curve, p.seg ?? Math.max(8, p.path.length * 8), p.r, p.radial ?? 10, p.closed ?? false);
    }
    case "plane":
      return new THREE.PlaneGeometry(p.size[0], p.size[1]);
    case "leaf":
      return leafGeometry(p);
    case "geometry":
      return p.geometry.clone();
    default:
      return null;
  }
}

/** Box-projiserte UV-er i meter, med u langs delens lengste akse. */
export function applyWorldUVs(g: THREE.BufferGeometry, ref: MaterialRef, fit = false) {
  const geo = g.index ? g.toNonIndexed() : g;
  const pos = geo.getAttribute("position");
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  const nrm = geo.getAttribute("normal");
  const uvp = uvParams(ref);
  const uv = new Float32Array(pos.count * 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const size = bb.getSize(new THREE.Vector3());
  if (fit || uvp.fit) {
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) - bb.min.x) / (size.x || 1);
      uv[i * 2 + 1] = 1 - (pos.getZ(i) - bb.min.z) / (size.z || 1);
      const ny = Math.abs(nrm.getY(i));
      if (ny < 0.5) {
        // sider på tepper/bilder: bruk x/y
        uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / (size.y || 1);
      }
    }
  } else if (uvp.scale > 0) {
    const cos = Math.cos((uvp.rotation * Math.PI) / 180);
    const sin = Math.sin((uvp.rotation * Math.PI) / 180);
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(nrm.getX(i));
      const ny = Math.abs(nrm.getY(i));
      const nz = Math.abs(nrm.getZ(i));
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      let a: number;
      let b: number;
      let sa: number;
      let sb: number;
      if (nx >= ny && nx >= nz) {
        a = z;
        b = y;
        sa = size.z;
        sb = size.y;
      } else if (ny >= nz) {
        a = x;
        b = z;
        sa = size.x;
        sb = size.z;
      } else {
        a = x;
        b = y;
        sa = size.x;
        sb = size.y;
      }
      if (sb > sa * 1.2) [a, b] = [b, a];
      const ru = a * cos - b * sin;
      const rv = a * sin + b * cos;
      uv[i * 2] = ru / uvp.scale;
      uv[i * 2 + 1] = (rv / uvp.scale) * uvp.aspect;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

function partMatrix(p: PartOpts): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (p.rot) {
    q.setFromEuler(new THREE.Euler((p.rot[0] * Math.PI) / 180, (p.rot[1] * Math.PI) / 180, (p.rot[2] * Math.PI) / 180, "XYZ"));
  }
  let s = new THREE.Vector3(1, 1, 1);
  if (typeof p.scale === "number") s = new THREE.Vector3(p.scale, p.scale, p.scale);
  else if (Array.isArray(p.scale)) s = new THREE.Vector3(...p.scale);
  const t = p.at ? new THREE.Vector3(...p.at) : new THREE.Vector3();
  m.compose(t, q, s);
  return m;
}

export function buildParts(parts: Part[]): BuiltProp {
  const lights: BuiltLight[] = [];
  const bb = new THREE.Box3();

  const compileList = (
    list: Part[],
    rootMatrix: THREE.Matrix4,
    worldOffset: THREE.Vector3,
  ): { meshes: BuiltMesh[]; animated: BuiltAnimNode[] } => {
    const buckets = new Map<string, { ref: MaterialRef; geos: THREE.BufferGeometry[]; shadow: boolean }>();
    const animated: BuiltAnimNode[] = [];

    const visit = (items: Part[], parent: THREE.Matrix4) => {
      for (const p of items) {
        if (!p) continue;
        if (p.t === "group" && p.anim) {
          const localOrigin = p.at ? new THREE.Vector3(...p.at) : new THREE.Vector3();
          const worldOrigin = localOrigin.clone().applyMatrix4(parent);
          const childOffset = worldOffset.clone().add(worldOrigin);
          const sub = compileList(p.children, new THREE.Matrix4(), childOffset);
          animated.push({
            name: p.anim,
            position: [worldOrigin.x, worldOrigin.y, worldOrigin.z],
            meshes: sub.meshes,
            children: sub.animated,
          });
          continue;
        }
        const m = parent.clone().multiply(partMatrix(p));
        if (p.t === "group") {
          visit(p.children, m);
          continue;
        }
        if (p.t === "light") {
          const rot = new THREE.Matrix3().setFromMatrix4(m);
          lights.push({
            position: new THREE.Vector3().setFromMatrixPosition(m).add(worldOffset),
            color: p.color ?? kelvinToHex(p.kelvin ?? 2700),
            intensity: p.intensity ?? 1,
            distance: p.distance ?? (p.spot ? 8 : 6),
            spot: p.spot ?? false,
            direction: new THREE.Vector3(...(p.aim ?? [0, -1, 0])).applyMatrix3(rot).normalize(),
            angle: p.angle ?? 40,
            penumbra: p.penumbra ?? 0.5,
          });
          continue;
        }
        const raw = primitiveGeometry(p);
        if (!raw) continue;
        let mat = (p as { material: MaterialRef }).material;
        if (p.t === "leaf" || p.doubleSided) mat = typeof mat === "string" ? { base: mat, doubleSided: true } : { ...mat, doubleSided: true };
        const nativeUV = p.uv === "native" && raw.hasAttribute("uv");
        let g = raw;
        if (!nativeUV) g = applyWorldUVs(raw, mat, p.uv === "fit");
        else {
          if (raw.index) g = raw.toNonIndexed();
          if (!g.hasAttribute("normal")) g.computeVertexNormals();
        }
        if (p.scale !== undefined && p.uv !== "fit" && !nativeUV) {
          const sc = typeof p.scale === "number" ? p.scale : Math.max(...p.scale);
          const uv = g.getAttribute("uv");
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sc, uv.getY(i) * sc);
        }
        g.applyMatrix4(m);
        for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
        g.morphAttributes = {};
        const key = materialKey(mat) + (p.noShadow ? "|ns" : "");
        let b = buckets.get(key);
        if (!b) {
          b = { ref: mat, geos: [], shadow: !p.noShadow };
          buckets.set(key, b);
        }
        b.geos.push(g);
      }
    };

    visit(list, rootMatrix);

    const meshes: BuiltMesh[] = [];
    for (const b of buckets.values()) {
      const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
      if (b.geos.length > 1) for (const g of b.geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      if (merged.boundingBox) {
        const shifted = merged.boundingBox.clone().translate(worldOffset);
        bb.union(shifted);
      }
      meshes.push({ geometry: merged, material: b.ref, castShadow: b.shadow });
    }
    return { meshes, animated };
  };

  const compiled = compileList(parts, new THREE.Matrix4(), new THREE.Vector3());
  return {
    meshes: compiled.meshes,
    lights,
    box: bb,
    animated: compiled.animated.length ? compiled.animated : undefined,
  };
}

// ─── Cache ────────────────────────────────────────────────────────────────────

const buildCache = new Map<string, BuiltProp>();

export function stableKey(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableKey).join(",")}]`;
  return `{${Object.keys(v as object)
    .sort()
    .map((k) => `${k}:${stableKey((v as Record<string, unknown>)[k])}`)
    .join(",")}}`;
}

const MAX_PROP_CACHE = 320;

export function buildProp(def: PropDef, params: Record<string, unknown> | undefined, generation = 0): BuiltProp {
  const merged = { ...def.params, ...(params ?? {}) };
  const key = `${generation}|${def.id}|${stableKey(merged)}`;
  const hit = buildCache.get(key);
  if (hit) {
    // LRU: flytt til slutten
    buildCache.delete(key);
    buildCache.set(key, hit);
    return hit;
  }
  let built: BuiltProp;
  try {
    built = buildParts(def.build(merged as never));
  } catch (err) {
    console.error(`[boligdesign] Feil i prop "${def.id}":`, err);
    built = buildParts([box([0.5, 0.5, 0.5], "#ff00ff")]);
  }
  buildCache.set(key, built);
  while (buildCache.size > MAX_PROP_CACHE) {
    const oldest = buildCache.keys().next().value;
    if (oldest === undefined) break;
    const old = buildCache.get(oldest);
    if (old) for (const m of old.meshes) m.geometry.dispose();
    buildCache.delete(oldest);
  }
  return built;
}

export function clearPropCache() {
  for (const b of buildCache.values()) for (const m of b.meshes) m.geometry.dispose();
  buildCache.clear();
}
