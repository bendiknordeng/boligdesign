/**
 * Planter: én parametrisk `plant` med mange arter, pluss `hanging-plant`, `planter-box` og `flower-vase`.
 *
 * Alle arter bygges prosedyralt av `leaf`-deler + stilker (tube/cyl) og er deterministiske via `seed`.
 * Artsbyggerne (`plantParts`) er eksportert og gjenbrukes av utendørs-props (pergola, benk med plantekasse).
 */
import { box, cyl, defineProp, group, lathe, leaf, rep, seeded, sphere, tube, extrude, type LeafShape, type Part } from "../engine";
import type { MaterialRef, Vec2, Vec3 } from "../../model/types";

// ─── Vektor- og plasseringshjelpere ───────────────────────────────────────────

type Rng = ReturnType<typeof seeded>;
const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const vlen = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => {
  const l = vlen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Enhetsvektor fra asimut (grader rundt y, 0 = +z/front) og tilt (grader fra loddrett). */
export function dirOf(az: number, tilt: number): Vec3 {
  const s = Math.sin(tilt * DEG);
  return [s * Math.sin(az * DEG), Math.cos(tilt * DEG), s * Math.cos(az * DEG)];
}
/** Asimut/tilt (grader) for en retningsvektor. */
export function angles(d: Vec3): { az: number; tilt: number } {
  const n = norm(d);
  return { az: Math.atan2(n[0], n[2]) / DEG, tilt: Math.acos(clamp(n[1], -1, 1)) / DEG };
}

/** Sylinder (evt. avsmalnende) fra punkt a til b. Brukes til stammer, greiner og stilker. */
export function rod(a: Vec3, b: Vec3, r0: number, r1: number, material: MaterialRef, seg = 8): Part {
  const d = sub(b, a);
  const { az, tilt } = angles(d);
  return group([cyl(r0, vlen(d), material, { rTop: r1, seg, rot: [tilt, 0, 0] })], { at: a, rot: [0, az, 0] });
}

export interface LeafOpts {
  shape?: LeafShape;
  bend?: number;
  fold?: number;
  twist?: number;
  /** Rotasjon av bladet om sin egen lengdeakse (grader). */
  spin?: number;
}
/** Blad med base i `at`, pekende i retning (az, tilt). tilt 0 = rett opp, 90 = vannrett, >90 = hengende. */
export function leafAt(at: Vec3, az: number, tilt: number, length: number, width: number, material: MaterialRef, o: LeafOpts = {}): Part {
  return group([leaf(length, width, material, { shape: o.shape, bend: o.bend, fold: o.fold, twist: o.twist, rot: [tilt, o.spin ?? 0, 0] })], {
    at,
    rot: [0, az, 0],
  });
}

/** Tilfeldig enhetsvektor vinkelrett på d. */
function perpendicular(d: Vec3, rng: Rng): Vec3 {
  const ref: Vec3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(d, ref));
  const v = cross(d, u);
  const a = rng.range(0, Math.PI * 2);
  return norm(add(mul(u, Math.cos(a)), mul(v, Math.sin(a))));
}
/** Bøy retningen d med `deg` grader i en tilfeldig retning. */
function deviate(d: Vec3, deg: number, rng: Rng): Vec3 {
  const p = perpendicular(d, rng);
  return norm(add(mul(d, Math.cos(deg * DEG)), mul(p, Math.sin(deg * DEG))));
}
/** Punkt langs en polylinje (t 0–1). */
function along(path: Vec3[], t: number): Vec3 {
  const f = clamp(t, 0, 1) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(f));
  return lerp3(path[i], path[i + 1], f - i);
}

interface Tip {
  p: Vec3;
  d: Vec3;
}
/** Rekursiv forgreining. Returnerer greindeler og grentupper. */
function grow(
  out: Part[],
  tips: Tip[],
  rng: Rng,
  p0: Vec3,
  d: Vec3,
  length: number,
  r: number,
  depth: number,
  mat: MaterialRef,
  o: { spread: number; children: number; shrink: number; up?: number; joints?: boolean },
) {
  const dd = o.up ? norm(add(d, [0, o.up, 0])) : d;
  const p1 = add(p0, mul(dd, length));
  out.push(rod(p0, p1, r, r * 0.72, mat, r > 0.03 ? 10 : 6));
  if (o.joints && r > 0.008) out.push(sphere(r * 0.72, mat, { at: p1, seg: 8 }));
  if (depth <= 0) {
    tips.push({ p: p1, d: dd });
    return;
  }
  const n = o.children + (rng.next() < 0.35 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const nd = deviate(dd, o.spread * rng.range(0.6, 1.2), rng);
    grow(out, tips, rng, p1, nd, length * o.shrink * rng.range(0.8, 1.1), r * 0.66, depth - 1, mat, o);
  }
}

/** Bladklynge rundt et punkt: «puffer» (kuler for volum) + blader som peker utover. */
function leafCluster(
  out: Part[],
  rng: Rng,
  c: Vec3,
  radius: number,
  n: number,
  mat: MaterialRef,
  o: { len: number; width: number; shape?: LeafShape; puff?: number; puffMat?: MaterialRef; squash?: number; droop?: number; bend?: number; fold?: number },
) {
  const squash = o.squash ?? 0.8;
  if (o.puff) out.push(sphere(radius * o.puff, o.puffMat ?? mat, { at: c, scale: [1, squash, 1], seg: 10 }));
  for (let i = 0; i < n; i++) {
    const az = rng.range(0, 360);
    const tilt = rng.range(15, 165);
    const dir = dirOf(az, tilt);
    const pos = add(c, [dir[0] * radius * rng.range(0.55, 1), dir[1] * radius * squash * rng.range(0.55, 1), dir[2] * radius * rng.range(0.55, 1)]);
    const lt = clamp(tilt + (o.droop ?? 0) + rng.range(-25, 25), 10, 175);
    const s = rng.range(0.8, 1.2);
    out.push(leafAt(pos, az + rng.range(-30, 30), lt, o.len * s, o.width * s, mat, { shape: o.shape, bend: o.bend ?? 0.3, fold: o.fold ?? 0.15, spin: rng.range(-40, 40) }));
  }
}

// ─── Artene ──────────────────────────────────────────────────────────────────

export type Species =
  | "monstera"
  | "fiddle-leaf-fig"
  | "olive-tree"
  | "snake-plant"
  | "pothos"
  | "kentia-palm"
  | "bird-of-paradise"
  | "rubber-plant"
  | "ficus-tree"
  | "zz-plant"
  | "calathea"
  | "cactus"
  | "succulent-bowl"
  | "lavender"
  | "herbs"
  | "boxwood-ball"
  | "ornamental-grass"
  | "hydrangea"
  | "japanese-maple"
  | "birch-tree"
  | "pine"
  | "spruce";

export type PotStyle = "auto" | "cylinder" | "tapered" | "bowl" | "cube" | "basket" | "none";

interface Ctx {
  /** Høyde på planten over jordoverflaten (m). */
  h: number;
  rng: Rng;
  leaf: MaterialRef;
  stem: MaterialRef;
  flower: MaterialRef;
  flowers: boolean;
  /** Indre radius i pottekanten (m). */
  potR: number;
  /** Hvor langt ranker maks kan henge ned under jordoverflaten (m). */
  maxDrop: number;
  /** Ønsket lengde på hengende ranker (0 = auto). */
  trail: number;
}

interface SpeciesInfo {
  name: string;
  /** Standard totalhøyde inkl. potte (m). */
  height: number;
  /** Bredde / høyde for foliage (brukes til pottestørrelse og plantekasser). */
  spread: number;
  pot: Exclude<PotStyle, "auto">;
  potMaterial: MaterialRef;
  /** Pottehøyde som andel av totalhøyde. */
  potRatio: number;
  leaf: MaterialRef;
  stem: MaterialRef;
  flower: MaterialRef;
  build: (c: Ctx) => Part[];
}

const GREEN_STEM: MaterialRef = { base: "leaf", color: "#556f3a" };
const GLOSSY_DARK: MaterialRef = { base: "leaf-dark", color: "#22401f", roughness: 0.32 };

function monstera(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = Math.round(clamp(8 + h * 7, 8, 20));
  for (let i = 0; i < n; i++) {
    const az = i * 137.5 + rng.range(-15, 15);
    const len = h * rng.range(0.3, 0.42);
    const tilt = rng.range(55, 85);
    const r = h * rng.range(0.18, 0.42);
    const y = Math.min(h * rng.range(0.45, 0.85), h - len * Math.cos(tilt * DEG) * 0.6);
    const d = dirOf(az, 90);
    const base: Vec3 = mul(d, 0.02);
    const mid: Vec3 = [d[0] * r * 0.3, y * 0.75, d[2] * r * 0.3];
    const top: Vec3 = [d[0] * r, y, d[2] * r];
    out.push(tube([base, mid, top], 0.006 + h * 0.003, c.stem, { radial: 6, seg: 12 }));
    out.push(leafAt(top, az, tilt, len, len * 0.9, c.leaf, { shape: "monstera", bend: 0.5, fold: 0.12, spin: rng.range(-20, 20) }));
  }
  return out;
}

function fiddleLeafFig(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const sway = rng.range(-1, 1) * h * 0.04;
  const trunkX = (y: number) => Math.sin((y / h) * Math.PI) * sway;
  const trunk: Vec3[] = rep(5, (i) => {
    const y = (i / 4) * h * 0.92;
    return [trunkX(y), y, 0] as Vec3;
  });
  out.push(tube(trunk, 0.01 + h * 0.006, c.stem, { radial: 8 }));
  const n = Math.round(clamp(h * 24, 16, 48));
  const L0 = 0.3 * clamp(h / 1.7, 0.6, 1.3);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = h * (0.35 + t * 0.6);
    const az = i * 137.5 + rng.range(-12, 12);
    const top = t > 0.88;
    const len = L0 * rng.range(0.85, 1.15) * (top ? 0.7 : 1);
    const tilt = top ? rng.range(10, 35) : rng.range(45, 78);
    const at: Vec3 = [trunkX(y), y, 0];
    out.push(leafAt(add(at, mul(dirOf(az, 90), 0.01)), az, tilt, len, len * 0.72, c.leaf, { shape: "round", bend: 0.35, fold: 0.22, spin: rng.range(-15, 15) }));
  }
  return out;
}

