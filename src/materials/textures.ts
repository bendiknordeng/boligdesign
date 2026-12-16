import * as THREE from "three";
import type { MaterialSpec, TextureKind } from "../model/types";
import { locate, patternDefaults, patternGeometry } from "./pattern";

/**
 * Prosedyriske teksturer tegnet på canvas. Hver tekstur dekker `textureScale` meter
 * (geometri-UV-er er i meter / textureScale), og er sømløs.
 */

type RGB = [number, number, number];

const toRGB = (c: string | undefined, fallback: string): RGB => {
  const col = new THREE.Color(c ?? fallback);
  col.convertLinearToSRGB();
  return [col.r * 255, col.g * 255, col.b * 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, f: number): RGB => [a[0] * f, a[1] * f, a[2] * f];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Hash for gitter-koordinater → [0,1). */
function hash2(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Periodisk value-noise. x,y i [0, period). */
function vnoise(x: number, y: number, period: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const w = (v: number) => ((v % period) + period) % period;
  const a = hash2(w(xi), w(yi), seed);
  const b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed);
  const d = hash2(w(xi + 1), w(yi + 1), seed);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Fraktal noise på enhetskvadrat (u,v i [0,1)), sømløs. */
function fbm(u: number, v: number, base: number, octaves = 4, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let p = base;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(u * p, v * p, p, seed + o * 17);
    amp *= 0.5;
    p *= 2;
  }
  return sum;
}

type PixelFn = (u: number, v: number) => RGB;

function paint(size: number, fn: PixelFn, height = size): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = fn(x / size, y / height);
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Trefiber innenfor en planke. along/across i [0,1]. */
function grain(base: RGB, dark: RGB, along: number, across: number, seed: number, plankTone: number): RGB {
  const n = vnoise(along * 3 + seed, across * 2, 1000, seed);
  const lines = Math.sin((across * 9 + n * 2.5 + seed) * Math.PI * 2) * 0.5 + 0.5;
  const fine = vnoise(along * 40, across * 6, 1000, seed + 3);
  const t = 0.12 * lines + 0.18 * fine + plankTone;
  return mix(base, dark, clamp01(t));
}

const GROUT = 0.012;

function texWood(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#c49a6c");
  const dark = mul(base, 0.72);
  return (u, v) => {
    const n = fbm(u, v, 3, 3, 5);
    const across = v + n * 0.045;
    const grain = vnoise(u * 3, across * 47, 47, 7);
    const fiber = vnoise(u * 12, across * 220, 220, 9);
    const pores = hash2(Math.floor(u * 256), Math.floor(v * 512), 11);
    return mix(base, dark, 0.08 + grain * 0.16 + fiber * 0.25 + pores * 0.09 + n * 0.12);
  };
}

function texPlanks(s: MaterialSpec, gap = GROUT, rows = 12): PixelFn {
  const base = toRGB(s.color, "#c9a070");
  const dark = toRGB(s.color2, "#8f6a45");
  const joints: number[] = [];
  const r = rng(42);
  for (let i = 0; i < rows; i++) joints.push(r());
  return (u, v) => {
    const row = Math.floor(v * rows);
    const across = v * rows - row;
    const j = joints[row];
    const along = (u - j + 1) % 1;
    const plankId = row * 7 + (u < j ? 0 : 1);
    const tone = (hash2(plankId, 3) - 0.5) * 0.35;
    if (across < gap * rows * 0.5 || across > 1 - gap * rows * 0.5 || along < 0.002 || along > 0.998) return mul(dark, 0.55);
    return grain(base, dark, along, across, plankId, 0.15 + tone);
  };
}

function texHerringbone(s: MaterialSpec, n = 6): PixelFn {
  const base = toRGB(s.color, "#c69c6d");
  const dark = toRGB(s.color2, "#8a6440");
  const units = 2 * n;
  return (uu, vv) => {
    const u = uu * units;
    const v = vv * units;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const d = (((i - j) % (2 * n)) + 2 * n) % (2 * n);
    let along: number;
    let across: number;
    let id: number;
    if (d < n) {
      const start = i - d;
      along = (u - start) / n;
      across = v - j;
      id = start * 131 + j * 7;
    } else {
      const start = j - (2 * n - 1 - d);
      along = (v - start) / n;
      across = u - i;
      id = i * 131 + start * 7 + 1;
    }
    const e = 0.06;
    if (across < e || across > 1 - e || along * n < e || along * n > n - e) return mul(dark, 0.55);
    const tone = (hash2(((id % 997) + 997) % 997, 5) - 0.5) * 0.35;
    return grain(base, dark, along, across, Math.abs(id % 97), 0.15 + tone);
  };
}

function texChevron(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#c69c6d");
  const dark = toRGB(s.color2, "#8a6440");
  const cols = 4;
  const rows = 12;
  return (u, v) => {
    const cu = u * cols;
    const col = Math.floor(cu);
    const x = cu - col;
    const slant = col % 2 === 0 ? x : 1 - x;
    const vv = (v * rows + slant * (rows / cols)) % rows;
    const row = Math.floor(vv);
    const across = vv - row;
    if (x < 0.02 || x > 0.98 || across < 0.06 || across > 0.94) return mul(dark, 0.55);
    const tone = (hash2(col, row) - 0.5) * 0.35;
    return grain(base, dark, x, across, col * 13 + row, 0.15 + tone);
  };
}

function texDecking(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#9c7652");
  const dark = toRGB(s.color2, "#5e4530");
  const rows = 16;
  return (u, v) => {
    const row = Math.floor(v * rows);
    const across = v * rows - row;
    if (across < 0.07) return mul(dark, 0.35);
    const tone = (hash2(row, 1) - 0.5) * 0.3;
    const ridge = Math.sin(across * Math.PI * 10) * 0.04;
    return grain(base, dark, u, across, row, 0.2 + tone + ridge);
  };
}

function texTiles(s: MaterialSpec, n = 2, zellige = false): PixelFn {
  const base = toRGB(s.color, "#f2f0ec");
  const grout = toRGB(s.color2, "#c9c5bd");
  const g = zellige ? 0.035 : 0.025;
  return (u, v) => {
    const x = u * n;
    const y = v * n;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    if (fx < g || fx > 1 - g || fy < g || fy > 1 - g) return grout;
    const tone = (hash2(i, j, 7) - 0.5) * (zellige ? 0.35 : 0.06);
    let c = mul(base, 1 + tone);
    if (zellige) {
      const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
      const w = fbm(u, v, 6, 3, i * 3 + j);
      c = mix(c, mul(base, 0.8), clamp01((0.12 - edge) * 5) * 0.5 + w * 0.25);
    }
    return c;
  };
}

function texHex(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#e9e5de");
  const grout = toRGB(s.color2, "#b9b3a9");
  // Canvas er √3:3 (bredde:høyde) – se HEX_ASPECT.
  return (u, v) => {
    const x = u * 2 * Math.sqrt(3);
    const y = v * 6;
    // pointy-top hex, størrelse 1
    const q = (Math.sqrt(3) / 3) * x - (1 / 3) * y;
    const r = (2 / 3) * y;
    // cube round
    let cx = q;
    let cz = r;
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
    const hx = Math.sqrt(3) * (rx + rz / 2);
    const hy = 1.5 * rz;
    const px = x - hx;
    const py = y - hy;
    const ax = Math.abs(px);
    const ay = Math.abs(py);
    const dist = Math.max(ax * 0.866 + ay * 0.5, ay);
    if (dist > 0.92) return grout;
    return mul(base, 1 + (hash2(rx, rz) - 0.5) * 0.06);
  };
}

function texMarble(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#f1efeb");
  const vein = toRGB(s.color2, "#9fa0a3");
  return (u, v) => {
    const n = fbm(u, v, 3, 5, 11);
    const m = Math.abs(Math.sin((u * 2 + v * 1 + n * 4) * Math.PI * 2));
    const veinT = Math.pow(1 - m, 14) * 0.9 + Math.pow(1 - Math.abs(Math.sin((u * 1 - v * 3 + n * 3) * Math.PI * 2)), 40) * 0.6;
    const cloud = fbm(u, v, 4, 4, 23) * 0.12;
    return mix(mul(base, 1 - cloud), vein, clamp01(veinT));
  };
}

function texTerrazzo(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#e8e2d8");
  const chip = toRGB(s.color2, "#8a8075");
  const extra: RGB[] = [chip, mul(chip, 0.6), mix(base, chip, 0.4), [235, 235, 232], mix(chip, [60, 60, 60], 0.5)];
  return (u, v) => {
    const cells = 28;
    const x = u * cells;
    const y = v * cells;
    const i = Math.floor(x);
    const j = Math.floor(y);
    let best = 9;
    let id = 0;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const ci = (((i + a) % cells) + cells) % cells;
        const cj = (((j + b) % cells) + cells) % cells;
        const px = i + a + hash2(ci, cj, 1);
        const py = j + b + hash2(ci, cj, 2);
        const r = 0.15 + hash2(ci, cj, 3) * 0.3;
        const d = Math.hypot(x - px, y - py) / r;
        if (d < best) {
          best = d;
          id = ci * 31 + cj;
        }
      }
    if (best < 1 && hash2(id, 9) > 0.35) return extra[Math.floor(hash2(id, 4) * extra.length)];
    return mul(base, 1 - fbm(u, v, 8, 2, 3) * 0.06);
  };
}

