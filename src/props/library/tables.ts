import { box, cyl, defineProp, ellipse, lathe, rep, roundedRect, type Part } from "../engine";
import type { MaterialRef } from "../../model/types";
import { FRONT_T, fronts, or, rod, slab, disc, type Front, type HandleStyle } from "./_kit";

type TopShape = "rect" | "round" | "oval";
type TableLegs = "four" | "trestle" | "pedestal" | "a-frame" | "sled";
type SmallLegs = "tapered" | "square" | "pin" | "pedestal" | "slab";

/** Bordplate med topp i y = `yTop`. Rund bruker `w` som diameter. */
export function tableTop(shape: TopShape, w: number, d: number, t: number, yTop: number, material: MaterialRef, cornerRadius = 0): Part {
  if (shape === "round") return disc(w / 2, t, yTop - t, material, 0.006, 64);
  if (shape === "oval") return slab(ellipse(w - 0.006, d - 0.006, 64), t, yTop - t, material, { bevel: 0.003 });
  if (cornerRadius > 0.01) return slab(roundedRect(w - 0.006, d - 0.006, cornerRadius, 8), t, yTop - t, material, { bevel: 0.003 });
  return box([w, t, d], material, { at: [0, yTop - t, 0], r: Math.min(0.005, t / 3) });
}

/** Fire benposisjoner innenfor platen (rect: hjørner; rund/oval: på 45°-diagonalen). */
export function legSpots(shape: TopShape, w: number, d: number, inset: number): [number, number][] {
  let hx = w / 2 - inset;
  let hz = d / 2 - inset;
  if (shape !== "rect") {
    const dd = shape === "round" ? w : d;
    hx = (w / 2) * 0.68 - inset * 0.5;
    hz = (dd / 2) * 0.68 - inset * 0.5;
  }
  return [
    [-hx, -hz],
    [hx, -hz],
    [-hx, hz],
    [hx, hz],
  ];
}

/** Understell for spise-/arbeidsbord. `h` = høyde til underkant plate. */
export function tableBase(kind: TableLegs, shape: TopShape, w: number, d: number, h: number, m: MaterialRef): Part[] {
  const parts: Part[] = [];
  const dd = shape === "round" ? w : d;
  if (kind === "pedestal") {
    const twin = shape !== "round" && w > 1.5;
    const xs = twin ? [-w * 0.28, w * 0.28] : [0];
    for (const x of xs) {
      if (twin) {
        parts.push(box([0.1, 0.05, dd * 0.62], m, { at: [x, 0, 0], r: 0.012 }));
        parts.push(cyl(0.05, h - 0.05, m, { at: [x, 0.05, 0], rTop: 0.045, seg: 24 }));
        parts.push(box([0.09, 0.04, dd * 0.5], m, { at: [x, h - 0.04, 0], r: 0.008 }));
      } else {
        const rb = Math.min(0.3, w * 0.33);
        parts.push(
          lathe(
            [
              [0, 0],
              [rb, 0],
              [rb, 0.015],
              [rb * 0.55, 0.04],
              [0.075, 0.12],
              [0.06, 0.2],
              [0, 0.2],
            ],
            m,
            { at: [x, 0, 0], seg: 48 },
          ),
        );
        parts.push(cyl(0.06, h - 0.2, m, { at: [x, 0.2, 0], rTop: 0.07, seg: 32 }));
        parts.push(cyl(0.16, 0.025, m, { at: [x, h - 0.025, 0], seg: 32 }));
      }
    }
    return parts;
  }
  if (kind === "trestle") {
    const x = w / 2 - Math.min(0.3, w * 0.16);
    for (const s of [-1, 1]) {
      parts.push(box([0.07, 0.06, dd * 0.8], m, { at: [s * x, 0, 0], r: 0.01 }));
      parts.push(box([0.07, h - 0.12, 0.1], m, { at: [s * x, 0.06, 0] }));
      parts.push(box([0.07, 0.06, dd * 0.75], m, { at: [s * x, h - 0.06, 0], r: 0.008 }));
    }
    parts.push(box([2 * x, 0.07, 0.04], m, { at: [0, h * 0.42, 0], r: 0.005 }));
    return parts;
  }
  if (kind === "a-frame") {
    const x = w / 2 - 0.12;
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) parts.push(rod([s * x, 0, z * (dd / 2 - 0.06)], [s * x, h - 0.04, z * 0.07], 0.022, m, { seg: 10 }));
      parts.push(box([0.05, 0.04, dd * 0.45], m, { at: [s * x, h - 0.04, 0] }));
      parts.push(box([0.035, 0.035, dd * 0.55], m, { at: [s * x, h * 0.3, 0] }));
    }
    parts.push(box([2 * x, 0.06, 0.04], m, { at: [0, h - 0.06, 0] }));
    return parts;
  }
  if (kind === "sled") {
    const x = w / 2 - 0.1;
    const L = dd * 0.82;
    const s = 0.03;
    for (const sx of [-1, 1]) {
      parts.push(box([s, s, L], m, { at: [sx * x, 0, 0], r: 0.004 }));
      parts.push(box([s, s, L], m, { at: [sx * x, h - s, 0], r: 0.004 }));
      for (const z of [-1, 1]) parts.push(box([s, h - 2 * s, s], m, { at: [sx * x, s, z * (L / 2 - s / 2)] }));
    }
    return parts;
  }
  // four: kvadratiske, svakt avsmalnende ben + sarg (rect)
  const lw = 0.05;
  for (const [x, z] of legSpots(shape, w, d, 0.07)) {
    parts.push(cyl(lw * 0.5, h, m, { at: [x, 0, z], rTop: lw * 0.72, seg: 4, rot: [0, 45, 0] }));
  }
  if (shape === "rect") {
    const ax = w - 0.14;
    const az = d - 0.14;
    parts.push(box([ax, 0.08, 0.022], m, { at: [0, h - 0.08, -az / 2] }));
    parts.push(box([ax, 0.08, 0.022], m, { at: [0, h - 0.08, az / 2] }));
    parts.push(box([0.022, 0.08, az], m, { at: [-ax / 2, h - 0.08, 0] }));
    parts.push(box([0.022, 0.08, az], m, { at: [ax / 2, h - 0.08, 0] }));
  }
  return parts;
}