function oliveTree(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const tips: Tip[] = [];
  const trunkH = h * 0.42;
  const r0 = 0.018 + h * 0.012;
  // Vridd stamme: to tynne stammer som snor seg
  const stems = 2;
  const ends: Vec3[] = [];
  for (let s = 0; s < stems; s++) {
    const phase = s * Math.PI + rng.range(-0.3, 0.3);
    const path: Vec3[] = rep(6, (i) => {
      const t = i / 5;
      const a = phase + t * Math.PI * 1.3;
      return [Math.cos(a) * r0 * 1.2 + t * 0.04 * (s ? 1 : -1), t * trunkH, Math.sin(a) * r0 * 1.2] as Vec3;
    });
    out.push(tube(path, r0 * 0.75, c.stem, { radial: 8 }));
    ends.push(path[path.length - 1]);
  }
  for (const e of ends) {
    for (let k = 0; k < 2; k++) {
      const d = deviate([0, 1, 0], rng.range(20, 40), rng);
      grow(out, tips, rng, e, d, h * 0.2, r0 * 0.55, 1, c.stem, { spread: 35, children: 3, shrink: 0.75, up: 0.3 });
    }
  }
  const scale = clamp(h / 1.6, 0.6, 2.5);
  const per = Math.max(6, Math.floor(210 / tips.length));
  for (const tip of tips) {
    const cpos = add(tip.p, mul(tip.d, h * 0.04));
    leafCluster(out, rng, cpos, h * 0.1, per, c.leaf, { len: 0.1 * scale, width: 0.026 * scale, shape: "lance", puff: 0.42, puffMat: { base: "leaf-olive", color: "#56603f" }, squash: 0.7, droop: 25, fold: 0.2, bend: 0.2 });
  }
  return out;
}

function snakePlant(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = Math.round(rng.range(7, 11));
  const clumps = rep(3, () => [rng.range(-0.04, 0.04), 0, rng.range(-0.04, 0.04)] as Vec3);
  for (let i = 0; i < n; i++) {
    const base = clumps[i % 3];
    const az = rng.range(0, 360);
    const len = h * rng.range(0.55, 1);
    out.push(
      leafAt(base, az, rng.range(0, 16), len, clamp(0.04 + h * 0.035, 0.04, 0.09), c.leaf, {
        shape: "sword",
        bend: rng.range(0.03, 0.15),
        fold: 0.35,
        twist: rng.range(-30, 30),
        spin: rng.range(-60, 60),
      }),
    );
  }
  return out;
}

/** Hengende ranker over pottekanten (pothos, eføy). */
function trailingVines(c: Ctx, o: { vines: number; leafLen: number; mound: number; shape?: LeafShape; spacing?: number }): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const R = Math.max(0.06, c.potR);
  for (let v = 0; v < o.vines; v++) {
    const az = (v / o.vines) * 360 + rng.range(-20, 20);
    const d = dirOf(az, 90);
    const drop = Math.min(c.maxDrop, (c.trail || 0.55) * rng.range(0.55, 1.1));
    const path: Vec3[] = [
      [d[0] * R * 0.5, 0.01, d[2] * R * 0.5],
      [d[0] * R * 1.02, 0.05, d[2] * R * 1.02],
      [d[0] * (R + 0.04), -Math.min(0.12, drop * 0.3), d[2] * (R + 0.04)],
    ];
    if (drop > 0.15) {
      const side = dirOf(az + 90, 90);
      const w = rng.range(-0.06, 0.06);
      path.push([d[0] * (R + 0.07) + side[0] * w, -drop * 0.6, d[2] * (R + 0.07) + side[2] * w]);
      path.push([d[0] * (R + 0.09) + side[0] * w * 1.5, -drop, d[2] * (R + 0.09) + side[2] * w * 1.5]);
    }
    out.push(tube(path, 0.003, c.stem, { radial: 5, seg: path.length * 6 }));
    const total = R * 0.6 + drop + 0.1;
    const count = Math.max(3, Math.round(total / (o.spacing ?? 0.07)));
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const p = along(path, t);
      const hanging = p[1] < 0.02;
      const side = k % 2 === 0 ? 1 : -1;
      const tilt = hanging ? rng.range(95, 140) : rng.range(45, 80);
      const s = rng.range(0.75, 1.15) * (1 - t * 0.3);
      out.push(leafAt(p, az + side * rng.range(25, 70), tilt, o.leafLen * s, o.leafLen * 0.8 * s, c.leaf, { shape: o.shape ?? "heart", bend: 0.3, fold: 0.1, spin: rng.range(-30, 30) }));
    }
  }
  // Tue av blader oppå
  for (let i = 0; i < o.mound; i++) {
    const az = i * 137.5;
    const r = R * rng.range(0.1, 0.7);
    const y = h * rng.range(0.25, 0.75);
    const d = dirOf(az, 90);
    const top: Vec3 = [d[0] * r, y, d[2] * r];
    out.push(tube([[0, 0, 0], [d[0] * r * 0.4, y * 0.7, d[2] * r * 0.4], top], 0.0025, c.stem, { radial: 4, seg: 8 }));
    const len = o.leafLen * rng.range(1, 1.35);
    out.push(leafAt(top, az + rng.range(-30, 30), rng.range(35, 80), len, len * 0.8, c.leaf, { shape: o.shape ?? "heart", bend: 0.35, fold: 0.1 }));
  }
  return out;
}

function pothos(c: Ctx): Part[] {
  return trailingVines(c, { vines: 6, leafLen: 0.085, mound: 18 });
}

function kentiaPalm(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const stems = Math.round(rng.range(3, 5));
  for (let s = 0; s < stems; s++) {
    const az = (s / stems) * 360 + rng.range(-25, 25);
    const top: Vec3 = add(mul(dirOf(az, rng.range(4, 14)), h * rng.range(0.32, 0.55)), [0, 0, 0]);
    const base: Vec3 = mul(dirOf(az, 90), 0.025);
    out.push(rod(base, top, 0.013 + h * 0.003, 0.008, c.stem, 7));
    const fr = Math.round(rng.range(3, 5));
    for (let f = 0; f < fr; f++) {
      const len = h * rng.range(0.48, 0.66);
      out.push(
        leafAt(top, az + rng.range(-70, 70), rng.range(12, 48), len, len * rng.range(0.32, 0.4), c.leaf, {
          shape: "frond",
          bend: rng.range(0.9, 1.4),
          fold: 0.28,
          twist: rng.range(-20, 20),
        }),
      );
    }
  }
  return out;
}

function birdOfParadise(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = Math.round(rng.range(7, 10));
  for (let i = 0; i < n; i++) {
    // Vifteform i xy-planet: bladene sprer seg mot venstre/høyre
    const side = i % 2 === 0 ? 1 : -1;
    const az = side * 90 + rng.range(-25, 25);
    const lean = (i / n) * 35 * rng.range(0.6, 1.1);
    const ph = h * rng.range(0.33, 0.55);
    const base: Vec3 = [side * rng.range(0, 0.03), 0, rng.range(-0.02, 0.02)];
    const top = add(base, mul(dirOf(az, lean), ph));
    out.push(rod(base, top, 0.012, 0.007, c.stem, 6));
    const len = Math.min(h * rng.range(0.34, 0.44), (h - top[1]) / Math.max(0.5, Math.cos((lean + 6) * DEG)));
    out.push(leafAt(top, az, lean + 6, len, len * 0.38, c.leaf, { shape: "lance", bend: 0.18, fold: 0.1, twist: rng.range(-20, 20), spin: 90 }));
  }
  if (c.flowers) {
    for (let k = 0; k < 2; k++) {
      const az = k * 180 + rng.range(-40, 40);
      const top: Vec3 = add([0, 0, 0], mul(dirOf(az, 12), h * rng.range(0.4, 0.55)));
      out.push(rod([0, 0, 0], top, 0.008, 0.006, c.stem, 6));
      // spate (båten), oransje kronblader og blå «tunge»
      out.push(leafAt(top, az, 82, 0.15, 0.035, { base: "leaf", color: "#3f5a3a" }, { shape: "lance", bend: 0.25, fold: 0.5 }));
      for (let p = 0; p < 3; p++) {
        out.push(leafAt(add(top, mul(dirOf(az, 85), 0.05 + p * 0.015)), az + rng.range(-25, 25), 18 + p * 10, 0.09, 0.02, c.flower, { shape: "lance", bend: 0.2, fold: 0.3 }));
      }
      out.push(leafAt(add(top, mul(dirOf(az, 85), 0.06)), az, 50, 0.07, 0.013, { base: "flower", color: "#3c4fb0" }, { shape: "lance", fold: 0.4 }));
    }
  }
  return out;
}

function rubberPlant(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const stems = h > 1 ? 3 : 2;
  const sc = clamp(h / 1.4, 0.6, 1.4);
  for (let s = 0; s < stems; s++) {
    const az0 = s * 120 + rng.range(-20, 20);
    const sh = h * (s === 0 ? 0.95 : rng.range(0.6, 0.85));
    const lean = s === 0 ? 3 : rng.range(6, 14);
    const top = mul(dirOf(az0, lean), sh);
    const base: Vec3 = mul(dirOf(az0, 90), 0.015);
    out.push(rod(base, top, 0.011, 0.007, c.stem, 7));
    const n = Math.round(clamp(sh * 9, 6, 15));
    for (let i = 0; i < n; i++) {
      const t = 0.25 + (i / n) * 0.72;
      const p = lerp3(base, top, t);
      const nearTop = t > 0.85;
      const len = 0.26 * sc * rng.range(0.85, 1.1) * (nearTop ? 0.7 : 1);
      const tilt = nearTop ? rng.range(20, 40) : rng.range(55, 82);
      out.push(leafAt(p, i * 137.5 + az0, tilt, len, len * 0.5, c.leaf, { shape: "oval", bend: 0.25, fold: 0.06 }));
    }
    out.push(leafAt(top, az0, 3, 0.08 * sc, 0.018 * sc, { base: "leaf-dark", color: "#7a2b2b" }, { shape: "lance", bend: 0, fold: 0.4 }));
  }
  return out;
}