function texConcrete(s: MaterialSpec, smooth = false): PixelFn {
  const base = toRGB(s.color, "#a9a6a0");
  return (u, v) => {
    const n = fbm(u, v, smooth ? 3 : 5, 5, 2);
    const spots = smooth ? 0 : Math.pow(vnoise(u * 80, v * 80, 80, 8), 8) * 0.3;
    return mul(base, 0.88 + n * 0.22 - spots);
  };
}

function texNoise(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#cccccc");
  return (u, v) => mul(base, 0.94 + fbm(u, v, 16, 3, 4) * 0.1);
}

function texFabric(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#888888");
  return (u, v) => {
    const w = Math.sin(u * Math.PI * 2 * 64) * Math.sin(v * Math.PI * 2 * 64);
    const n = fbm(u, v, 8, 3, 1);
    return mul(base, 0.96 + w * 0.035 + n * 0.035);
  };
}

function texBoucle(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#ece6da");
  return (u, v) => {
    const n = vnoise(u * 48, v * 48, 48, 3);
    const m = vnoise(u * 96, v * 96, 96, 4);
    return mul(base, 0.8 + Math.pow(n, 1.5) * 0.18 + m * 0.1);
  };
}

function texLinen(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#d7c8b0");
  return (u, v) => {
    const slubX = vnoise(u * 4, v * 128, 128, 1);
    const slubY = vnoise(u * 128, v * 4, 128, 2);
    const weave = (Math.sin(u * Math.PI * 2 * 96) + Math.sin(v * Math.PI * 2 * 96)) * 0.02;
    return mul(base, 0.9 + slubX * 0.08 + slubY * 0.06 + weave);
  };
}

