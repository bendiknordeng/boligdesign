/**
 * Felles byggeklosser for møbel-props (fronter, håndtak, korpus, kraner, plater).
 * Ingen default-eksport → registreres ikke som prop av index.ts.
 */
import * as THREE from "three";
import { box, cyl, extrude, group, lathe, tube, type Part } from "../engine";
import type { MaterialRef, Vec2, Vec3 } from "../../model/types";
import { legs } from "./seating";

const RAD2DEG = 180 / Math.PI;

export type HandleStyle = "bar" | "knob" | "edge" | "none" | "handleless";
export type LegStyle = "wood-taper" | "metal-pin" | "block" | "none" | "sled";
export type CabinetBase = "legs" | "plinth" | "wall";

/** Frontplatetykkelse og fuge. */
export const FRONT_T = 0.019;
export const FRONT_GAP = 0.003;

/**
 * Satinert stål for store flater (hvitevarer, vifter). Fullt metallisk `steel` blir nesten svart
 * uten miljørefleksjoner, så store flater bruker delvis metall.
 */
export const SATIN_STEEL: MaterialRef = { color: "#c9cccf", roughness: 0.32, metalness: 0.55 };

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Bruk `value` hvis satt, ellers `fallback` (for "" = auto-parametre). */
export const or = (value: MaterialRef | undefined, fallback: MaterialRef): MaterialRef => {
  if (value === undefined || value === "") return fallback;
  return value;
};

/** Sylinder (eller kjegle) mellom to punkter. */
export function rod(a: Vec3, b: Vec3, r: number, material: MaterialRef, o: { rTop?: number; seg?: number } = {}): Part {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = Math.max(1e-4, d.length());
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const e = new THREE.Euler().setFromQuaternion(q, "XYZ");
  const opts: { at: Vec3; rot: Vec3; seg: number; rTop?: number } = {
    at: a,
    rot: [e.x * RAD2DEG, e.y * RAD2DEG, e.z * RAD2DEG],
    seg: o.seg ?? 12,
  };
  if (o.rTop !== undefined) opts.rTop = o.rTop;
  return cyl(r, len, material, opts);
}

/**
 * Horisontal plate fra en 2D-form gitt i (x, z) (z mot fronten).
 * `y` = underkant. Hull støttes (f.eks. utsparing for vask).
 */
export function slab(
  shape: Vec2[],
  thickness: number,
  y: number,
  material: MaterialRef,
  o: { holes?: Vec2[][]; bevel?: number; at?: Vec2 } = {},
): Part {
  const flip = (pts: Vec2[]) => pts.map(([x, z]) => [x, -z] as Vec2);
  const at = o.at ?? [0, 0];
  const opts: { at: Vec3; rot: Vec3; bevel?: number; holes?: Vec2[][] } = { at: [at[0], y + thickness / 2, at[1]], rot: [-90, 0, 0] };
  if (o.bevel) opts.bevel = o.bevel;
  if (o.holes) opts.holes = o.holes.map(flip);
  return extrude(flip(shape), thickness, material, opts);
}

/** Profil i (z, y) ekstrudert langs x (bredde `width`), sentrert i x = `x`. */
export function profileX(shape: Vec2[], width: number, material: MaterialRef, o: { x?: number; bevel?: number } = {}): Part {
  const opts: { at: Vec3; rot: Vec3; bevel?: number } = { at: [o.x ?? 0, 0, 0], rot: [0, -90, 0] };
  if (o.bevel) opts.bevel = o.bevel;
  return extrude(shape, width, material, opts);
}

/** Polylinje gjort om til en lukket form med tykkelse t (for skall, buede plater). */
export function thickPath(points: Vec2[], t: number): Vec2[] {
  const n = points.length;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const [px, py] = points[i];
    left.push([px - dy * (t / 2), py + dx * (t / 2)]);
    right.push([px + dy * (t / 2), py - dx * (t / 2)]);
  }
  return [...left, ...right.reverse()];
}