function ficusTree(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const tips: Tip[] = [];
  const trunkH = h * 0.45;
  const r = 0.008 + h * 0.006;
  // Flettet stamme
  for (let s = 0; s < 3; s++) {
    const ph = (s / 3) * Math.PI * 2;
    const path = rep(7, (i) => {
      const t = i / 6;
      const a = ph + t * Math.PI * 3;
      return [Math.cos(a) * r * 1.4, t * trunkH, Math.sin(a) * r * 1.4] as Vec3;
    });
    out.push(tube(path, r, c.stem, { radial: 6 }));
  }
  const top: Vec3 = [0, trunkH, 0];
  for (let k = 0; k < 4; k++) {
    grow(out, tips, rng, top, deviate([0, 1, 0], rng.range(20, 45), rng), h * 0.16, r * 1.1, 1, c.stem, { spread: 35, children: 2, shrink: 0.8, up: 0.2 });
  }
  const scale = clamp(h / 1.9, 0.6, 2);
  const per = Math.max(8, Math.floor(200 / tips.length));
  for (const tip of tips) {
    leafCluster(out, rng, add(tip.p, mul(tip.d, h * 0.03)), h * 0.13, per, c.leaf, { len: 0.09 * scale, width: 0.045 * scale, shape: "oval", puff: 0.5, squash: 0.85, droop: 40, bend: 0.4 });
  }
  return out;
}

function zzPlant(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = Math.round(rng.range(7, 10));
  const sc = clamp(h / 0.7, 0.6, 1.6);
  for (let i = 0; i < n; i++) {
    const az = i * 137.5 + rng.range(-10, 10);
    const L = h * rng.range(0.6, 1);
    const lean = rng.range(5, 28);
    const d = dirOf(az, lean);
    const out1 = dirOf(az, 90);
    const path: Vec3[] = [mul(out1, 0.015), add(mul(d, L * 0.5), mul(out1, 0.01)), add(mul(d, L), mul(out1, L * 0.08))];
    out.push(tube(path, 0.006, c.stem, { radial: 6, seg: 12 }));
    const pairs = Math.round(rng.range(5, 8));
    for (let k = 0; k < pairs; k++) {
      const t = 0.3 + (k / pairs) * 0.68;
      const p = along(path, t);
      const len = 0.075 * sc * rng.range(0.85, 1.1);
      for (const side of [-1, 1]) {
        out.push(leafAt(p, az + side * 75, lean + rng.range(35, 55), len, len * 0.5, c.leaf, { shape: "oval", bend: 0.2, fold: 0.12 }));
      }
    }
    out.push(leafAt(path[2], az, lean + 10, 0.07 * sc, 0.035 * sc, c.leaf, { shape: "oval", bend: 0.15 }));
  }
  return out;
}

function calathea(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = Math.round(rng.range(13, 17));
  const alt: MaterialRef = { base: "leaf-light", color: "#7d9a68" };
  for (let i = 0; i < n; i++) {
    const az = i * 137.5 + rng.range(-10, 10);
    const len = h * rng.range(0.45, 0.62);
    const tilt = rng.range(22, 55);
    const y = Math.max(h * 0.2, Math.min(h * rng.range(0.3, 0.55), h - len * Math.cos(tilt * DEG)));
    const r = h * rng.range(0.06, 0.18);
    const d = dirOf(az, 90);
    const top: Vec3 = [d[0] * r, y, d[2] * r];
    out.push(tube([[0, 0, 0], [d[0] * r * 0.3, y * 0.6, d[2] * r * 0.3], top], 0.003, c.stem, { radial: 5, seg: 8 }));
    out.push(leafAt(top, az, tilt, len, len * 0.5, i % 3 === 1 ? alt : c.leaf, { shape: "oval", bend: 0.3, fold: 0.15, spin: rng.range(-20, 20) }));
  }
  return out;
}

/** Ribbet søyle (kaktus): ekstrudert stjerneprofil + avrundet topp. */
function ribbedColumn(base: Vec3, height: number, R: number, mat: MaterialRef, ribs = 9): Part[] {
  const shape: Vec2[] = rep(ribs * 6, (i) => {
    const a = (i / (ribs * 6)) * Math.PI * 2;
    const rr = R * (0.86 + 0.14 * Math.pow(Math.abs(Math.cos((a * ribs) / 2)), 0.6));
    return [Math.cos(a) * rr, Math.sin(a) * rr] as Vec2;
  });
  const body = Math.max(0.02, height - R * 0.8);
  return [
    extrude(shape, body, mat, { at: [base[0], base[1] + body / 2, base[2]], rot: [-90, 0, 0] }),
    sphere(R * 0.97, mat, { at: [base[0], base[1] + body, base[2]], scale: [1, 0.85, 1], seg: 14 }),
  ];
}

function cactus(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const R = clamp(0.035 + h * 0.035, 0.035, 0.16);
  out.push(...ribbedColumn([0, 0, 0], h, R, c.leaf));
  if (h > 0.5) {
    const arms = rng.next() < 0.5 ? 1 : 2;
    for (let a = 0; a < arms; a++) {
      const side = a === 0 ? 1 : -1;
      const az = side * 90 + rng.range(-30, 30);
      const d = dirOf(az, 90);
      const y = h * rng.range(0.35, 0.55);
      const reach = R * 2.2;
      const ar = R * 0.72;
      const elbow: Vec3 = [d[0] * reach, y + ar * 0.6, d[2] * reach];
      out.push(rod([0, y, 0], elbow, ar, ar, c.leaf, 12));
      out.push(sphere(ar, c.leaf, { at: elbow, seg: 12 }));
      out.push(...ribbedColumn(elbow, h * rng.range(0.25, 0.4), ar, c.leaf, 8));
    }
  }
  if (h > 0.35) {
    // Ung sidesøyle ved foten
    const d = dirOf(rng.range(0, 360), 90);
    out.push(...ribbedColumn([d[0] * R * 1.9, 0, d[2] * R * 1.9], h * rng.range(0.25, 0.45), R * 0.7, c.leaf, 8));
  }
  if (c.flowers) {
    rep(5, (i) => out.push(leafAt([0, h - R * 0.1, 0], i * 72, 60, R * 0.7, R * 0.45, c.flower, { shape: "round", bend: -0.3 })));
  }
  return out;
}

function succulentBowl(c: Ctx): Part[] {
  const { rng } = c;
  const out: Part[] = [];
  const R = Math.max(0.08, c.potR);
  const palette: MaterialRef[] = [c.leaf, { base: "leaf", color: "#8fb0a0" }, { base: "leaf", color: "#a9b98a" }, { base: "leaf", color: "#b9a0ae" }];
  const k = Math.round(clamp(R * 40, 4, 8));
  for (let i = 0; i < k; i++) {
    const a = i * 137.5;
    const rr = i === 0 ? 0 : R * 0.6 * Math.sqrt(i / k);
    const center = mul(dirOf(a, 90), rr);
    const size = rng.range(0.03, 0.055) * (i === 0 ? 1.3 : 1);
    const mat = palette[i % palette.length];
    const layers = 3;
    for (let l = 0; l < layers; l++) {
      const m = 6 + l;
      for (let j = 0; j < m; j++) {
        const az = j * (360 / m) + l * 23;
        const tilt = 25 + l * 25;
        const len = size * (0.55 + l * 0.25);
        out.push(leafAt(add(center, [0, 0.005, 0]), az, tilt, len, len * 0.55, mat, { shape: "oval", fold: 0.35, bend: -0.15 }));
      }
    }
  }
  // Småstein
  rep(8, () => {
    const p = mul(dirOf(rng.range(0, 360), 90), R * rng.range(0.3, 0.85));
    out.push(sphere(rng.range(0.008, 0.016), "stone-grey", { at: [p[0], 0.002, p[2]], scale: [1, 0.55, 1], seg: 6 }));
  });
  return out;
}

function lavender(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const cr = h * 0.35;
  rep(40, (i) => {
    const p = mul(dirOf(i * 137.5, 90), cr * 0.4 * Math.sqrt(rng.next()));
    out.push(leafAt(p, rng.range(0, 360), rng.range(10, 55), h * rng.range(0.25, 0.4), 0.012, c.leaf, { shape: "lance", bend: 0.3, fold: 0.3 }));
  });
  const spikes = c.flowers ? 44 : 0;
  for (let i = 0; i < spikes; i++) {
    const base = mul(dirOf(i * 137.5, 90), cr * 0.35 * Math.sqrt(rng.next()));
    const lean = rng.range(4, 30);
    const L = h * rng.range(0.75, 1) / Math.cos(lean * DEG);
    const d = dirOf(Math.atan2(base[0], base[2]) / DEG + rng.range(-30, 30), lean);
    const tip = add(base, mul(d, L));
    out.push(rod(base, tip, 0.002, 0.0015, c.stem, 4));
    const { az, tilt } = angles(d);
    out.push(group([sphere(0.011, c.flower, { scale: [1, 4, 1], seg: 6, rot: [tilt, 0, 0] })], { at: sub(tip, mul(d, 0.035)), rot: [0, az, 0] }));
  }
  return out;
}