function texCarpet(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#9b9893");
  return (u, v) => mul(base, 0.85 + vnoise(u * 128, v * 128, 128, 5) * 0.15 + fbm(u, v, 4, 3, 6) * 0.1);
}

function texGrass(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#5e7d3f");
  const dark = toRGB(s.color2, "#3f5a2a");
  return (u, v) => {
    const n = fbm(u, v, 6, 4, 1);
    const blades = vnoise(u * 200, v * 60, 200, 2);
    return mix(base, dark, clamp01(n * 0.8 + blades * 0.4 - 0.2));
  };
}

function texGravel(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#a39d92");
  return (u, v) => {
    const a = vnoise(u * 90, v * 90, 90, 1);
    const b = vnoise(u * 180, v * 180, 180, 2);
    return mul(base, 0.7 + a * 0.35 + b * 0.15);
  };
}

function texBrick(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#9c5440");
  const mortar = toRGB(s.color2, "#c9bfb2");
  const rows = 9; // 0.6 m / 9 ≈ 6.7 cm skift
  const cols = 2.5;
  return (u, v) => {
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    const x = u * cols + (row % 2) * 0.5;
    const col = Math.floor(x);
    const fx = x - col;
    if (fy < 0.12 || fx < 0.035) return mortar;
    const tone = (hash2(((col % 3) + 3) % 3, row) - 0.5) * 0.18;
    return mul(base, 1 + tone + (vnoise(u * 60, v * 60, 60, 3) - 0.5) * 0.12);
  };
}

