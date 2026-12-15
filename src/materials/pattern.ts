/**
 * Parametriske flis-/plankemønstre. Én flis/planke = én celle med egen tone; fuger tegnes i meter.
 */
import type { MaterialSpec, PatternSpec } from "../model/types";

export interface PatternGeometry {
  /** Periode i meter (canvas dekker px × py). */
  px: number;
  py: number;
  /** Standard rotasjon (grader). */
  rotation: number;
}

const sizeOf = (p: PatternSpec): [number, number] => (typeof p.size === "number" ? [p.size, p.size] : p.size);

/** Gjenta til perioden er minst ~min meter. */
const reps = (unit: number, min = 0.9) => Math.max(1, Math.ceil(min / unit));

export function patternGeometry(p: PatternSpec): PatternGeometry {
  const [L, W] = sizeOf(p);
  const layout = p.layout ?? "grid";
  const shape = p.shape ?? "rect";
  if (shape === "hex") {
    const s = L / Math.sqrt(3);
    const w = Math.sqrt(3) * s;
    const h = 3 * s;
    return { px: w * reps(w, 0.6), py: h * reps(h, 0.6), rotation: 0 };
  }
  if (shape === "penny") {
    const w = L;
    const h = Math.sqrt(3) * L;
    return { px: w * reps(w, 0.4), py: h * reps(h, 0.4), rotation: 0 };
  }
  if (layout === "herringbone") {
    const n = Math.max(2, Math.round(L / W));
    return { px: 2 * n * W, py: 2 * n * W, rotation: 45 };
  }
  if (layout === "chevron") {
    const C = L * Math.SQRT1_2;
    const rows = Math.max(1, Math.round((2 * C) / W));
    return { px: 2 * C, py: rows * W, rotation: 0 };
  }
  if (layout === "basketweave") {
    const n = Math.max(2, Math.round(L / W));
    return { px: 2 * n * W, py: 2 * n * W, rotation: 0 };
  }
  if (layout === "running") return { px: L * reps(L), py: 2 * W * reps(2 * W, 0.6), rotation: 0 };
  if (layout === "third") return { px: L * reps(L), py: 3 * W * reps(3 * W, 0.6), rotation: 0 };
  return { px: L * reps(L, 0.6), py: W * reps(W, 0.6), rotation: layout === "diagonal" ? 45 : 0 };
}