function herbs(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const R = Math.max(0.06, c.potR);
  const basil: MaterialRef = { base: "leaf-light", color: "#5f9a3a" };
  const rosemary: MaterialRef = { base: "leaf-olive", color: "#5d7457" };
  const parsley: MaterialRef = c.leaf;
  // Basilikum
  const pb = mul(dirOf(0, 90), R * 0.45);
  rep(3, (s) => {
    const top = add(pb, mul(dirOf(s * 120 + rng.range(-20, 20), rng.range(5, 20)), h * rng.range(0.55, 0.85)));
    out.push(rod(pb, top, 0.004, 0.003, GREEN_STEM, 5));
    rep(4, (k) => {
      const p = lerp3(pb, top, 0.35 + k * 0.2);
      for (const side of [0, 180]) out.push(leafAt(p, k * 90 + side, rng.range(50, 80), 0.05, 0.032, basil, { shape: "oval", bend: 0.4, fold: 0.3 }));
    });
  });
  // Rosmarin
  const pr = mul(dirOf(120, 90), R * 0.45);
  rep(8, (s) => {
    const d = dirOf(s * 45 + rng.range(-15, 15), rng.range(5, 25));
    const top = add(pr, mul(d, h * rng.range(0.6, 1)));
    out.push(rod(pr, top, 0.0025, 0.0015, "bark", 4));
    rep(6, (k) => out.push(leafAt(lerp3(pr, top, 0.25 + k * 0.12), k * 137, rng.range(30, 60), 0.025, 0.006, rosemary, { shape: "needle" })));
  });
  // Persille
  const pp = mul(dirOf(240, 90), R * 0.45);
  rep(14, (s) => {
    const d = dirOf(s * 137.5, rng.range(10, 40));
    const top = add(pp, mul(d, h * rng.range(0.4, 0.7)));
    out.push(rod(pp, top, 0.0018, 0.0015, GREEN_STEM, 4));
    rep(3, (k) => out.push(leafAt(top, s * 137.5 + (k - 1) * 50, rng.range(40, 80), 0.03, 0.03, parsley, { shape: "round", fold: 0.2, bend: 0.2 })));
  });
  return out;
}

function boxwoodBall(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const R = h / 2;
  const center: Vec3 = [0, R * 0.98, 0];
  out.push(sphere(R * 0.93, c.leaf, { at: center, seg: 18 }));
  rep(8, () => {
    const d = dirOf(rng.range(0, 360), rng.range(20, 110));
    out.push(sphere(R * rng.range(0.35, 0.5), c.leaf, { at: add(center, mul(d, R * 0.6)), seg: 10 }));
  });
  const n = Math.round(clamp(R * 600, 80, 200));
  const sc = clamp(R / 0.3, 0.6, 2);
  for (let i = 0; i < n; i++) {
    // Fibonacci-kule for jevn fordeling
    const y = 1 - (2 * (i + 0.5)) / n;
    const tilt = Math.acos(y) / DEG;
    if (tilt > 150) continue;
    const az = i * 137.508;
    const d = dirOf(az, tilt);
    out.push(leafAt(add(center, mul(d, R * 0.94)), az + rng.range(-40, 40), clamp(tilt + rng.range(-30, 30), 5, 170), 0.04 * sc, 0.024 * sc, c.leaf, { shape: "oval", bend: 0.2, fold: 0.2 }));
  }
  return out;
}

function ornamentalGrass(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = 100;
  for (let i = 0; i < n; i++) {
    const a = i * 137.5;
    const rr = Math.sqrt(rng.next());
    const p = mul(dirOf(a, 90), 0.07 * rr * clamp(h, 0.5, 2));
    out.push(
      leafAt(p, a + rng.range(-25, 25), 4 + rr * 30 + rng.range(0, 10), h * rng.range(0.55, 0.88), rng.range(0.012, 0.018), c.leaf, {
        shape: "lance",
        bend: 0.5 + rr * 1.1,
        fold: 0.3,
        twist: rng.range(-30, 30),
      }),
    );
  }
  if (c.flowers) {
    rep(12, (i) => {
      const d = dirOf(i * 137.5, rng.range(3, 20));
      const tip = mul(d, h * rng.range(0.88, 1));
      out.push(rod([0, 0, 0], tip, 0.0025, 0.002, c.leaf, 4));
      const { az, tilt } = angles(d);
      out.push(group([sphere(0.022, c.flower, { scale: [1, 6, 1], seg: 6, rot: [tilt, 0, 0] })], { at: sub(tip, mul(d, 0.1)), rot: [0, az, 0] }));
    });
  }
  return out;
}

function hydrangea(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const n = Math.round(rng.range(8, 12));
  const sc = clamp(h / 0.9, 0.5, 1.8);
  for (let i = 0; i < n; i++) {
    const az = i * 137.5 + rng.range(-10, 10);
    const lean = rng.range(10, 45);
    const hr = 0.085 * sc * rng.range(0.85, 1.15);
    const L = (h - hr) * rng.range(0.7, 1) / Math.cos(lean * DEG);
    const d = dirOf(az, lean);
    const base = mul(dirOf(az, 90), 0.02);
    const top = add(base, mul(d, L));
    out.push(rod(base, top, 0.005, 0.004, c.stem, 5));
    rep(3, (k) => {
      const p = lerp3(base, top, 0.35 + k * 0.2);
      for (const side of [-1, 1]) {
        out.push(leafAt(p, az + side * 80 + k * 40, rng.range(55, 85), 0.12 * sc, 0.075 * sc, c.leaf, { shape: "oval", bend: 0.35, fold: 0.15 }));
      }
    });
    if (c.flowers) {
      const center = add(top, mul(d, hr * 0.6));
      out.push(sphere(hr, c.flower, { at: center, seg: 12, scale: [1, 0.85, 1] }));
      rep(5, (k) => out.push(sphere(hr * 0.55, c.flower, { at: add(center, mul(dirOf(k * 72 + i * 30, 55), hr * 0.7)), seg: 8 })));
    }
  }
  return out;
}

function japaneseMaple(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const tips: Tip[] = [];
  const r0 = 0.015 + h * 0.012;
  const stems = 3;
  for (let s = 0; s < stems; s++) {
    const d = dirOf(s * 120 + rng.range(-20, 20), rng.range(15, 30));
    grow(out, tips, rng, [0, 0, 0], d, h * 0.3, r0, 2, c.stem, { spread: 38, children: 2, shrink: 0.75, up: 0.3, joints: true });
  }
  const sc = clamp(h / 2.2, 0.5, 2);
  const per = Math.max(8, Math.floor(200 / tips.length));
  for (const tip of tips) {
    const p = add(tip.p, [0, h * 0.02, 0]);
    // Lagdelt «sky»: flat, mørkere kjerne + blader som stikker ut på oversiden og kanten
    out.push(sphere(h * 0.085, c.leaf, { at: p, scale: [1.35, 0.5, 1.35], seg: 8, rot: [0, rng.range(0, 90), 0] }));
    for (let i = 0; i < per; i++) {
      const a = rng.range(0, 360);
      const rr = h * 0.11 * Math.sqrt(rng.next()) + h * 0.03;
      const q = add(p, [Math.sin(a * DEG) * rr, rng.range(-0.01, h * 0.045), Math.cos(a * DEG) * rr]);
      out.push(leafAt(q, a, rng.range(55, 115), 0.09 * sc, 0.095 * sc, c.leaf, { shape: "heart", bend: 0.25, fold: 0.15, spin: rng.range(-30, 30) }));
    }
  }
  return out;
}

/** Radius på en lathe-stamme i høyde y. */
function profileR(profile: Vec2[], y: number): number {
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1);
  }
  return profile[profile.length - 1][0];
}

function birchTree(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const s = h / 8;
  const R = 0.14 * s;
  const profile: Vec2[] = [
    [R * 1.5, 0],
    [R * 1.1, 0.25 * s],
    [R, 0.6 * s],
    [R * 0.75, h * 0.45],
    [R * 0.45, h * 0.75],
    [R * 0.18, h * 0.95],
    [0, h * 0.96],
  ];
  out.push(lathe(profile, c.stem, { seg: 14 }));
  // Svarte barkmerker
  rep(26, () => {
    const y = rng.range(0.2, h * 0.7);
    const r = profileR(profile, y);
    out.push(group([box([r * rng.range(0.6, 1.2), 0.02 * s + rng.range(0, 0.02), 0.012], "black-matte", { at: [0, 0, r * 0.97] })], { at: [0, y, 0], rot: [0, rng.range(0, 360), 0] }));
  });
  // Greiner
  const nb = 12;
  const tips: Tip[] = [];
  for (let i = 0; i < nb; i++) {
    const y = h * (0.35 + (i / nb) * 0.55);
    const az = i * 137.5;
    const r = profileR(profile, y);
    const d = dirOf(az, rng.range(35, 60));
    const L = h * (0.3 - (i / nb) * 0.18) * rng.range(0.8, 1.1);
    const p0: Vec3 = [Math.sin(az * DEG) * r * 0.5, y, Math.cos(az * DEG) * r * 0.5];
    const p1 = add(p0, mul(d, L));
    out.push(rod(p0, p1, r * 0.45, r * 0.15, c.stem, 6));
    tips.push({ p: p1, d });
    // hengende kvister
    rep(1, () => {
      const q = lerp3(p0, p1, rng.range(0.5, 1));
      out.push(rod(q, add(q, mul(dirOf(az + rng.range(-40, 40), rng.range(130, 160)), h * 0.08)), 0.006 * s, 0.003, "bark", 4));
    });
  }
  // Løvverk: lett, luftig krone av mange små klaser langs greinene
  const inner: MaterialRef = { base: "leaf", color: "#58803a" };
  const clusters: Vec3[] = [];
  for (const t of tips) {
    const base = add(t.p, mul(t.d, -h * 0.12));
    for (const f of [0, 0.5, 1]) clusters.push(add(lerp3(base, t.p, f), [rng.range(-0.2, 0.2) * s, -h * 0.02, rng.range(-0.2, 0.2) * s]));
  }
  rep(6, (i) => clusters.push([rng.range(-0.5, 0.5) * s, h * (0.7 + i * 0.045), rng.range(-0.5, 0.5) * s]));
  const per = Math.max(4, Math.floor(200 / clusters.length));
  for (const cp of clusters) {
    leafCluster(out, rng, cp, h * rng.range(0.04, 0.055), per, c.leaf, { len: 0.22 * s, width: 0.17 * s, shape: "heart", puff: 0.6, puffMat: inner, squash: 0.9, droop: 50, bend: 0.3 });
  }
  return out;
}