function texCladding(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#2a2a2a");
  const dark = toRGB(s.color2, "#111111");
  const boards = 6;
  return (u, v) => {
    const b = Math.floor(u * boards);
    const fx = u * boards - b;
    if (fx < 0.06) return mul(dark, 0.6);
    const tone = (hash2(b, 2) - 0.5) * 0.12;
    return mix(mul(base, 1 + tone), dark, vnoise(u * 30, v * 4, 30, b) * 0.25);
  };
}

function texStoneSlabs(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#b9b4aa");
  const grout = toRGB(s.color2, "#8c877e");
  return (u, v) => {
    const rows = 3;
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    const off = hash2(row, 1);
    const x = (u + off) % 1;
    const cols = 2;
    const col = Math.floor(x * cols);
    const fx = x * cols - col;
    if (fy < 0.015 || fx < 0.01) return grout;
    const tone = (hash2(col, row, 4) - 0.5) * 0.1;
    return mul(base, 0.94 + tone + fbm(u, v, 6, 4, row * 3 + col) * 0.12);
  };
}

function texRattan(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#c8a26a");
  const dark = toRGB(s.color2, "#8b6a3e");
  return (u, v) => {
    const a = Math.abs(Math.sin((u + v) * Math.PI * 8));
    const b = Math.abs(Math.sin((u - v) * Math.PI * 8));
    const c = Math.abs(Math.sin(u * Math.PI * 8));
    const strand = Math.max(a > 0.85 ? 1 : 0, b > 0.85 ? 1 : 0, c > 0.9 ? 1 : 0);
    if (!strand) return mul(dark, 0.35);
    return mix(base, dark, vnoise(u * 40, v * 40, 40, 1) * 0.4);
  };
}

// ── Veggbelegg ──

function texPlaster(s: MaterialSpec, wash = false): PixelFn {
  const base = toRGB(s.color, "#efebe4");
  const dark = toRGB(s.color2, "#dcd5ca");
  return (u, v) => {
    const n = fbm(u, v, wash ? 2 : 4, 5, 3);
    const strokes = wash ? fbm(u * 0.6 + v * 0.4, v, 6, 3, 8) : Math.pow(vnoise(u * 12 + n * 4, v * 3, 12, 5), 3);
    return mix(base, dark, clamp01(n * (wash ? 1.1 : 0.6) + strokes * (wash ? 0.5 : 0.35) - 0.25));
  };
}

