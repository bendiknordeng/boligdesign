import { box, defineProp, group, rep, type Part } from "../engine";
import type { MaterialRef } from "../../model/types";
import { legs } from "./seating";
import { cabinetBase, cabinetBox, or, type CabinetBase, type HandleStyle, type LegStyle } from "./_kit";

// ─── Seng ─────────────────────────────────────────────────────────────────────

export const bed = defineProp({
  id: "bed",
  name: "Seng",
  category: "beds",
  description:
    "Seng med valgfri hodegavl (polstret, spiler, panel, ingen) og sengetøy: dyne, puter og pledd. Hodeenden vender bakover (−z), fotenden mot fronten.",
  params: {
    /** Madrassbredde (m): 0.9 / 1.2 / 1.4 / 1.6 / 1.8 / 2.0. */
    width: 1.6,
    /** Madrasslengde (m). */
    length: 2.0,
    /** Høyde til topp madrass. */
    height: 0.55,
    headboard: "upholstered" as "upholstered" | "wood-slats" | "panel" | "none",
    headboardHeight: 1.05,
    base: "legs" as "legs" | "box",
    legHeight: 0.14,
    frame: "oak" as MaterialRef,
    headboardMaterial: "" as MaterialRef,
    mattress: "white-matte" as MaterialRef,
    bedding: true,
    duvet: "linen-white" as MaterialRef,
    /** Antall hodeputer, 0 = auto (2 for dobbeltseng, 1 for enkel). */
    pillows: 0,
    pillowMaterial: "linen-white" as MaterialRef,
    backPillowMaterial: "" as MaterialRef,
    accentPillows: true,
    accentMaterial: "linen-rust" as MaterialRef,
    throw: true,
    throwMaterial: "wool-ochre" as MaterialRef,
  },
  docs: {
    width: "Madrassbredde (m)",
    length: "Madrasslengde (m)",
    height: "Høyde til topp madrass (m)",
    headboard: "upholstered (polstret), wood-slats (spiler), panel (treplate), none",
    headboardHeight: "Høyde til topp hodegavl (m)",
    base: "legs (ramme på ben) eller box (polstret/kledd ramme helt ned)",
    legHeight: "Benhøyde (m)",
    frame: "Rammemateriale",
    headboardMaterial: "Hodegavl ('' = linen-beige for polstret, ellers ramme)",
    mattress: "Madrass",
    bedding: "Vis dyne/puter",
    duvet: "Dynetrekk (materiale eller #hex)",
    pillows: "Antall hodeputer (0 = auto)",
    pillowMaterial: "Putetrekk",
    backPillowMaterial: "Trekk på ekstra puter mot gavlen (tomt = ingen)",
    accentPillows: "Pyntputer foran hodeputene",
    accentMaterial: "Pyntputer",
    throw: "Pledd over fotenden",
    throwMaterial: "Pledd",
  },
  build: (p) => {
    const parts: Part[] = [];
    const mw = p.width;
    const ml = p.length;
    const W = mw + 0.06;
    let hbT = 0.1;
    if (p.headboard === "wood-slats") hbT = 0.04;
    if (p.headboard === "panel") hbT = 0.045;
    if (p.headboard === "none") hbT = 0;
    const D = ml + 0.04 + hbT;
    const zBack = -D / 2;
    const zHead = zBack + hbT + 0.02;
    const zFoot = zHead + ml;
    const mT = 0.22;
    const top = p.height;
    const frameTop = top - mT + 0.07;
    const legH = p.base === "legs" ? p.legHeight : 0;
    const fz = zBack + hbT + (ml + 0.04) / 2;
    const hbMat = or(p.headboardMaterial, p.headboard === "upholstered" ? "linen-beige" : p.frame);

    // Ramme + madrass
    const baseMat = p.base === "box" && p.headboard === "upholstered" ? hbMat : p.frame;
    parts.push(box([W, frameTop - legH, ml + 0.04], baseMat, { at: [0, legH, fz], r: 0.01 }));
    if (p.base === "legs") parts.push(...legs("wood-taper", W, ml + 0.04, legH, p.frame, 0.07).map((l) => group([l], { at: [0, 0, fz] })));
    parts.push(box([mw - 0.01, mT, ml - 0.01], p.mattress, { at: [0, top - mT, zHead + ml / 2], r: 0.05 }));

    // Hodegavl
    const hbY = p.base === "legs" ? Math.max(0, legH - 0.05) : 0;
    const hbH = Math.max(top + 0.1, p.headboardHeight) - hbY;
    if (p.headboard === "upholstered") {
      parts.push(box([W + 0.04, hbH, hbT], hbMat, { at: [0, hbY, zBack + hbT / 2], r: 0.04 }));
    } else if (p.headboard === "panel") {
      parts.push(box([W + 0.02, hbH, hbT], hbMat, { at: [0, hbY, zBack + hbT / 2], r: 0.008 }));
    } else if (p.headboard === "wood-slats") {
      const n = Math.max(4, Math.round(W / 0.075));
      const pitch = W / n;
      rep(n, (i) => parts.push(box([pitch * 0.6, hbH, 0.028], hbMat, { at: [-W / 2 + pitch * (i + 0.5), hbY, zBack + 0.014], r: 0.004 })));
      parts.push(box([W + 0.02, 0.05, hbT], hbMat, { at: [0, hbY + hbH - 0.05, zBack + hbT / 2], r: 0.005 }));
      parts.push(box([W + 0.02, 0.05, hbT], hbMat, { at: [0, frameTop - 0.08, zBack + hbT / 2], r: 0.005 }));
    }

    if (!p.bedding) return parts;
    // Dyne: topp, sidedrapering, fotdrapering og brettet kant
    const dz0 = zHead + 0.5;
    // La stoffet henge utenpå rammen, med klaring også ved fotenden.
    const fold = 0.03;
    const gap = 0.004;
    const foot = zFoot + 0.02 + gap + fold;
    const dl = foot - dz0;
    const dw = W + 2 * (fold + gap);
    const drop = Math.min(0.3, top - 0.12);
    parts.push(box([dw, 0.07, dl], p.duvet, { at: [0, top - 0.01, dz0 + dl / 2], r: 0.03 }));
    for (const s of [-1, 1]) parts.push(box([fold, drop, dl - fold], p.duvet, { at: [s * (dw - fold) / 2, top + 0.025 - drop, dz0 + (dl - fold) / 2], r: 0.012 }));
    parts.push(box([dw, drop, fold], p.duvet, { at: [0, top + 0.025 - drop, foot - fold / 2], r: 0.012 }));
    parts.push(box([dw - 0.01, 0.09, 0.26], p.duvet, { at: [0, top + 0.0, dz0 + 0.1], r: 0.04 }));

    // Puter
    const np = p.pillows > 0 ? Math.round(p.pillows) : mw >= 1.2 ? 2 : 1;
    const pw = Math.min(0.7, (mw - 0.08) / np);
    rep(np, (i) => {
      const x = -mw / 2 + (mw / np) * (i + 0.5);
      if (p.backPillowMaterial) {
        parts.push(
          box([pw, 0.46, 0.16], p.backPillowMaterial, { at: [x, top, zHead + 0.16], rot: [-13, 0, 0], r: 0.079 }),
          box([pw - 0.04, 0.32, 0.16], p.pillowMaterial, { at: [x, top, zHead + 0.36], rot: [-21, 0, 0], r: 0.079 }),
        );
        return;
      }
      parts.push(box([pw - 0.04, 0.14, 0.42], p.pillowMaterial, { at: [x, top - 0.02, zHead + 0.24], rot: [-22, 0, 0], r: 0.06 }));
    });
    if (p.accentPillows) {
      const na = mw >= 1.2 ? 2 : 1;
      rep(na, (i) => {
        const x = na === 1 ? 0 : (i - 0.5) * Math.min(0.55, mw * 0.32);
        parts.push(box([0.45, 0.4, 0.13], p.accentMaterial, { at: [x, top + 0.02, zHead + 0.4], rot: [-18, i === 0 ? 6 : -6, 0], r: 0.06 }));
      });
    }
    if (p.throw) {
      const tz = zFoot - 0.3;
      parts.push(box([dw + 0.04, 0.025, 0.45], p.throwMaterial, { at: [0, top + 0.055, tz], r: 0.01 }));
      for (const s of [-1, 1]) parts.push(box([0.025, drop + 0.02, 0.45], p.throwMaterial, { at: [s * (dw / 2 + 0.0125), top + 0.06 - drop, tz], r: 0.01 }));
    }
    return parts;
  },
});