function pine(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const s = h / 9;
  const R = 0.16 * s;
  out.push(lathe([[R * 1.4, 0], [R, 0.4 * s], [R * 0.8, h * 0.4], [R * 0.78, h * 0.4 + 0.001]], c.stem, { seg: 12 }));
  out.push(lathe([[R * 0.78, h * 0.4], [R * 0.5, h * 0.75], [R * 0.2, h * 0.93], [0, h * 0.94]], { base: "bark", color: "#b0683a" }, { seg: 12 }));
  const nb = 12;
  const needles: MaterialRef = c.leaf;
  for (let i = 0; i < nb; i++) {
    const t = i / (nb - 1);
    const y = h * (0.55 + t * 0.38);
    const az = i * 137.5 + rng.range(-20, 20);
    const L = h * (0.19 - t * 0.11) * rng.range(0.8, 1.15);
    const d = dirOf(az, rng.range(55, 85));
    const p0: Vec3 = [0, y, 0];
    const p1 = add(p0, mul(d, L));
    out.push(rod(p0, p1, R * 0.35, R * 0.12, { base: "bark", color: "#8a5536" }, 6));
    const pr = h * rng.range(0.035, 0.05);
    // 2–3 nålklaser per grein: mørk kjerne + nålvifter som stråler ut
    rep(3, (j) => {
      const cpos = add(lerp3(p0, p1, 0.55 + j * 0.22), [rng.range(-1, 1) * pr * 0.6, pr * 0.4, rng.range(-1, 1) * pr * 0.6]);
      out.push(sphere(pr, { base: "leaf-dark", color: "#1f3520" }, { at: cpos, scale: [1.3, 0.7, 1.3], seg: 8 }));
      rep(6, (k) => {
        const ka = k * 60 + rng.range(-15, 15);
        out.push(leafAt(add(cpos, mul(dirOf(ka, 90), pr * 0.5)), ka, rng.range(55, 95), pr * 1.3, pr * 0.9, needles, { shape: "frond", bend: 0.3, fold: -0.1 }));
      });
    });
  }
  out.push(sphere(h * 0.05, needles, { at: [0, h * 0.94, 0], scale: [1.2, 0.7, 1.2], seg: 8 }));
  return out;
}

function spruce(c: Ctx): Part[] {
  const { h, rng } = c;
  const out: Part[] = [];
  const y0 = h * 0.08;
  const Rb = h * 0.22;
  const core: MaterialRef = { base: "leaf-dark", color: "#1b3020" };
  out.push(cyl(0.05 + h * 0.012, h * 0.98, c.stem, { rTop: 0.01, seg: 10 }));
  // Lagdelte «skjørt» (korte, vide kjegler) + hengende nålvifter i kanten for en taggete silhuett
  const tiers = Math.round(clamp(h / 0.5, 7, 15));
  const gap = (h - y0) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y = y0 + i * gap;
    const f = 1 - (y - y0) / (h - y0);
    const R = Rb * Math.pow(f, 0.9) + 0.1;
    out.push(cyl(R * 0.85, gap * 1.5, core, { rTop: R * 0.22, at: [rng.range(-0.02, 0.02) * h, y, rng.range(-0.02, 0.02) * h], seg: 9, rot: [rng.range(-3, 3), i * 29, rng.range(-3, 3)] }));
    const m = Math.round(clamp(R * 8, 6, 12));
    for (let k = 0; k < m; k++) {
      const az = (k / m) * 360 + i * 17 + rng.range(-10, 10);
      const d = dirOf(az, 90);
      const len = R * rng.range(0.45, 0.6);
      out.push(leafAt([d[0] * R * 0.55, y + gap * 0.35, d[2] * R * 0.55], az, rng.range(98, 115), len, len * 0.9, c.leaf, { shape: "frond", bend: 0.35, fold: -0.25, twist: rng.range(-20, 20) }));
    }
  }
  out.push(cyl(0.12, gap * 1.6, core, { rTop: 0, at: [0, h - gap * 1.6, 0], seg: 7 }));
  return out;
}

export const SPECIES: Record<Species, SpeciesInfo> = {
  monstera: { name: "Monstera", height: 1.2, spread: 1, pot: "cylinder", potMaterial: "ceramic", potRatio: 0.26, leaf: GLOSSY_DARK, stem: GREEN_STEM, flower: "flower", build: monstera },
  "fiddle-leaf-fig": { name: "Fiolinfiken", height: 1.7, spread: 0.45, pot: "basket", potMaterial: "rattan", potRatio: 0.2, leaf: { base: "leaf", color: "#2f5a2a", roughness: 0.35 }, stem: { base: "bark", color: "#7d6a55" }, flower: "flower", build: fiddleLeafFig },
  "olive-tree": { name: "Oliventre", height: 1.6, spread: 0.55, pot: "tapered", potMaterial: "ceramic-terracotta", potRatio: 0.24, leaf: "leaf-olive", stem: { base: "bark", color: "#6f6253" }, flower: "flower", build: oliveTree },
  "snake-plant": { name: "Svigermors tunge", height: 0.85, spread: 0.4, pot: "cylinder", potMaterial: "ceramic-black", potRatio: 0.3, leaf: { base: "leaf-dark", color: "#2f4d2c" }, stem: GREEN_STEM, flower: "flower", build: snakePlant },
  pothos: { name: "Gullranke", height: 0.5, spread: 0.9, pot: "cylinder", potMaterial: "ceramic-sand", potRatio: 0.45, leaf: "leaf-variegated", stem: GREEN_STEM, flower: "flower", build: pothos },
  "kentia-palm": { name: "Kentiapalme", height: 1.9, spread: 0.75, pot: "basket", potMaterial: "rattan", potRatio: 0.2, leaf: { base: "leaf", color: "#3f6a33" }, stem: GREEN_STEM, flower: "flower", build: kentiaPalm },
  "bird-of-paradise": { name: "Paradisfugl (strelitzia)", height: 1.6, spread: 0.7, pot: "cylinder", potMaterial: "ceramic", potRatio: 0.22, leaf: { base: "leaf", color: "#3b6338" }, stem: GREEN_STEM, flower: { base: "flower", color: "#f08a24" }, build: birdOfParadise },
  "rubber-plant": { name: "Gummifiken", height: 1.4, spread: 0.55, pot: "tapered", potMaterial: "ceramic-black", potRatio: 0.24, leaf: { base: "leaf-dark", color: "#1f3a22", roughness: 0.3 }, stem: { base: "bark", color: "#6a5a45" }, flower: "flower", build: rubberPlant },
  "ficus-tree": { name: "Benjaminfiken", height: 1.9, spread: 0.55, pot: "cylinder", potMaterial: "concrete", potRatio: 0.2, leaf: GLOSSY_DARK, stem: { base: "bark", color: "#8a7a62" }, flower: "flower", build: ficusTree },
  "zz-plant": { name: "Zamioculcas (ZZ)", height: 0.75, spread: 0.6, pot: "cube", potMaterial: "white-matte", potRatio: 0.32, leaf: GLOSSY_DARK, stem: { base: "leaf", color: "#4d6b35" }, flower: "flower", build: zzPlant },
  calathea: { name: "Calathea", height: 0.65, spread: 0.9, pot: "cylinder", potMaterial: "ceramic-green", potRatio: 0.3, leaf: { base: "leaf", color: "#3f5f3d" }, stem: { base: "leaf", color: "#6b4a5a" }, flower: "flower", build: calathea },
  cactus: { name: "Søylekaktus", height: 1.2, spread: 0.3, pot: "tapered", potMaterial: "ceramic-terracotta", potRatio: 0.2, leaf: { base: "leaf", color: "#4f7d4b", roughness: 0.75 }, stem: GREEN_STEM, flower: { base: "flower", color: "#e87aa0" }, build: cactus },
  "succulent-bowl": { name: "Sukkulentskål", height: 0.2, spread: 2.5, pot: "bowl", potMaterial: "ceramic-sand", potRatio: 0.55, leaf: { base: "leaf", color: "#7fa08a" }, stem: GREEN_STEM, flower: "flower", build: succulentBowl },
  lavender: { name: "Lavendel", height: 0.55, spread: 1, pot: "tapered", potMaterial: "ceramic-terracotta", potRatio: 0.38, leaf: { base: "leaf-olive", color: "#8a9a7b" }, stem: { base: "leaf-olive", color: "#7d8a63" }, flower: { base: "flower", color: "#7b6bb5" }, build: lavender },
  herbs: { name: "Urter", height: 0.4, spread: 1.4, pot: "tapered", potMaterial: "ceramic-terracotta", potRatio: 0.45, leaf: { base: "leaf-light", color: "#4f8a35" }, stem: GREEN_STEM, flower: "flower", build: herbs },
  "boxwood-ball": { name: "Buksbomkule", height: 0.8, spread: 1, pot: "cube", potMaterial: "concrete", potRatio: 0.35, leaf: { base: "leaf-dark", color: "#3b5a2b" }, stem: "bark", flower: "flower", build: boxwoodBall },
  "ornamental-grass": { name: "Prydgress", height: 1.1, spread: 0.9, pot: "cube", potMaterial: "anthracite-alu", potRatio: 0.3, leaf: { base: "leaf-olive", color: "#8b9a5b" }, stem: GREEN_STEM, flower: { base: "flower", color: "#d8c8a0" }, build: ornamentalGrass },
  hydrangea: { name: "Hortensia", height: 0.9, spread: 1, pot: "tapered", potMaterial: "ceramic", potRatio: 0.32, leaf: "leaf", stem: GREEN_STEM, flower: { base: "flower", color: "#a9b7e3" }, build: hydrangea },
  "japanese-maple": { name: "Japansk lønn", height: 2.2, spread: 1, pot: "bowl", potMaterial: "ceramic-black", potRatio: 0.16, leaf: { base: "leaf-autumn", color: "#9b2d22" }, stem: { base: "bark", color: "#4a3f3a" }, flower: "flower", build: japaneseMaple },
  "birch-tree": { name: "Bjørk", height: 8, spread: 0.55, pot: "none", potMaterial: "concrete", potRatio: 0.1, leaf: { base: "leaf-light", color: "#7aa04a" }, stem: "bark-birch", flower: "flower", build: birchTree },
  pine: { name: "Furu", height: 9, spread: 0.5, pot: "none", potMaterial: "concrete", potRatio: 0.1, leaf: { base: "leaf-dark", color: "#2e4a2c" }, stem: { base: "bark", color: "#5e4a3c" }, flower: "flower", build: pine },
  spruce: { name: "Gran", height: 7, spread: 0.45, pot: "none", potMaterial: "concrete", potRatio: 0.1, leaf: { base: "leaf-dark", color: "#24402a" }, stem: "bark", flower: "flower", build: spruce },
};