/** Ringsegment (bue med bredde) i 2D. Vinkler i grader. */
export function arcBand(rOuter: number, rInner: number, a0: number, a1: number, seg = 32, sx = 1, sy = 1): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = ((a0 + ((a1 - a0) * i) / seg) * Math.PI) / 180;
    pts.push([Math.cos(a) * rOuter * sx, Math.sin(a) * rOuter * sy]);
  }
  for (let i = seg; i >= 0; i--) {
    const a = ((a0 + ((a1 - a0) * i) / seg) * Math.PI) / 180;
    pts.push([Math.cos(a) * rInner * sx, Math.sin(a) * rInner * sy]);
  }
  return pts;
}

/** Rund skive med avrundet kant (bordplate, krakksete). `y` = underkant. */
export function disc(radius: number, thickness: number, y: number, material: MaterialRef, edge = 0.006, seg = 48): Part {
  const e = Math.min(edge, thickness / 2.5, radius / 4);
  return lathe(
    [
      [0, 0],
      [radius - e, 0],
      [radius, e],
      [radius, thickness - e],
      [radius - e, thickness],
      [0, thickness],
    ],
    material,
    { at: [0, y, 0], seg },
  );
}

/** Ring (tykk skive med hull) med akse langs +z — dørringer, ventiler. `at` = senter av bakkant. */
export function ringZ(rOuter: number, rInner: number, depth: number, material: MaterialRef, at: Vec3, seg = 40): Part {
  return lathe(
    [
      [rInner, 0],
      [rOuter, 0],
      [rOuter, depth],
      [rInner, depth],
      [rInner, 0],
    ],
    material,
    { at, rot: [90, 0, 0], seg },
  );
}

// ─── Håndtak ──────────────────────────────────────────────────────────────────

/** Håndtak på en front. (x, y) = senter, z = frontens forside. */
export function handle(style: HandleStyle, x: number, y: number, z: number, orient: "h" | "v", len: number, material: MaterialRef): Part[] {
  if (style === "none" || style === "handleless") return [];
  if (style === "knob") {
    return [
      cyl(0.006, 0.022, material, { at: [x, y, z], rot: [90, 0, 0], seg: 10 }),
      cyl(0.015, 0.012, material, { at: [x, y, z + 0.02], rot: [90, 0, 0], seg: 16, rTop: 0.013 }),
    ];
  }
  if (style === "edge") {
    // Profil-list (f.eks. messing) langs kanten
    if (orient === "h") return [box([len, 0.012, 0.022], material, { at: [x, y - 0.006, z], r: 0.003 })];
    return [box([0.012, len, 0.022], material, { at: [x, y - len / 2, z], r: 0.003 })];
  }
  // bar
  const so = 0.03;
  if (orient === "h") {
    return [
      rod([x - len / 2, y, z + so], [x + len / 2, y, z + so], 0.0055, material, { seg: 10 }),
      rod([x - len / 2 + 0.012, y, z], [x - len / 2 + 0.012, y, z + so], 0.004, material, { seg: 8 }),
      rod([x + len / 2 - 0.012, y, z], [x + len / 2 - 0.012, y, z + so], 0.004, material, { seg: 8 }),
    ];
  }
  return [
    cyl(0.0055, len, material, { at: [x, y - len / 2, z + so], seg: 10 }),
    rod([x, y - len / 2 + 0.012, z], [x, y - len / 2 + 0.012, z + so], 0.004, material, { seg: 8 }),
    rod([x, y + len / 2 - 0.012, z], [x, y + len / 2 - 0.012, z + so], 0.004, material, { seg: 8 }),
  ];
}

// ─── Fronter ──────────────────────────────────────────────────────────────────

export type FrontKind = "door" | "drawer" | "flap" | "glass" | "mirror" | "panel" | "open";

export interface Front {
  /** Senter x. */
  x: number;
  /** Underkant y. */
  y: number;
  w: number;
  h: number;
  kind: FrontKind;
  /** Hengselside for dører (håndtak på motsatt side). */
  hinge?: "left" | "right";
  /** Overstyr håndtakshøyde (absolutt y). */
  handleY?: number;
}

export interface FrontOpts {
  material: MaterialRef;
  handle: HandleStyle;
  handleMaterial: MaterialRef;
  glassMaterial?: MaterialRef;
  gap?: number;
  thickness?: number;
}