/** Ben for lave bord (sofabord, sidebord). */
function smallLegs(kind: SmallLegs, shape: TopShape, w: number, d: number, h: number, m: MaterialRef): Part[] {
  const dd = shape === "round" ? w : d;
  if (kind === "pedestal") {
    const r = Math.min(w, dd) * 0.32;
    return [cyl(r, h, m, { seg: 48 })];
  }
  if (kind === "slab") {
    return [-1, 1].map((s) => box([0.035, h, dd * 0.9], m, { at: [s * (w / 2 - 0.0175 - 0.02), 0, 0] }));
  }
  const inset = kind === "pin" ? 0.05 : 0.06;
  return legSpots(shape, w, d, inset).map(([x, z]) => {
    if (kind === "tapered") return cyl(0.017, h, m, { at: [x, 0, z], rTop: 0.026, seg: 14 });
    if (kind === "pin") return cyl(0.008, h, m, { at: [x, 0, z], seg: 8 });
    return box([0.045, h, 0.045], m, { at: [x, 0, z] });
  });
}

// ─── Spisebord ────────────────────────────────────────────────────────────────

export const table = defineProp({
  id: "table",
  name: "Spisebord",
  category: "tables",
  description: "Spise-/arbeidsbord: rektangulær, rund eller oval plate med valgfritt understell (fire ben, bukk, søyle, A-ramme, mei).",
  params: {
    shape: "rect" as TopShape,
    width: 1.8,
    depth: 0.9,
    height: 0.74,
    topThickness: 0.03,
    cornerRadius: 0,
    top: "oak" as MaterialRef,
    legs: "four" as TableLegs,
    /** "" = samme som platen (sled → black-metal). */
    legMaterial: "" as MaterialRef,
  },
  docs: {
    shape: "rect, round (width = diameter) eller oval",
    width: "Lengde/diameter (m)",
    depth: "Dybde (m) – ignoreres for round",
    height: "Høyde til topp plate (m)",
    topThickness: "Platetykkelse (m)",
    cornerRadius: "Avrundede hjørner på rect-plate (m)",
    top: "Materiale på platen (f.eks. oak, walnut, marble-white, travertine)",
    legs: "four (ben med sarg), trestle (bukk), pedestal (søyle), a-frame, sled (meiestell i metall)",
    legMaterial: "Understell ('' = samme som platen, sled = black-metal)",
  },
  build: (p) => {
    let lm: MaterialRef = or(p.legMaterial, p.top);
    if (p.legMaterial === "" && p.legs === "sled") lm = "black-metal";
    const d = p.shape === "round" ? p.width : p.depth;
    return [tableTop(p.shape, p.width, d, p.topThickness, p.height, p.top, p.cornerRadius), ...tableBase(p.legs, p.shape, p.width, d, p.height - p.topThickness, lm)];
  },
});