function texWallpaper(s: MaterialSpec, kind: "stripes" | "dots" | "diamond" | "leaves" | "grid"): PixelFn {
  const base = toRGB(s.color, "#efe9dd");
  const ink = toRGB(s.color2, "#a8b39a");
  const paper = (c: RGB, u: number, v: number) => mul(c, 0.97 + vnoise(u * 90, v * 90, 90, 2) * 0.05);
  if (kind === "stripes") return (u, v) => paper(u % 0.25 < 0.11 ? ink : base, u, v);
  if (kind === "grid")
    return (u, v) => {
      const fx = (u * 4) % 1;
      const fy = (v * 4) % 1;
      return paper(fx < 0.025 || fy < 0.025 ? ink : base, u, v);
    };
  if (kind === "dots")
    return (u, v) => {
      const x = u * 4;
      const y = v * 4;
      const row = Math.floor(y);
      const fx = x + (row % 2) * 0.5 - Math.floor(x + (row % 2) * 0.5) - 0.5;
      const fy = y - row - 0.5;
      return paper(Math.hypot(fx, fy) < 0.13 ? ink : base, u, v);
    };
  if (kind === "diamond")
    return (u, v) => {
      const fx = u * 4 - Math.floor(u * 4) - 0.5;
      const fy = v * 3 - Math.floor(v * 3) - 0.5;
      const d = Math.abs(fx) + Math.abs(fy) * 1.33;
      return paper(Math.abs(d - 0.45) < 0.025 ? ink : base, u, v);
    };
  // leaves: spredte blad-ellipser i to lag
  const leaves: { x: number; y: number; a: number; s: number; t: number }[] = [];
  const r = rng(77);
  for (let i = 0; i < 46; i++) leaves.push({ x: r(), y: r(), a: r() * Math.PI, s: 0.05 + r() * 0.06, t: r() });
  const inkDark = mix(ink, base, 0.45);
  return (u, v) => {
    for (const l of leaves) {
      for (const ox of [-1, 0, 1])
        for (const oy of [-1, 0, 1]) {
          const dx = u - l.x - ox;
          const dy = v - l.y - oy;
          const rx = dx * Math.cos(l.a) + dy * Math.sin(l.a);
          const ry = -dx * Math.sin(l.a) + dy * Math.cos(l.a);
          const e = (rx * rx) / (l.s * l.s) + (ry * ry) / (l.s * l.s * 0.12);
          if (e < 1) {
            if (Math.abs(ry) < 0.004) return paper(base, u, v);
            return paper(l.t > 0.5 ? ink : inkDark, u, v);
          }
        }
    }
    return paper(base, u, v);
  };
}

function texFluted(s: MaterialSpec, bead = false): PixelFn {
  const base = toRGB(s.color, "#c9a274");
  const dark = toRGB(s.color2, "#8a6a48");
  const ribs = bead ? 6 : 10;
  return (u, v) => {
    const f = (u * ribs) % 1;
    if (bead) {
      if (f < 0.04) return mul(dark, 0.7);
      return mix(base, dark, vnoise(u * 20, v * 3, 20, 1) * 0.15);
    }
    const shade = Math.cos((f - 0.5) * Math.PI);
    return mix(dark, base, 0.35 + 0.65 * shade + (vnoise(u * 30, v * 4, 30, 2) - 0.5) * 0.1);
  };
}

/** Fasade med vindusrader – én etasje per tekstur (textureScale = etasjehøyde). */
function texFacadeGrid(s: MaterialSpec): PixelFn {
  const wall = toRGB(s.color, "#d9d2c5");
  const glass = toRGB(s.color2, "#3c4650");
  const frame: RGB = [235, 232, 226];
  return (u, v) => {
    const fx = u % 0.5;
    const inWin = fx > 0.14 && fx < 0.36 && v > 0.2 && v < 0.78;
    const inFrame = fx > 0.125 && fx < 0.375 && v > 0.185 && v < 0.795;
    const n = vnoise(u * 40, v * 40, 40, 2) * 0.06;
    if (inWin) return mul(mix(glass, [150, 170, 185], (1 - v) * 0.4), 0.9 + n);
    if (inFrame) return frame;
    return mul(wall, 0.95 + n);
  };
}

// ── Tepper: hele teppet er én tekstur (UV 0–1) ──

function texRugStripes(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#e5ddcf");
  const st = toRGB(s.color2, "#5b6b5a");
  return (u, v) => {
    const border = u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96;
    const band = Math.floor(v * 14) % 3 === 0;
    let c = band ? mix(base, st, 0.75) : base;
    if (border) c = st;
    return mul(c, 0.9 + vnoise(u * 160, v * 160, 160, 1) * 0.12);
  };
}

function texRugBerber(s: MaterialSpec): PixelFn {
  const base = toRGB(s.color, "#ede6d8");
  const line = toRGB(s.color2, "#3a3330");
  return (u, v) => {
    const x = u * 6;
    const y = v * 4;
    const fx = x - Math.floor(x) - 0.5;
    const fy = y - Math.floor(y) - 0.5;
    const d = Math.abs(Math.abs(fx) + Math.abs(fy) - 0.42);
    const onLine = d < 0.018 + vnoise(u * 50, v * 50, 50, 2) * 0.01;
    const shag = 0.86 + vnoise(u * 220, v * 220, 220, 3) * 0.16;
    return mul(onLine ? line : base, shag);
  };
}