/** Tegner fronter (dører, skuffer, klaffer) med håndtak. `z` = korpusets forkant. */
export function fronts(list: Front[], z: number, o: FrontOpts): Part[] {
  const parts: Part[] = [];
  const gap = o.gap ?? FRONT_GAP;
  const t = o.thickness ?? FRONT_T;
  const zf = z + t;
  for (const f of list) {
    if (f.kind === "open") continue;
    const w = f.w - gap;
    let h = f.h - gap;
    const y = f.y + gap / 2;
    if (o.handle === "handleless" && f.kind !== "panel") {
      // Grepslist: fronten senkes og en mørk, tilbaketrukket kanal vises over
      const ch = Math.min(0.028, h * 0.2);
      h -= ch;
      parts.push(box([w, ch, 0.012], "anthracite-alu", { at: [f.x, y + h, z - 0.012] }));
    }
    if (f.kind === "glass") {
      const fr = Math.min(0.06, w * 0.15);
      parts.push(
        box([w, fr, t], o.material, { at: [f.x, y, z + t / 2], r: 0.002 }),
        box([w, fr, t], o.material, { at: [f.x, y + h - fr, z + t / 2], r: 0.002 }),
        box([fr, h - 2 * fr, t], o.material, { at: [f.x - w / 2 + fr / 2, y + fr, z + t / 2], r: 0.002 }),
        box([fr, h - 2 * fr, t], o.material, { at: [f.x + w / 2 - fr / 2, y + fr, z + t / 2], r: 0.002 }),
        box([w - 2 * fr + 0.01, h - 2 * fr + 0.01, 0.005], o.glassMaterial ?? "glass", { at: [f.x, y + fr - 0.005, z + t / 2], noShadow: true }),
      );
    } else {
      parts.push(box([w, h, t], o.material, { at: [f.x, y, z + t / 2], r: 0.0025 }));
    }
    if (f.kind === "mirror") {
      parts.push(box([w - 0.06, h - 0.06, 0.004], "mirror", { at: [f.x, y + 0.03, zf], noShadow: true }));
    }
    if (f.kind === "panel") continue;

    const isDrawer = f.kind === "drawer" || f.kind === "flap";
    if (isDrawer) {
      const len = clamp(w * 0.4, 0.1, 0.34);
      let hy = y + h - 0.045;
      if (h < 0.24) hy = y + h / 2;
      if (o.handle === "edge") hy = y + h;
      if (f.handleY !== undefined) hy = f.handleY;
      parts.push(...handle(o.handle, f.x, hy, zf, "h", len, o.handleMaterial));
    } else {
      const tall = h > 1.2;
      const len = tall ? 0.32 : clamp(h * 0.35, 0.1, 0.18);
      const hinge = f.hinge ?? "left";
      const inset = o.handle === "edge" ? 0.006 : 0.04;
      const hx = hinge === "left" ? f.x + w / 2 - inset : f.x - w / 2 + inset;
      let hy: number;
      if (f.handleY !== undefined) hy = f.handleY;
      else if (y > 1.2) hy = y + 0.05 + len / 2;
      else if (y + h < 1.15) hy = y + h - 0.05 - len / 2;
      else hy = clamp(1.05, y + len / 2 + 0.05, y + h - len / 2 - 0.05);
      // Profil-list på dører under 1.15 m legges helt opp i overkant
      if (o.handle === "edge" && f.handleY === undefined && y + h < 1.15) hy = y + h - len / 2;
      parts.push(...handle(o.handle, hx, hy, zf, "v", len, o.handleMaterial));
    }
  }
  return parts;
}

/** Del en bredde i n like deler og returner senter-x for hver. */
export const splitX = (x0: number, w: number, n: number) => Array.from({ length: n }, (_, i) => x0 + (w / n) * (i + 0.5));

/** Fordel høyde etter vekter (tom liste = like store). Returnerer [y, h][]. */
export function splitRows(y0: number, h: number, n: number, weights: number[] = []): [number, number][] {
  const ws = Array.from({ length: n }, (_, i) => (weights[i] && weights[i] > 0 ? weights[i] : 1));
  const sum = ws.reduce((a, b) => a + b, 0);
  const out: [number, number][] = [];
  let y = y0;
  for (const w of ws) {
    const rh = (h * w) / sum;
    out.push([y, rh]);
    y += rh;
  }
  return out;
}