export const SPECIES_IDS = Object.keys(SPECIES) as Species[];

export interface PlantOpts {
  /** Høyde på planten over jordoverflaten (m). 0 = artens standard. */
  height?: number;
  seed?: number | string;
  leafMaterial?: MaterialRef;
  stemMaterial?: MaterialRef;
  flowerMaterial?: MaterialRef;
  flowers?: boolean;
  potR?: number;
  maxDrop?: number;
  trail?: number;
}

/** Bygg en plante (uten potte) med origo på jordoverflaten. Gjenbrukes av plantekasser, pergola o.l. */
export function plantParts(species: Species, o: PlantOpts = {}): Part[] {
  const info = SPECIES[species] ?? SPECIES.monstera;
  const h = o.height && o.height > 0 ? o.height : info.height * (1 - info.potRatio);
  return info.build({
    h,
    rng: seeded(`${species}:${o.seed ?? 1}`),
    leaf: o.leafMaterial || info.leaf,
    stem: o.stemMaterial || info.stem,
    flower: o.flowerMaterial || info.flower,
    flowers: o.flowers ?? true,
    potR: o.potR ?? 0.12,
    maxDrop: o.maxDrop ?? 1,
    trail: o.trail ?? 0,
  });
}

// ─── Potter ───────────────────────────────────────────────────────────────────

export interface PotResult {
  parts: Part[];
  /** Jordoverflatens høyde (m). */
  soilY: number;
  /** Indre radius ved kanten. */
  innerR: number;
}

/** Potte med jord. R = ytre radius ved kanten, H = høyde. */
export function potParts(style: Exclude<PotStyle, "auto">, R: number, H: number, material: MaterialRef, soil: MaterialRef = "soil"): PotResult {
  const w = clamp(R * 0.06, 0.006, 0.02);
  switch (style) {
    case "none":
      return { parts: [], soilY: 0, innerR: R };
    case "cube": {
      const s = R * 2;
      return {
        parts: [box([s, H, s], material, { r: Math.min(0.012, s * 0.05) }), box([s - w * 2, 0.01, s - w * 2], soil, { at: [0, H - 0.025, 0] })],
        soilY: H - 0.015,
        innerR: R - w,
      };
    }
    case "tapered": {
      const prof: Vec2[] = [
        [0, 0],
        [R * 0.7, 0],
        [R * 0.72, 0.01],
        [R * 0.9, H * 0.8],
        [R, H * 0.81],
        [R, H],
        [R - w, H],
        [R - w, H * 0.83],
        [R * 0.86 - w, H * 0.8],
      ];
      return { parts: [lathe(prof, material, { seg: 28 }), cyl(R * 0.86 - w, 0.01, soil, { at: [0, H * 0.86, 0], seg: 20 })], soilY: H * 0.86 + 0.01, innerR: R - w };
    }
    case "bowl": {
      const prof: Vec2[] = [
        [0, 0],
        [R * 0.5, 0],
        [R * 0.53, 0.008],
        [R * 0.85, H * 0.42],
        [R, H * 0.9],
        [R, H],
        [R - w, H],
        [R - w, H * 0.9],
      ];
      return { parts: [lathe(prof, material, { seg: 32 }), cyl(R - w * 1.2, 0.01, soil, { at: [0, H * 0.82, 0], seg: 24 })], soilY: H * 0.82 + 0.01, innerR: R - w };
    }
    case "basket": {
      const prof: Vec2[] = [
        [0, 0],
        [R * 0.86, 0],
        [R * 0.88, 0.01],
        [R, H],
        [R - w, H],
        [R - w, H - 0.03],
      ];
      const ring: Vec3[] = rep(24, (i) => {
        const a = (i / 24) * Math.PI * 2;
        return [Math.cos(a) * R, H, Math.sin(a) * R] as Vec3;
      });
      return {
        parts: [lathe(prof, material, { seg: 28 }), tube(ring, clamp(R * 0.05, 0.006, 0.014), material, { closed: true, radial: 6 }), cyl(R - w, 0.01, soil, { at: [0, H - 0.05, 0], seg: 20 })],
        soilY: H - 0.04,
        innerR: R - w,
      };
    }
    default: {
      const prof: Vec2[] = [
        [0, 0],
        [R * 0.95, 0],
        [R, 0.012],
        [R, H],
        [R - w, H],
        [R - w, H - 0.04],
      ];
      return { parts: [lathe(prof, material, { seg: 32 }), cyl(R - w, 0.01, soil, { at: [0, H - 0.035, 0], seg: 24 })], soilY: H - 0.025, innerR: R - w };
    }
  }
}

type Stand = "none" | "legs" | "stool" | "wire";

function standParts(style: Stand, R: number, h: number, material: MaterialRef): Part[] {
  if (style === "none" || h <= 0) return [];
  if (style === "stool") return [cyl(R * 1.05, h, material, { seg: 32 })];
  if (style === "wire") {
    const ring = rep(24, (i) => {
      const a = (i / 24) * Math.PI * 2;
      return [Math.cos(a) * R * 0.85, h, Math.sin(a) * R * 0.85] as Vec3;
    });
    return [
      tube(ring, 0.005, material, { closed: true, radial: 5 }),
      ...rep(3, (i) => {
        const a = (i / 3) * 360 + 30;
        const top = mul(dirOf(a, 90), R * 0.85);
        const foot = mul(dirOf(a, 90), R * 1.05);
        return rod([foot[0], 0, foot[2]], [top[0], h, top[2]], 0.005, 0.005, material, 6);
      }),
    ];
  }
  // Treben (mid-century plantestativ): ring + fire skrå ben
  const parts: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + 45;
    const top = mul(dirOf(a, 90), R * 0.7);
    const foot = mul(dirOf(a, 90), R * 1.05);
    parts.push(rod([foot[0], 0, foot[2]], [top[0], h, top[2]], 0.014, 0.017, material, 8));
  }
  parts.push(cyl(R * 0.78, 0.018, material, { at: [0, h - 0.018, 0], seg: 28 }));
  return parts;
}

// ─── Props ────────────────────────────────────────────────────────────────────

export const plant = defineProp({
  id: "plant",
  name: "Plante",
  category: "plants",
  description:
    "Parametrisk plante i potte. Velg art (species): monstera, fiddle-leaf-fig, olive-tree, snake-plant, pothos, kentia-palm, bird-of-paradise, rubber-plant, ficus-tree, zz-plant, calathea, cactus, succulent-bowl, lavender, herbs, boxwood-ball, ornamental-grass, hydrangea, japanese-maple, birch-tree, pine, spruce. Potte og størrelse velges automatisk ut fra arten, men kan overstyres.",
  params: {
    species: "monstera" as Species,
    /** Totalhøyde fra gulv (inkl. potte, ekskl. stativ). 0 = artens standard. */
    height: 0,
    seed: 1,
    potStyle: "auto" as PotStyle,
    potMaterial: "" as MaterialRef,
    /** 0 = automatisk ut fra høyden. */
    potHeight: 0,
    potDiameter: 0,
    stand: "none" as Stand,
    standHeight: 0.3,
    standMaterial: "oak" as MaterialRef,
    leafMaterial: "" as MaterialRef,
    stemMaterial: "" as MaterialRef,
    flowerMaterial: "" as MaterialRef,
    flowers: true,
    trailLength: 0,
  },
  docs: {
    species:
      "Art: monstera | fiddle-leaf-fig | olive-tree | snake-plant | pothos (hengende) | kentia-palm | bird-of-paradise | rubber-plant | ficus-tree | zz-plant | calathea | cactus | succulent-bowl | lavender | herbs | boxwood-ball | ornamental-grass | hydrangea | japanese-maple | birch-tree (ute, 8 m) | pine (furu, ute) | spruce (gran, ute)",
    height: "Totalhøyde i meter fra gulv til topp, inkl. potte (ekskl. stativ). 0 = typisk høyde for arten",
    seed: "Endre for en annen variant av samme art (bladplassering er deterministisk)",
    potStyle: "auto | cylinder | tapered (klassisk terrakotta) | bowl (lav skål) | cube | basket (rotting) | none (plantet i bakken)",
    potMaterial: "Pottemateriale, f.eks. ceramic, ceramic-terracotta, ceramic-black, concrete, rattan. Tom = artens standard",
    potHeight: "Pottehøyde (m). 0 = auto ut fra plantehøyden",
    potDiameter: "Ytre diameter på potten (m). 0 = auto",
    stand: "Plantestativ under potten: none | legs (treben) | stool (sokkel) | wire (metalltråd)",
    standHeight: "Høyde på stativet (m)",
    leafMaterial: "Bladmateriale/farge, f.eks. leaf, leaf-dark, leaf-olive, '#3f6b35'. Tom = artens standard",
    flowerMaterial: "Blomsterfarge (strelitzia, lavendel, hortensia, prydgress-dusker, kaktusblomst)",
    flowers: "Vis blomster der arten har det",
    trailLength: "Lengde på hengende ranker (pothos), m. 0 = auto. Begrenses av avstand til gulvet",
  },
  build: (p) => {
    const info = SPECIES[p.species] ?? SPECIES.monstera;
    const H = p.height > 0 ? p.height : info.height;
    const style = p.potStyle === "auto" ? info.pot : p.potStyle;
    let potH = p.potHeight > 0 ? p.potHeight : clamp(H * info.potRatio, 0.08, 0.7);
    let R = p.potDiameter > 0 ? p.potDiameter / 2 : 0;
    if (R <= 0) {
      const ratio = style === "bowl" ? 1.25 : 0.5;
      R = clamp(potH * ratio * (style === "basket" ? 1.15 : 1), 0.06, 0.6);
      if (p.species === "succulent-bowl") R = clamp(H * 0.8, 0.1, 0.4);
    }
    if (style === "none") potH = 0;
    const pot = potParts(style, R, potH, p.potMaterial || info.potMaterial);
    const lift = p.stand === "none" ? 0 : p.standHeight;
    const h = Math.max(0.05, H - pot.soilY);
    const parts: Part[] = [...standParts(p.stand, R, lift, p.standMaterial)];
    parts.push(group(pot.parts, { at: [0, lift, 0] }));
    parts.push(
      group(
        plantParts(p.species, {
          height: h,
          seed: p.seed,
          leafMaterial: p.leafMaterial,
          stemMaterial: p.stemMaterial,
          flowerMaterial: p.flowerMaterial,
          flowers: p.flowers,
          potR: pot.innerR,
          maxDrop: Math.max(0, lift + pot.soilY - 0.03),
          trail: p.trailLength,
        }),
        { at: [0, lift + pot.soilY, 0] },
      ),
    );
    return parts;
  },
});