// ─── Sofabord ─────────────────────────────────────────────────────────────────

export const coffeeTable = defineProp({
  id: "coffee-table",
  name: "Sofabord",
  category: "tables",
  description: "Lavt sofabord: rektangulært, rundt eller ovalt, med valgfri hylle under.",
  params: {
    shape: "rect" as TopShape,
    width: 1.2,
    depth: 0.6,
    height: 0.4,
    top: "oak" as MaterialRef,
    legs: "tapered" as SmallLegs,
    legMaterial: "" as MaterialRef,
    shelf: false,
    shelfMaterial: "" as MaterialRef,
  },
  docs: {
    shape: "rect, round (width = diameter) eller oval",
    width: "Lengde/diameter (m)",
    depth: "Dybde (m)",
    height: "Høyde (m)",
    top: "Platemateriale",
    legs: "tapered, square, pin (tynne metallben), pedestal (sokkel/tromme), slab (endevanger)",
    legMaterial: "Ben ('' = samme som plate, pin = black-metal)",
    shelf: "Hylle under platen",
    shelfMaterial: "Hylle ('' = samme som plate)",
  },
  build: (p) => {
    const t = 0.03;
    const d = p.shape === "round" ? p.width : p.depth;
    let lm: MaterialRef = or(p.legMaterial, p.top);
    if (p.legMaterial === "" && p.legs === "pin") lm = "black-metal";
    const parts: Part[] = [tableTop(p.shape, p.width, d, t, p.height, p.top, p.shape === "rect" ? 0.03 : 0)];
    parts.push(...smallLegs(p.legs, p.shape, p.width, d, p.height - t, lm));
    if (p.shelf && p.legs !== "pedestal") {
      const k = p.legs === "slab" ? 0.86 : 0.8;
      parts.push(tableTop(p.shape, p.width * k, d * k, 0.02, 0.12, or(p.shelfMaterial, p.top)));
    }
    return parts;
  },
});

// ─── Sidebord ─────────────────────────────────────────────────────────────────

export const sideTable = defineProp({
  id: "side-table",
  name: "Sidebord",
  category: "tables",
  description: "Lite sidebord ved sofa/lenestol: søylefot, tripod, fire ben eller kube.",
  params: {
    shape: "round" as TopShape,
    width: 0.45,
    depth: 0.45,
    height: 0.55,
    base: "pedestal" as "pedestal" | "tripod" | "four" | "cube",
    top: "oak" as MaterialRef,
    baseMaterial: "" as MaterialRef,
    shelf: false,
  },
  docs: {
    shape: "round, rect eller oval",
    width: "Diameter/bredde (m)",
    height: "Høyde (m)",
    base: "pedestal (søyle med fot), tripod (tre ben), four (fire ben), cube (massiv kube)",
    top: "Platemateriale",
    baseMaterial: "Fot ('' = samme som plate)",
    shelf: "Hylle nede (four/tripod)",
  },
  build: (p) => {
    const t = 0.025;
    const d = p.shape === "round" ? p.width : p.depth;
    const bm = or(p.baseMaterial, p.top);
    if (p.base === "cube") {
      if (p.shape === "round") return [cyl(p.width / 2, p.height, p.top, { seg: 48 })];
      return [box([p.width, p.height, d], p.top, { r: 0.008 })];
    }
    const parts: Part[] = [tableTop(p.shape, p.width, d, t, p.height, p.top)];
    const h = p.height - t;
    if (p.base === "pedestal") {
      const rb = Math.min(p.width, d) * 0.34;
      parts.push(disc(rb, 0.02, 0, bm, 0.005, 40));
      parts.push(cyl(0.022, h - 0.02, bm, { at: [0, 0.02, 0], seg: 16 }));
    } else if (p.base === "tripod") {
      const R = Math.min(p.width, d) * 0.42;
      rep(3, (i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        parts.push(rod([Math.cos(a) * R, 0, Math.sin(a) * R], [Math.cos(a) * R * 0.55, h, Math.sin(a) * R * 0.55], 0.013, bm, { rTop: 0.017 }));
      });
      if (p.shelf) parts.push(disc(R * 0.78, 0.018, h * 0.35, bm, 0.004, 40));
    } else {
      parts.push(...smallLegs("tapered", p.shape, p.width, d, h, bm));
      if (p.shelf) parts.push(tableTop(p.shape, p.width * 0.8, d * 0.8, 0.018, 0.14, p.top));
    }
    return parts;
  },
});