// ─── Korpus ───────────────────────────────────────────────────────────────────

export interface CabinetCell {
  kind: FrontKind;
  /** Antall skuffer/klaffer stablet i cellen (default 1). */
  stack?: number;
  hinge?: "left" | "right";
}

export interface CabinetBoxOpts {
  w: number;
  h: number;
  d: number;
  /** Underkant av korpus. */
  y0: number;
  cols: number;
  rows: number;
  rowWeights?: number[];
  cell: (col: number, row: number) => CabinetCell;
  material: MaterialRef;
  frontMaterial: MaterialRef;
  topMaterial?: MaterialRef;
  interiorMaterial?: MaterialRef;
  handle: HandleStyle;
  handleMaterial: MaterialRef;
  /** Hyller inne i åpne/glass-celler. */
  shelves?: number;
  /** Ekstra topplate som stikker litt ut (skjenk). */
  topOverhang?: number;
}

/**
 * Korpus med kolonner × rader av fronter (full overlapp). Rad 0 = nederst.
 * Korpus spenner z ∈ [-d/2, d/2 - FRONT_T]; frontene ender i z = d/2.
 */
export function cabinetBox(o: CabinetBoxOpts): Part[] {
  const t = 0.018;
  const parts: Part[] = [];
  const zb = -o.d / 2;
  const bd = o.d - FRONT_T; // korpusdybde uten front
  const zc = zb + bd / 2;
  const top = o.topMaterial ?? o.material;
  const x0 = -o.w / 2;
  const colW = o.w / o.cols;
  const rows = splitRows(o.y0, o.h, o.rows, o.rowWeights);
  const cells = rows.map((_, r) => Array.from({ length: o.cols }, (_, c) => o.cell(c, r)));
  const anyOpen = cells.some((row) => row.some((c) => c.kind === "open" || c.kind === "glass"));

  // Skall
  parts.push(box([t, o.h, bd], o.material, { at: [x0 + t / 2, o.y0, zc] }));
  parts.push(box([t, o.h, bd], o.material, { at: [-x0 - t / 2, o.y0, zc] }));
  parts.push(box([o.w - 2 * t, t, bd], o.material, { at: [0, o.y0, zc] }));
  const ov = o.topOverhang ?? 0;
  if (ov > 0) parts.push(box([o.w + 2 * ov, 0.022, bd + ov], top, { at: [0, o.y0 + o.h - 0.004, zc + ov / 2], r: 0.003 }));
  else parts.push(box([o.w - 2 * t, t, bd], top, { at: [0, o.y0 + o.h - t, zc] }));
  parts.push(box([o.w - 2 * t, o.h - 2 * t, 0.008], or(o.interiorMaterial, o.material), { at: [0, o.y0 + t, zb + 0.004] }));

  if (anyOpen) {
    // Skillevegger og hyller (synlige gjennom åpne/glass-celler)
    for (let c = 1; c < o.cols; c++) parts.push(box([t, o.h - 2 * t, bd - 0.01], o.material, { at: [x0 + c * colW, o.y0 + t, zc] }));
    for (let r = 1; r < rows.length; r++)
      for (let c = 0; c < o.cols; c++)
        parts.push(box([colW - t, t, bd - 0.01], o.material, { at: [x0 + (c + 0.5) * colW, rows[r][0] - t / 2, zc] }));
    const ns = o.shelves ?? 0;
    rows.forEach(([ry, rh], r) =>
      cells[r].forEach((cell, c) => {
        if (cell.kind !== "open" && cell.kind !== "glass") return;
        for (let s = 1; s <= ns; s++)
          parts.push(box([colW - t, t, bd - 0.03], o.material, { at: [x0 + (c + 0.5) * colW, ry + (rh * s) / (ns + 1) - t / 2, zc - 0.01] }));
      }),
    );
  }

  // Fronter
  const list: Front[] = [];
  rows.forEach(([ry, rh], r) =>
    cells[r].forEach((cell, c) => {
      const cx = x0 + (c + 0.5) * colW;
      const n = Math.max(1, Math.round(cell.stack ?? 1));
      if (cell.kind === "door" || cell.kind === "mirror" || cell.kind === "glass") {
        // Brede dører deles i to (dobbeltdør som åpner fra midten)
        if (colW > 0.7) {
          list.push({ x: cx - colW / 4, y: ry, w: colW / 2, h: rh, kind: cell.kind, hinge: "left" });
          list.push({ x: cx + colW / 4, y: ry, w: colW / 2, h: rh, kind: cell.kind === "mirror" ? "door" : cell.kind, hinge: "right" });
          return;
        }
        let hinge = cell.hinge;
        if (!hinge) hinge = c < o.cols / 2 || o.cols === 1 ? "left" : "right";
        list.push({ x: cx, y: ry, w: colW, h: rh, kind: cell.kind, hinge });
        return;
      }
      for (let i = 0; i < n; i++) list.push({ x: cx, y: ry + (rh * i) / n, w: colW, h: rh / n, kind: cell.kind });
    }),
  );
  parts.push(...fronts(list, zb + bd, { material: o.frontMaterial, handle: o.handle, handleMaterial: o.handleMaterial }));
  return parts;
}