function texRugChecker(s: MaterialSpec): PixelFn {
  const a = toRGB(s.color, "#e8dfcf");
  const b = toRGB(s.color2, "#9fae8c");
  return (u, v) => {
    const wob = (vnoise(u * 20, v * 20, 20, 4) - 0.5) * 0.03;
    const c = (Math.floor((u + wob) * 6) + Math.floor((v + wob) * 4)) % 2 === 0 ? a : b;
    return mul(c, 0.9 + vnoise(u * 200, v * 200, 200, 5) * 0.12);
  };
}

function texRugPersian(s: MaterialSpec): PixelFn {
  const field = toRGB(s.color, "#8c2f2a");
  const accent = toRGB(s.color2, "#1f2d4a");
  const cream: RGB = [226, 210, 180];
  return (u, v) => {
    const bx = Math.min(u, 1 - u);
    const by = Math.min(v, 1 - v);
    const edge = Math.min(bx, by);
    let c: RGB;
    if (edge < 0.025) c = accent;
    else if (edge < 0.08) {
      const t = Math.sin((bx < by ? v : u) * Math.PI * 60) > 0.3;
      c = t ? cream : accent;
    } else if (edge < 0.095) c = cream;
    else {
      const cx = u - 0.5;
      const cy = (v - 0.5) * 0.7;
      const r = Math.abs(cx) + Math.abs(cy);
      const motif = Math.sin(u * Math.PI * 26) * Math.sin(v * Math.PI * 18);
      if (r < 0.06) c = cream;
      else if (r < 0.13) c = accent;
      else if (r < 0.15) c = cream;
      else {
        c = field;
        if (motif > 0.6) c = accent;
        else if (motif < -0.75) c = cream;
      }
    }
    const wear = fbm(u, v, 3, 3, 9) * 0.2;
    return mul(c, 0.85 + wear + vnoise(u * 240, v * 240, 240, 1) * 0.08);
  };
}

const PAINTERS: Record<TextureKind, (s: MaterialSpec) => PixelFn> = {
  planks: (s) => texPlanks(s),
  herringbone: (s) => texHerringbone(s),
  chevron: texChevron,
  wood: texWood,
  tiles: (s) => texTiles(s, 2),
  "hex-tiles": texHex,
  zellige: (s) => texTiles(s, 5, true),
  marble: texMarble,
  terrazzo: texTerrazzo,
  concrete: (s) => texConcrete(s),
  microcement: (s) => texConcrete(s, true),
  fabric: texFabric,
  boucle: texBoucle,
  linen: texLinen,
  carpet: texCarpet,
  "rug-stripes": texRugStripes,
  "rug-berber": texRugBerber,
  "rug-persian": texRugPersian,
  "rug-checker": texRugChecker,
  grass: texGrass,
  decking: texDecking,
  brick: texBrick,
  cladding: texCladding,
  gravel: texGravel,
  "stone-slabs": texStoneSlabs,
  rattan: texRattan,
  plaster: (s) => texPlaster(s),
  limewash: (s) => texPlaster(s, true),
  "wallpaper-stripes": (s) => texWallpaper(s, "stripes"),
  "wallpaper-dots": (s) => texWallpaper(s, "dots"),
  "wallpaper-diamond": (s) => texWallpaper(s, "diamond"),
  "wallpaper-leaves": (s) => texWallpaper(s, "leaves"),
  "wallpaper-grid": (s) => texWallpaper(s, "grid"),
  fluted: (s) => texFluted(s),
  beadboard: (s) => texFluted(s, true),
  "facade-grid": texFacadeGrid,
  noise: texNoise,
};

const HIGH_RES = new Set<TextureKind>(["planks", "herringbone", "chevron", "decking", "rug-persian", "rug-berber", "marble"]);
export const RUG_TEXTURES = new Set<TextureKind>(["rug-stripes", "rug-berber", "rug-persian", "rug-checker"]);
/** Teksturer som er rektangulære (bredde:høyde ≠ 1). */
export const TEXTURE_ASPECT: Partial<Record<TextureKind, number>> = { "hex-tiles": Math.sqrt(3) / 3 };
/** Standard mønsterrotasjon (grader). */
export const DEFAULT_ROTATION: Partial<Record<TextureKind, number>> = { herringbone: 45 };