// ─── Nattbord ─────────────────────────────────────────────────────────────────

export const nightstand = defineProp({
  id: "nightstand",
  name: "Nattbord",
  category: "beds",
  description: "Nattbord med skuff(er) og valgfri åpen hylle under. Kan henges på vegg (base: wall → veggmontert, bruk item.mount).",
  params: {
    width: 0.45,
    depth: 0.38,
    height: 0.5,
    drawers: 1,
    openShelf: true,
    base: "legs" as CabinetBase,
    legs: "wood-taper" as LegStyle,
    baseHeight: 0.16,
    material: "oak" as MaterialRef,
    frontMaterial: "" as MaterialRef,
    handle: "knob" as HandleStyle,
    handleMaterial: "brushed-brass" as MaterialRef,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    height: "Total høyde (m)",
    drawers: "Antall skuffer (0–3)",
    openShelf: "Åpent rom under skuffene",
    base: "legs, plinth eller wall (vegghengt – bakkant i z = 0)",
    legs: "Benstil",
    baseHeight: "Benhøyde (m)",
    material: "Korpus",
    frontMaterial: "Fronter ('' = samme som korpus)",
    handle: "bar, knob, edge, none, handleless",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const b = cabinetBase(p.base, p.legs, p.width, p.depth, p.baseHeight, p.material, p.material);
    const h = p.height - b.y0;
    const nd = Math.max(0, Math.min(3, Math.round(p.drawers)));
    const rows = (p.openShelf ? 1 : 0) + (nd > 0 ? 1 : 0) || 1;
    const dh = Math.min(h, 0.14 * nd + 0.02);
    const weights = p.openShelf && nd > 0 ? [h - dh, dh] : [1];
    const parts = [
      ...b.parts,
      ...cabinetBox({
        w: p.width,
        h,
        d: p.depth,
        y0: b.y0,
        cols: 1,
        rows,
        rowWeights: weights,
        material: p.material,
        frontMaterial: or(p.frontMaterial, p.material),
        handle: p.handle,
        handleMaterial: p.handleMaterial,
        cell: (_c, r) => {
          if (nd === 0) return { kind: "open" };
          if (p.openShelf && r === 0) return { kind: "open" };
          return { kind: "drawer", stack: nd };
        },
      }),
    ];
    if (p.base === "wall") return [group(parts, { at: [0, 0, p.depth / 2] })];
    return parts;
  },
});