export interface Cell {
  /** Stabil id for flisa (for tone). */
  id: number;
  /** Posisjon langs og på tvers av flisa, 0–1. */
  along: number;
  across: number;
  /** Avstand til nærmeste kant (meter). */
  edge: number;
  /** Indeks i rutenett (for sjakkmønster). */
  i: number;
  j: number;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Finn flisa et punkt (meter, innenfor perioden) ligger i. */
export function locate(p: PatternSpec, x: number, y: number, g: PatternGeometry): Cell {
  const [L, W] = sizeOf(p);
  const layout = p.layout ?? "grid";
  const shape = p.shape ?? "rect";

  if (shape === "penny") {
    const r = L / 2;
    const rowH = (Math.sqrt(3) / 2) * L;
    const row = Math.floor(y / rowH);
    let best = { d: 1e9, i: 0, j: 0, cx: 0, cy: 0 };
    for (let dr = -1; dr <= 1; dr++) {
      const rr = row + dr;
      const off = mod(rr, 2) * (L / 2);
      const col = Math.round((x - off) / L);
      for (let dc = -1; dc <= 1; dc++) {
        const cx = (col + dc) * L + off;
        const cy = rr * rowH + rowH / 2;
        const d = Math.hypot(x - cx, y - cy);
        if (d < best.d) best = { d, i: col + dc, j: rr, cx, cy };
      }
    }
    const ni = mod(best.i, Math.round(g.px / L) || 1);
    const nj = mod(best.j, Math.round(g.py / rowH) || 1);
    return { id: ni * 7919 + nj, along: (x - best.cx) / L + 0.5, across: (y - best.cy) / L + 0.5, edge: r - best.d, i: ni, j: nj };
  }

  if (shape === "hex") {
    const s = L / Math.sqrt(3);
    const q = ((Math.sqrt(3) / 3) * x - (1 / 3) * y) / s;
    const rr = ((2 / 3) * y) / s;
    let cx = q;
    let cz = rr;
    let cy = -cx - cz;
    let rx = Math.round(cx);
    let ry = Math.round(cy);
    let rz = Math.round(cz);
    const dx = Math.abs(rx - cx);
    const dy = Math.abs(ry - cy);
    const dz = Math.abs(rz - cz);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    const hx = s * Math.sqrt(3) * (rx + rz / 2);
    const hy = s * 1.5 * rz;
    const px = Math.abs(x - hx);
    const py = Math.abs(y - hy);
    // avstand til kant for pointy-top hex med apotem a = L/2
    const a = L / 2;
    const dist = Math.max(px, px * 0.5 + py * 0.866);
    const ci = mod(rx * 2 + rz, 97);
    return { id: ci * 131 + mod(rz, 89), along: (x - hx) / L + 0.5, across: (y - hy) / L + 0.5, edge: a - dist, i: rx, j: rz };
  }

  if (layout === "herringbone") {
    const n = Math.max(2, Math.round(L / W));
    const u = x / W;
    const v = y / W;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const d = mod(i - j, 2 * n);
    if (d < n) {
      const start = i - d;
      const along = (u - start) / n;
      const across = v - j;
      return { id: mod(start * 131 + j * 7, 9973), along, across, edge: Math.min(across, 1 - across, along * n, n - along * n) * W, i: start, j };
    }
    const start = j - (2 * n - 1 - d);
    const along = (v - start) / n;
    const across = u - i;
    return { id: mod(i * 131 + start * 7 + 1, 9973), along, across, edge: Math.min(across, 1 - across, along * n, n - along * n) * W, i, j: start };
  }

  if (layout === "chevron") {
    const C = g.px / 2;
    const col = Math.floor(x / C);
    const lx = x - col * C;
    const slant = mod(col, 2) === 0 ? lx : C - lx;
    const yy = y + slant;
    const row = Math.floor(yy / W);
    const across = yy / W - row;
    const edgeX = Math.min(lx, C - lx) * Math.SQRT1_2;
    return { id: mod(col * 977 + mod(row, Math.round(g.py / W)), 9973), along: lx / C, across, edge: Math.min(across * W, (1 - across) * W, edgeX), i: col, j: row };
  }

  if (layout === "basketweave") {
    const n = Math.max(2, Math.round(L / W));
    const block = n * W;
    const bi = Math.floor(x / block);
    const bj = Math.floor(y / block);
    const lx = x - bi * block;
    const ly = y - bj * block;
    const horizontal = mod(bi + bj, 2) === 0;
    const k = Math.floor((horizontal ? ly : lx) / W);
    const across = ((horizontal ? ly : lx) - k * W) / W;
    const along = (horizontal ? lx : ly) / block;
    return { id: bi * 311 + bj * 17 + k, along, across, edge: Math.min(across, 1 - across) * W, i: bi, j: bj };
  }

  // grid / running / third / diagonal
  const row = Math.floor(y / W);
  let off = 0;
  if (layout === "running") off = mod(row, 2) * 0.5 * L;
  if (layout === "third") off = mod(row, 3) * (L / 3);
  const xx = x + off;
  const col = Math.floor(xx / L);
  const along = xx / L - col;
  const across = y / W - row;
  const ci = mod(col, Math.max(1, Math.round(g.px / L)) + (off ? 1 : 0));
  return { id: ci * 7919 + mod(row, 997), along, across, edge: Math.min(along * L, (1 - along) * L, across * W, (1 - across) * W), i: col, j: row };
}

export const patternDefaults = (s: MaterialSpec) => {
  const p = s.pattern!;
  const wood = p.look === "wood";
  return { grout: p.grout ?? (wood ? 0.0012 : 0.003), groutColor: p.groutColor ?? s.color2 ?? (wood ? "#5a4330" : "#cfcac1") };
};