// ─── Skrivebord ───────────────────────────────────────────────────────────────

export const desk = defineProp({
  id: "desk",
  name: "Skrivebord",
  category: "tables",
  description: "Skrivebord med valgfri skuffeseksjon på siden eller skuff i sargen.",
  params: {
    width: 1.4,
    depth: 0.7,
    height: 0.74,
    top: "oak" as MaterialRef,
    legs: "four" as "four" | "a-frame" | "sled" | "panel" | "adjustable",
    legMaterial: "" as MaterialRef,
    drawers: "left" as "none" | "apron" | "left" | "right",
    frontMaterial: "white-matte" as MaterialRef,
    handle: "knob" as HandleStyle,
    handleMaterial: "brushed-brass" as MaterialRef,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    height: "Høyde (m)",
    top: "Platemateriale",
    legs: "four, a-frame, sled (metall), panel (vanger), adjustable (hev/senk)",
    legMaterial: "Ben ('' = samme som plate, sled = black-metal)",
    drawers: "none, apron (skuff i sargen), left/right (skuffeseksjon med 3 skuffer, sett forfra)",
    frontMaterial: "Skuffefronter",
    handle: "bar, knob, edge, none",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const t = 0.03;
    const h = p.height - t;
    const w = p.width;
    const d = p.depth;
    let lm: MaterialRef = or(p.legMaterial, p.top);
    if (p.legMaterial === "" && p.legs === "sled") lm = "black-metal";
    const parts: Part[] = [tableTop("rect", w, d, t, p.height, p.top)];
    const side = p.legs !== "adjustable" && (p.drawers === "left" || p.drawers === "right");
    const sx = p.drawers === "left" ? -1 : 1;
    const pedW = 0.42;
    const pedD = d - 0.04;
    if (p.legs === "adjustable") {
      const inset = w / 2 - 0.14;
      parts.push(box([2 * inset, 0.055, 0.1], lm, { at: [0, h - 0.06, 0] }));
      for (const x of [-inset, inset]) {
        parts.push(
          box([0.085, 0.035, d - 0.06], lm, { at: [x, 0, 0], r: 0.012 }),
          box([0.075, h * 0.58 - 0.035, 0.095], lm, { at: [x, 0.035, 0], r: 0.006 }),
          box([0.063, h * 0.42 - 0.02, 0.083], lm, { at: [x, h * 0.58, 0], r: 0.005 }),
          box([0.1, 0.02, d - 0.15], lm, { at: [x, h - 0.02, 0] }),
        );
      }
      parts.push(box([0.11, 0.025, 0.06], "black-matte", { at: [inset, h - 0.025, d / 2 - 0.026], r: 0.004 }));
    } else if (p.legs === "panel") {
      for (const s of [-1, 1]) if (!side || s !== sx) parts.push(box([0.03, h, d - 0.02], lm, { at: [s * (w / 2 - 0.015), 0, 0] }));
      parts.push(box([w - 0.06, 0.35, 0.018], lm, { at: [0, h - 0.4, -d / 2 + 0.06] }));
    } else if (p.legs === "four") {
      const spots = legSpots("rect", w, d, 0.05).filter(([x]) => !side || Math.sign(x) !== sx);
      for (const [x, z] of spots) parts.push(cyl(0.025, h, lm, { at: [x, 0, z], rTop: 0.035, seg: 4, rot: [0, 45, 0] }));
    } else {
      parts.push(...tableBase(p.legs === "a-frame" ? "a-frame" : "sled", "rect", w, d, h, lm));
    }
    if (side) {
      const cx = sx * (w / 2 - pedW / 2 - 0.02);
      const bh = h - 0.01;
      const zb = -pedD / 2;
      parts.push(box([pedW, bh, pedD - FRONT_T], p.frontMaterial, { at: [cx, 0.01, zb + (pedD - FRONT_T) / 2] }));
      const list: Front[] = [];
      const heights = [0.3, 0.2, 0.15];
      const sum = heights.reduce((a, b) => a + b, 0);
      let y = 0.01;
      for (const hh of heights) {
        const fh = (bh * hh) / sum;
        list.push({ x: cx, y, w: pedW, h: fh, kind: "drawer" });
        y += fh;
      }
      parts.push(...fronts(list, zb + pedD - FRONT_T, { material: p.frontMaterial, handle: p.handle, handleMaterial: p.handleMaterial }));
    }
    if (p.drawers === "apron") {
      parts.push(box([w * 0.45, 0.09, d - 0.1], p.frontMaterial, { at: [0, h - 0.09, -0.03] }));
      parts.push(...fronts([{ x: 0, y: h - 0.095, w: w * 0.45, h: 0.09, kind: "drawer" }], d / 2 - 0.08, { material: p.frontMaterial, handle: p.handle, handleMaterial: p.handleMaterial }));
    }
    return parts;
  },
});