/** Parametrisk flis-/plankemønster. */
function patternCanvas(s: MaterialSpec): HTMLCanvasElement {
  const p = s.pattern!;
  const g = patternGeometry(p);
  const { grout, groutColor } = patternDefaults(s);
  const pxPerM = Math.min(600, 1024 / Math.max(g.px, g.py));
  const W = Math.max(64, Math.round(g.px * pxPerM));
  const H = Math.max(64, Math.round(g.py * pxPerM));
  const base = toRGB(s.color, "#e9e5de");
  const second = toRGB(s.color2, "#8a6a48");
  const groutRGB = toRGB(groutColor, "#cfcac1");
  const palette = (p.colors ?? []).map((c) => toRGB(c, "#ffffff"));
  const look = p.look ?? "ceramic";
  const defaultVariation: Record<string, number> = { zellige: 0.35, wood: 0.3 };
  const variation = p.variation ?? defaultVariation[look] ?? 0.06;
  const marble = look === "marble" ? texMarble(s) : null;
  const terrazzo = look === "terrazzo" ? texTerrazzo(s) : null;
  const dark = look === "wood" ? (s.color2 ? second : mul(base, 0.7)) : mul(base, 0.8);
  const fn: PixelFn = (u, v) => {
    const x = u * g.px;
    const y = v * g.py;
    const c = locate(p, x, y, g);
    if (c.edge < grout / 2) return groutRGB;
    let col = base;
    if (palette.length) {
      const k = p.mix === "checker" ? (((c.i + c.j) % palette.length) + palette.length) % palette.length : Math.floor(hash2(c.id, 3) * palette.length);
      col = palette[k];
    }
    const tone = (hash2(c.id, 11) - 0.5) * variation;
    if (look === "wood") return grain(col, dark, c.along, c.across, c.id % 97, 0.15 + tone);
    if (marble) return mul(marble(u, v), 1 + tone * 0.5);
    if (terrazzo) return mul(terrazzo(u * 2 % 1, v * 2 % 1), 1 + tone * 0.5);
    let out = mul(col, 1 + tone);
    if (look === "zellige") {
      const w = fbm(u, v, 8, 3, c.id % 31);
      out = mix(out, mul(col, 0.78), clamp01((0.012 - c.edge) * 60) * 0.6 + w * 0.22);
    } else if (look === "stone") {
      out = mul(out, 0.9 + fbm(u, v, 6, 4, c.id % 13) * 0.2);
    } else if (look === "ceramic") {
      // svak fas langs kanten
      out = mul(out, 1 - clamp01((0.004 + grout / 2 - c.edge) * 120) * 0.12);
    }
    return out;
  };
  return paint(W, fn, H);
}

const cache = new Map<string, THREE.CanvasTexture>();

export function makeTexture(spec: MaterialSpec): THREE.CanvasTexture | null {
  if (spec.pattern && typeof document !== "undefined") {
    const key = `pattern|${JSON.stringify(spec.pattern)}|${spec.color}|${spec.color2}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const tex = new THREE.CanvasTexture(patternCanvas(spec));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    cache.set(key, tex);
    return tex;
  }
  const kind = spec.texture;
  if (!kind || typeof document === "undefined") return null;
  const key = `${kind}|${spec.color}|${spec.color2}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const painter = PAINTERS[kind];
  if (!painter) return null;
  const size = HIGH_RES.has(kind) ? 1024 : 512;
  const aspect = TEXTURE_ASPECT[kind] ?? 1;
  const canvas = paint(size, painter(spec), Math.round(size / aspect));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  cache.set(key, tex);
  return tex;
}

/** Frigjør alle prosedyrelle teksturer ved boligbytte. */
export function clearAllTextures() {
  for (const tex of cache.values()) tex.dispose();
  cache.clear();
}