/** Sokkel/ben under et korpus. Returnerer deler + høyde der korpus starter. */
export function cabinetBase(
  base: CabinetBase,
  legStyle: LegStyle,
  w: number,
  d: number,
  baseHeight: number,
  material: MaterialRef,
  legMaterial: MaterialRef,
): { parts: Part[]; y0: number } {
  if (base === "wall") return { parts: [], y0: 0 };
  if (base === "plinth") {
    return {
      parts: [box([w - 0.04, baseHeight, d - 0.07], material, { at: [0, 0, -0.035] })],
      y0: baseHeight,
    };
  }
  return { parts: legs(legStyle, w, d - FRONT_T, baseHeight, legMaterial, 0.05).map((p) => group([p], { at: [0, 0, -FRONT_T / 2] })), y0: baseHeight };
}

// ─── Kraner / armatur ─────────────────────────────────────────────────────────

/** Kjøkken/bad-kran. `at` = feste på benken, tuten peker mot +z. */
export function faucet(at: Vec3, material: MaterialRef, o: { height?: number; reach?: number; style?: "gooseneck" | "straight" | "wall" } = {}): Part {
  const h = o.height ?? 0.32;
  const reach = o.reach ?? 0.2;
  const style = o.style ?? "gooseneck";
  const parts: Part[] = [];
  if (style === "wall") {
    // Veggmontert: kran stikker ut fra veggen (at = veggpunkt)
    parts.push(cyl(0.028, 0.012, material, { at: [0, 0, 0], rot: [90, 0, 0], seg: 20 }));
    parts.push(rod([0, 0, 0.01], [0, 0, reach], 0.011, material));
    parts.push(cyl(0.012, 0.02, material, { at: [0, -0.02, reach - 0.01], seg: 12 }));
    parts.push(cyl(0.028, 0.012, material, { at: [0.12, 0, 0], rot: [90, 0, 0], seg: 20 }));
    parts.push(rod([0.12, 0, 0.01], [0.12, 0, 0.06], 0.006, material));
    return group(parts, { at });
  }
  parts.push(cyl(0.027, 0.015, material, { seg: 20 }));
  if (style === "straight") {
    parts.push(cyl(0.017, h * 0.55, material, { seg: 16 }));
    parts.push(rod([0, h * 0.5, 0], [0, h * 0.5, reach], 0.012, material));
    parts.push(rod([0.017, h * 0.4, 0], [0.06, h * 0.45, 0], 0.006, material));
    return group(parts, { at });
  }
  parts.push(cyl(0.017, h * 0.55, material, { seg: 16 }));
  parts.push(
    tube(
      [
        [0, h * 0.5, 0],
        [0, h * 0.85, 0.005],
        [0, h, reach * 0.35],
        [0, h * 0.93, reach * 0.8],
        [0, h * 0.72, reach],
      ],
      0.012,
      material,
      { radial: 12, seg: 32 },
    ),
  );
  parts.push(rod([0.017, h * 0.35, 0], [0.07, h * 0.42, 0], 0.006, material));
  return group(parts, { at });
}