// ─── Konsollbord ──────────────────────────────────────────────────────────────

export const consoleTable = defineProp({
  id: "console-table",
  name: "Konsollbord",
  category: "tables",
  description: "Smalt konsollbord til gang eller bak sofa, med valgfri hylle og skuffer i sargen.",
  params: {
    width: 1.2,
    depth: 0.35,
    height: 0.8,
    top: "walnut" as MaterialRef,
    legs: "four" as "four" | "sled" | "slab",
    legMaterial: "" as MaterialRef,
    shelf: true,
    drawers: 0,
    handle: "knob" as HandleStyle,
    handleMaterial: "brushed-brass" as MaterialRef,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    height: "Høyde (m)",
    top: "Materiale",
    legs: "four, sled (metallmeier), slab (vanger)",
    legMaterial: "Ben ('' = samme som plate, sled = black-metal)",
    shelf: "Hylle nede",
    drawers: "Antall skuffer i sargen (0–3)",
    handle: "Håndtakstil for skuffene",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const t = 0.03;
    const h = p.height - t;
    const w = p.width;
    const d = p.depth;
    let lm: MaterialRef = or(p.legMaterial, p.top);
    if (p.legMaterial === "" && p.legs === "sled") lm = "black-metal";
    const parts: Part[] = [tableTop("rect", w, d, t, p.height, p.top)];
    if (p.legs === "slab") {
      for (const s of [-1, 1]) parts.push(box([0.03, h, d], lm, { at: [s * (w / 2 - 0.015), 0, 0] }));
    } else if (p.legs === "sled") {
      parts.push(...tableBase("sled", "rect", w, d / 0.82, h, lm));
    } else {
      for (const [x, z] of legSpots("rect", w, d, 0.035)) parts.push(box([0.035, h, 0.035], lm, { at: [x, 0, z] }));
    }
    if (p.shelf) parts.push(box([w - 0.03, 0.022, d - 0.03], p.top, { at: [0, 0.16, 0], r: 0.003 }));
    const n = Math.max(0, Math.min(3, Math.round(p.drawers)));
    if (n > 0) {
      const aw = w - 0.12;
      parts.push(box([aw, 0.1, d - 0.08], p.top, { at: [0, h - 0.1, -0.02] }));
      const list: Front[] = rep(n, (i) => ({ x: -aw / 2 + (aw / n) * (i + 0.5), y: h - 0.1, w: aw / n, h: 0.1, kind: "drawer" }));
      parts.push(...fronts(list, d / 2 - 0.06, { material: p.top, handle: p.handle, handleMaterial: p.handleMaterial }));
    } else {
      parts.push(box([w - 0.08, 0.07, 0.02], lm, { at: [0, h - 0.07, d / 2 - 0.03] }), box([w - 0.08, 0.07, 0.02], lm, { at: [0, h - 0.07, -d / 2 + 0.03] }));
    }
    return parts;
  },
});

export default [table, coffeeTable, sideTable, desk, consoleTable];