type HangingSpecies = "pothos" | "ivy" | "string-of-pearls" | "fern" | "spider-plant";

export const hangingPlant = defineProp({
  id: "hanging-plant",
  name: "Hengeplante",
  category: "plants",
  description:
    "Hengende potte med ranker. Origo = takfestet (y=0); potten henger NED til negativ y. Plasser med item.elevation = takhøyde (f.eks. 2.5), eller lavere for en krok på vegg/bjelke.",
  params: {
    species: "pothos" as HangingSpecies,
    /** Snorlengde fra feste til pottekant (m). */
    drop: 0.7,
    potDiameter: 0.22,
    potHeight: 0.15,
    potStyle: "macrame" as "ceramic" | "basket" | "macrame",
    potMaterial: "" as MaterialRef,
    cordMaterial: { base: "linen-beige", color: "#d8cbb0" } as MaterialRef,
    trailLength: 0.8,
    leafMaterial: "" as MaterialRef,
    seed: 1,
  },
  docs: {
    species: "pothos | ivy (eføy) | string-of-pearls (perlekjede) | fern (sverdbregne) | spider-plant (grønnrenner)",
    drop: "Avstand fra takfeste ned til pottekanten (m)",
    potStyle: "ceramic (glatt potte med tre snorer) | basket (rotting) | macrame (knyttet hengekurv)",
    trailLength: "Hvor langt rankene henger under potten (m)",
    cordMaterial: "Materiale på snorer/makramé",
  },
  build: (p) => {
    const rng = seeded(`hang:${p.seed}`);
    const R = p.potDiameter / 2;
    const H = p.potHeight;
    const rimY = -p.drop;
    const parts: Part[] = [];
    const cord = p.cordMaterial;
    // Takkrok
    parts.push(cyl(0.025, 0.012, "white-matte", { at: [0, -0.012, 0], seg: 16 }));
    parts.push(cyl(0.012, 0.04, "brass", { at: [0, -0.05, 0], seg: 12 }));
    const hook: Vec3 = [0, -0.05, 0];
    const potMat = p.potMaterial || (p.potStyle === "basket" ? "rattan" : "ceramic");
    const pot = potParts(p.potStyle === "basket" ? "basket" : "bowl", R, H, potMat);
    parts.push(group(pot.parts, { at: [0, rimY - H, 0] }));
    const n = p.potStyle === "macrame" ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const d = dirOf((i / n) * 360 + 45, 90);
      const rim: Vec3 = [d[0] * (R + 0.006), rimY, d[2] * (R + 0.006)];
      if (p.potStyle === "macrame") {
        const mid: Vec3 = [d[0] * (R + 0.012), rimY - H * 0.5, d[2] * (R + 0.012)];
        parts.push(tube([hook, lerp3(hook, rim, 0.6), rim, mid, [d[0] * R * 0.4, rimY - H - 0.04, d[2] * R * 0.4]], 0.004, cord, { radial: 5, seg: 30 }));
        const d2 = dirOf((i / n) * 360 + 90, 90);
        parts.push(tube([mid, [d2[0] * (R + 0.012), rimY - H * 0.5 + 0.02, d2[2] * (R + 0.012)]], 0.003, cord, { radial: 4, seg: 6 }));
      } else {
        parts.push(rod(hook, rim, 0.0025, 0.0025, cord, 4));
      }
    }
    if (p.potStyle === "macrame") {
      parts.push(sphere(0.022, cord, { at: [0, rimY - H - 0.05, 0], seg: 10 }));
      rep(10, (k) => parts.push(rod([0, rimY - H - 0.06, 0], add([0, rimY - H - 0.22, 0], mul(dirOf(k * 36, 90), 0.02)), 0.003, 0.002, cord, 4)));
    }
    parts.push(cyl(0.02, 0.02, cord, { at: [0, -0.07, 0], seg: 8 }));
    // Planten
    const soil: Vec3 = [0, rimY - H + pot.soilY, 0];
    const ctx: Ctx = {
      h: 0.18,
      rng,
      leaf: p.leafMaterial || "leaf-variegated",
      stem: GREEN_STEM,
      flower: "flower",
      flowers: true,
      potR: pot.innerR,
      maxDrop: p.trailLength + H,
      trail: p.trailLength + H,
    };
    let plantP: Part[] = [];
    if (p.species === "pothos") plantP = trailingVines(ctx, { vines: 7, leafLen: 0.075, mound: 14 });
    else if (p.species === "ivy") plantP = trailingVines({ ...ctx, leaf: p.leafMaterial || "leaf-dark" }, { vines: 8, leafLen: 0.05, mound: 16, spacing: 0.05 });
    else if (p.species === "string-of-pearls") {
      const pearl: MaterialRef = p.leafMaterial || { base: "leaf-light", color: "#7fa65a" };
      rep(9, (v) => {
        const az = v * 40 + rng.range(-10, 10);
        const d = dirOf(az, 90);
        const drop = ctx.trail * rng.range(0.5, 1.05);
        const path: Vec3[] = [
          mul(d, pot.innerR * 0.4),
          [d[0] * pot.innerR * 1.05, 0.03, d[2] * pot.innerR * 1.05],
          [d[0] * (pot.innerR + 0.03), -drop * 0.4, d[2] * (pot.innerR + 0.03)],
          [d[0] * (pot.innerR + 0.05) + rng.range(-0.03, 0.03), -drop, d[2] * (pot.innerR + 0.05)],
        ];
        plantP.push(tube(path, 0.0015, GREEN_STEM, { radial: 4, seg: 24 }));
        const m = Math.round(drop / 0.04) + 3;
        rep(m, (k) => plantP.push(sphere(0.0075, pearl, { at: along(path, (k + 0.5) / m), seg: 6 })));
      });
    } else if (p.species === "fern") {
      rep(26, (i) => {
        const len = rng.range(0.35, 0.6);
        plantP.push(leafAt([0, 0, 0], i * 137.5, rng.range(25, 75), len, len * 0.28, p.leafMaterial || { base: "leaf-light", color: "#5d8f3a" }, { shape: "frond", bend: rng.range(1.4, 2.2), fold: 0.15 }));
      });
    } else {
      const lm = p.leafMaterial || { base: "leaf-variegated", color: "#9dba6a" };
      rep(30, (i) => {
        const len = rng.range(0.22, 0.4);
        plantP.push(leafAt([0, 0, 0], i * 137.5, rng.range(15, 65), len, 0.018, lm, { shape: "lance", bend: rng.range(1, 1.8), fold: 0.3 }));
      });
      rep(4, (i) => {
        const d = dirOf(i * 90 + 30, 90);
        const end: Vec3 = [d[0] * (R + 0.1), -ctx.trail * rng.range(0.4, 0.8), d[2] * (R + 0.1)];
        plantP.push(tube([[0, 0.02, 0], [d[0] * R, 0.06, d[2] * R], end], 0.0018, { base: "leaf", color: "#c9c3a0" }, { radial: 4, seg: 16 }));
        rep(6, (k) => plantP.push(leafAt(end, k * 60, rng.range(30, 70), 0.09, 0.012, lm, { shape: "lance", bend: 1.2 })));
      });
    }
    parts.push(group(plantP, { at: soil }));
    return parts;
  },
});