// ─── Barneseng ────────────────────────────────────────────────────────────────

export const crib = defineProp({
  id: "crib",
  name: "Barneseng",
  category: "beds",
  description: "Sprinkelseng for baby/småbarn med madrass. Langsiden ligger langs x.",
  params: {
    length: 1.24,
    width: 0.66,
    height: 0.9,
    material: "white-matte" as MaterialRef,
    mattress: "linen-white" as MaterialRef,
    blanket: "linen-beige" as MaterialRef,
  },
  docs: {
    length: "Utvendig lengde (m)",
    width: "Utvendig bredde/dybde (m)",
    height: "Høyde (m)",
    material: "Ramme og sprinkler",
    mattress: "Madrass",
    blanket: "Teppe",
  },
  build: (p) => {
    const parts: Part[] = [];
    const L = p.length;
    const W = p.width;
    const post = 0.045;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) parts.push(box([post, p.height, post], p.material, { at: [x * (L / 2 - post / 2), 0, z * (W / 2 - post / 2)], r: 0.006 }));
    const railY = [0.28, p.height - 0.04];
    for (const y of railY) {
      for (const z of [-1, 1]) parts.push(box([L - 2 * post, 0.04, 0.03], p.material, { at: [0, y, z * (W / 2 - post / 2)], r: 0.005 }));
      for (const x of [-1, 1]) parts.push(box([0.03, 0.04, W - 2 * post], p.material, { at: [x * (L / 2 - post / 2), y, 0], r: 0.005 }));
    }
    const sh = railY[1] - railY[0] - 0.04;
    const pitch = 0.085;
    const nl = Math.floor((L - 2 * post) / pitch);
    const nw = Math.floor((W - 2 * post) / pitch);
    for (const z of [-1, 1]) rep(nl, (i) => parts.push(box([0.022, sh, 0.022], p.material, { at: [-L / 2 + post + pitch * (i + 0.5) + ((L - 2 * post) % pitch) / 2, railY[0] + 0.04, z * (W / 2 - post / 2)] })));
    for (const x of [-1, 1]) rep(nw, (i) => parts.push(box([0.022, sh, 0.022], p.material, { at: [x * (L / 2 - post / 2), railY[0] + 0.04, -W / 2 + post + pitch * (i + 0.5) + ((W - 2 * post) % pitch) / 2] })));
    parts.push(box([L - 2 * post, 0.1, W - 2 * post], p.mattress, { at: [0, railY[0] + 0.02, 0], r: 0.02 }));
    parts.push(box([(L - 2 * post) * 0.5, 0.03, W - 2 * post - 0.02], p.blanket, { at: [(L - 2 * post) * 0.2, railY[0] + 0.12, 0], r: 0.012 }));
    return parts;
  },
});

export default [bed, nightstand, crib];