export const planterBox = defineProp({
  id: "planter-box",
  name: "Plantekasse",
  category: "plants",
  description: "Rektangulær plantekasse (ute eller inne) fylt med valgfri art eller en blanding av planter. Lengde langs x, bredde langs z.",
  params: {
    length: 1.2,
    width: 0.4,
    height: 0.45,
    material: "cladding-natural" as MaterialRef,
    /** Art, eller "mixed" for en blanding av lavendel, prydgress, buksbom og hortensia. */
    fill: "mixed" as Species | "mixed" | "none",
    /** Plantehøyde over jord (m). 0 = auto. */
    plantHeight: 0,
    /** Antall planter. 0 = auto ut fra lengden. */
    count: 0,
    legs: false,
    legHeight: 0.25,
    seed: 1,
  },
  docs: {
    length: "Lengde (m), langs x",
    width: "Bredde/dybde (m), langs z",
    height: "Høyde på kassen (m), ekskl. ben",
    material: "Kassemateriale: cladding-natural, cladding-black, concrete, teak, {color:'#7a4a2e'} (cortenstål) …",
    fill: "Plantene i kassen: en art (f.eks. herbs, lavender, ornamental-grass, boxwood-ball) eller mixed / none",
    plantHeight: "Høyde på plantene over jord (m). 0 = artens naturlige høyde (begrenset)",
    count: "Antall planter på rekke. 0 = auto",
    legs: "Hevet kasse på ben (høybed)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const y0 = p.legs ? p.legHeight : 0;
    const t = 0.03;
    const L = p.length;
    const W = p.width;
    parts.push(box([L, p.height, t], p.material, { at: [0, y0, W / 2 - t / 2], r: 0.004 }));
    parts.push(box([L, p.height, t], p.material, { at: [0, y0, -W / 2 + t / 2], r: 0.004 }));
    parts.push(box([t, p.height, W - 2 * t], p.material, { at: [L / 2 - t / 2, y0, 0], r: 0.004 }));
    parts.push(box([t, p.height, W - 2 * t], p.material, { at: [-L / 2 + t / 2, y0, 0], r: 0.004 }));
    parts.push(box([L - 2 * t, 0.02, W - 2 * t], p.material, { at: [0, y0 + 0.02, 0] }));
    const soilY = y0 + p.height - 0.05;
    parts.push(box([L - 2 * t, 0.01, W - 2 * t], "soil", { at: [0, soilY - 0.01, 0] }));
    if (p.legs) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([0.05, y0, 0.05], p.material, { at: [sx * (L / 2 - 0.04), 0, sz * (W / 2 - 0.04)] }));
    }
    if (p.fill === "none") return parts;
    const mix: Species[] = ["lavender", "ornamental-grass", "boxwood-ball", "hydrangea"];
    const first: Species = p.fill === "mixed" ? "lavender" : p.fill;
    const spreadH = p.plantHeight > 0 ? p.plantHeight : Math.min(1.2, SPECIES[first].height * (1 - SPECIES[first].potRatio));
    const spacing = p.fill === "mixed" ? 0.38 : clamp(spreadH * SPECIES[first].spread * 0.6, 0.3, 1.5);
    const n = p.count > 0 ? p.count : clamp(Math.round((L - 2 * t) / spacing), 1, 8);
    for (let i = 0; i < n; i++) {
      const sp: Species = p.fill === "mixed" ? mix[i % mix.length] : p.fill;
      const info = SPECIES[sp];
      const cap = p.fill === "mixed" ? 0.6 : 1.2;
      const ph = p.plantHeight > 0 ? p.plantHeight : Math.min(cap, info.height * (1 - info.potRatio)) * (sp === "boxwood-ball" ? 0.7 : 1);
      const x = -L / 2 + t + ((L - 2 * t) * (i + 0.5)) / n;
      parts.push(group(plantParts(sp, { height: ph, seed: `${p.seed}-${i}`, potR: Math.min(W / 2 - t, (L - 2 * t) / n / 2), maxDrop: soilY - 0.03 }), { at: [x, soilY, 0], rot: [0, i * 47, 0] }));
    }
    return parts;
  },
});

type FlowerKind = "tulips" | "peonies" | "wildflowers" | "eucalyptus" | "pampas" | "branches";

export const flowerVase = defineProp({
  id: "flower-vase",
  name: "Blomstervase",
  category: "plants",
  description: "Vase med blomster eller greiner – til bord, kjøkkenøy eller gulv (pampas/greiner i stor vase).",
  params: {
    flowers: "tulips" as FlowerKind,
    /** Totalhøyde inkl. blomster (m). */
    height: 0.5,
    count: 9,
    vaseStyle: "bulb" as "bulb" | "bottle" | "cylinder" | "jug",
    vaseHeight: 0.22,
    vaseMaterial: "glass" as MaterialRef,
    flowerMaterial: "" as MaterialRef,
    seed: 1,
  },
  docs: {
    flowers: "tulips | peonies | wildflowers (markblomster) | eucalyptus | pampas (tørket pampasgress) | branches (kirsebærgreiner)",
    height: "Totalhøyde inkl. blomster (m). For gulvvase med pampas: ca. 1.2",
    count: "Antall stilker",
    vaseStyle: "bulb (rund) | bottle (smal hals) | cylinder | jug (krukke med bred munning)",
    vaseHeight: "Vasehøyde (m)",
    vaseMaterial: "glass, ceramic, ceramic-sand, ceramic-black, ceramic-terracotta …",
    flowerMaterial: "Blomsterfarge. Tom = typisk for valgt blomst",
  },
  build: (p) => {
    const rng = seeded(`vase:${p.seed}`);
    const H = p.vaseHeight;
    const R = H * 0.38;
    const parts: Part[] = [];
    let prof: Vec2[];
    let mouth = R * 0.5;
    if (p.vaseStyle === "bottle") {
      mouth = R * 0.28;
      prof = [[0, 0], [R * 0.8, 0], [R, H * 0.2], [R * 0.95, H * 0.55], [mouth, H * 0.78], [mouth, H], [mouth * 0.8, H], [mouth * 0.8, H * 0.8]];
    } else if (p.vaseStyle === "cylinder") {
      mouth = R * 0.7;
      prof = [[0, 0], [mouth, 0], [mouth, H], [mouth * 0.92, H], [mouth * 0.92, 0.01]];
    } else if (p.vaseStyle === "jug") {
      mouth = R * 0.8;
      prof = [[0, 0], [R * 0.7, 0], [R, H * 0.4], [R * 0.85, H * 0.85], [mouth, H], [mouth * 0.92, H], [mouth * 0.8, H * 0.85]];
    } else {
      prof = [[0, 0], [R * 0.6, 0], [R * 1.05, H * 0.35], [R * 0.85, H * 0.78], [mouth, H * 0.9], [mouth * 1.1, H], [mouth * 0.95, H], [mouth * 0.85, H * 0.9]];
    }
    parts.push(lathe(prof, p.vaseMaterial, { seg: 32 }));
    const top = Math.max(0.1, p.height - H);
    const stemMat: MaterialRef = p.flowers === "branches" ? "bark" : GREEN_STEM;
    const defaults: Record<FlowerKind, MaterialRef> = {
      tulips: { base: "flower", color: "#e8607a" },
      peonies: { base: "flower", color: "#f2c4cc" },
      wildflowers: { base: "flower", color: "#f4f1e6" },
      eucalyptus: { base: "leaf-olive", color: "#8fa89b" },
      pampas: { base: "flower", color: "#e3d6bc" },
      branches: { base: "flower", color: "#f3c6d2" },
    };
    const fm = p.flowerMaterial || defaults[p.flowers];
    const n = Math.max(1, Math.round(p.count));
    for (let i = 0; i < n; i++) {
      const az = i * 137.5 + rng.range(-15, 15);
      const maxLean = p.flowers === "pampas" ? 28 : 38;
      const lean = i === 0 ? rng.range(0, 6) : rng.range(8, maxLean);
      const d = dirOf(az, lean);
      const start: Vec3 = [0, H * 0.25, 0];
      const m: Vec3 = add([0, H, 0], mul(dirOf(az, 90), mouth * 0.4));
      const L = top * rng.range(0.75, 1) / Math.max(0.6, Math.cos(lean * DEG));
      const head = add(m, mul(d, L));
      const mid = lerp3(m, head, 0.5);
      parts.push(tube([start, m, add(mid, [0, L * 0.03, 0]), head], p.flowers === "pampas" ? 0.003 : 0.0025, stemMat, { radial: 4, seg: 16 }));
      if (p.flowers === "tulips") {
        parts.push(sphere(0.022, fm, { at: add(head, [0, 0.022, 0]), scale: [1, 1.45, 1], seg: 10 }));
        parts.push(leafAt(lerp3(m, head, 0.15), az + 30, lean + 20, L * 0.5, 0.03, { base: "leaf", color: "#5d8a4a" }, { shape: "lance", bend: 0.6, fold: 0.4 }));
      } else if (p.flowers === "peonies") {
        parts.push(sphere(0.035, fm, { at: add(head, [0, 0.02, 0]), scale: [1, 0.8, 1], seg: 12 }));
        rep(5, (k) => parts.push(leafAt(add(head, [0, 0.01, 0]), k * 72 + az, 70, 0.045, 0.05, fm, { shape: "round", bend: -0.5, fold: 0.3 })));
      } else if (p.flowers === "wildflowers") {
        const color: MaterialRef = i % 3 === 0 ? { base: "flower", color: "#8a7cc8" } : fm;
        rep(6, (k) => parts.push(leafAt(head, k * 60, 75, 0.022, 0.012, color, { shape: "oval", bend: -0.2 })));
        parts.push(sphere(0.007, { base: "flower", color: "#e8b53a" }, { at: head, seg: 6 }));
      } else if (p.flowers === "eucalyptus") {
        rep(7, (k) => {
          const q = lerp3(m, head, 0.3 + k * 0.1);
          for (const side of [-1, 1]) parts.push(leafAt(q, az + side * 80 + k * 30, 70, 0.04, 0.038, fm, { shape: "round", bend: 0.1 }));
        });
      } else if (p.flowers === "pampas") {
        const { az: a2, tilt } = angles(d);
        parts.push(group([sphere(0.03, fm, { scale: [1.1, 5.5, 1.1], seg: 8, rot: [tilt, 0, 0] })], { at: sub(head, mul(d, 0.08)), rot: [0, a2, 0] }));
      } else {
        rep(3, (k) => {
          const q = lerp3(m, head, 0.5 + k * 0.2);
          const tip = add(q, mul(deviate(d, 40, rng), L * 0.25));
          parts.push(rod(q, tip, 0.0025, 0.0015, stemMat, 4));
          rep(4, (j) => parts.push(sphere(0.012, fm, { at: lerp3(q, tip, 0.3 + j * 0.22), seg: 6 })));
        });
        rep(5, (j) => parts.push(sphere(0.013, fm, { at: lerp3(m, head, 0.55 + j * 0.1), seg: 6 })));
      }
    }
    return parts;
  },
});

export default [plant, hangingPlant, planterBox, flowerVase];
