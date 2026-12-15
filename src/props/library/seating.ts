import { box, cyl, defineProp, group, lathe, rep, sphere, tube, roundedRect, type Part } from "../engine";
import type { Vec2 } from "../../model/types";
import { arcBand, disc, profileX, rod, slab, thickPath } from "./_kit";
import type { MaterialRef } from "../../model/types";

type Legs = "wood-taper" | "metal-pin" | "block" | "none" | "sled";

/** Ben-sett for møbler. Returnerer deler for fire ben innenfor w × d. */
export function legs(style: Legs, w: number, d: number, h: number, material: MaterialRef, inset = 0.06): Part[] {
  if (style === "none" || h <= 0) return [];
  const xs = [-w / 2 + inset, w / 2 - inset];
  const zs = [-d / 2 + inset, d / 2 - inset];
  if (style === "sled") {
    return xs.map((x) =>
      group([
        box([0.025, 0.025, d - inset], material, { at: [0, 0, 0], r: 0.01 }),
        box([0.025, h, 0.025], material, { at: [0, 0, -d / 2 + inset + 0.02] }),
        box([0.025, h, 0.025], material, { at: [0, 0, d / 2 - inset - 0.02] }),
      ], { at: [x, 0, 0] }),
    );
  }
  const parts: Part[] = [];
  for (const x of xs)
    for (const z of zs) {
      if (style === "wood-taper") parts.push(cyl(0.022, h, material, { rTop: 0.032, at: [x, 0, z], seg: 12 }));
      else if (style === "metal-pin") parts.push(cyl(0.008, h, material, { at: [x, 0, z], seg: 8 }));
      else parts.push(box([0.07, h, 0.07], material, { at: [x, 0, z] }));
    }
  return parts;
}

export const sofa = defineProp({
  id: "sofa",
  name: "Sofa",
  category: "seating",
  description: "Parametrisk sofa: rett, med sjeselong, eller hjørnesofa (L). Løse sete- og ryggputer.",
  params: {
    width: 2.4,
    depth: 0.95,
    seatHeight: 0.42,
    backHeight: 0.78,
    seats: 3,
    arms: "both" as "both" | "left" | "right" | "none",
    armStyle: "square" as "square" | "round" | "slim",
    /** Sjeselong-side (sett forfra), eller none. */
    chaise: "none" as "none" | "left" | "right",
    chaiseLength: 1.6,
    /** Hjørnesofa: lengde på sidedelen (0 = ingen). */
    cornerLength: 0,
    cornerSide: "left" as "left" | "right",
    legs: "wood-taper" as Legs,
    legHeight: 0.1,
    fabric: "boucle-cream" as MaterialRef,
    legMaterial: "oak" as MaterialRef,
    cushions: 2,
    cushionFabric: "" as MaterialRef,
  },
  docs: {
    width: "Total bredde (m)",
    depth: "Dybde på hoveddel",
    seats: "Antall seteputer",
    chaise: "Sjeselong på venstre/høyre side (sett forfra)",
    cornerLength: "Hjørnesofa: lengde på sidedel (m), 0 = rett sofa",
    cushions: "Antall pyntputer",
  },
  build: (p) => {
    const f = p.fabric;
    const cf = p.cushionFabric || f;
    let armW = p.armStyle === "slim" ? 0.08 : 0.2;
    if (p.arms === "none") armW = 0;
    const baseH = p.seatHeight - p.legHeight - 0.14;
    const backT = 0.2;
    const parts: Part[] = [];
    const armR = p.armStyle === "round" ? 0.09 : 0.03;

    // Hoveddel (sett forfra: x = bredde, front = +z)
    const armCount = p.arms === "both" ? 2 : Number(p.arms !== "none");
    const seatW = p.width - armCount * armW;
    const seatX0 = -p.width / 2 + (p.arms === "both" || p.arms === "left" ? armW : 0);
    const y0 = p.legHeight;
    parts.push(box([p.width, baseH, p.depth], f, { at: [0, y0, 0], r: 0.03 }));
    parts.push(box([p.width - 0.02, p.backHeight - p.legHeight, backT], f, { at: [0, y0, -p.depth / 2 + backT / 2], r: 0.04 }));
    if (p.arms === "both" || p.arms === "left")
      parts.push(box([armW, p.seatHeight + 0.18 - p.legHeight, p.depth], f, { at: [-p.width / 2 + armW / 2, y0, 0], r: armR }));
    if (p.arms === "both" || p.arms === "right")
      parts.push(box([armW, p.seatHeight + 0.18 - p.legHeight, p.depth], f, { at: [p.width / 2 - armW / 2, y0, 0], r: armR }));

    // Seteputer + ryggputer
    const n = Math.max(1, p.seats);
    const cw = seatW / n;
    const seatD = p.depth - backT;
    for (let i = 0; i < n; i++) {
      const cx = seatX0 + cw * (i + 0.5);
      parts.push(box([cw - 0.01, 0.15, seatD - 0.02], f, { at: [cx, y0 + baseH, -p.depth / 2 + backT + seatD / 2], r: 0.05 }));
      parts.push(
        box([cw - 0.02, p.backHeight - p.seatHeight - 0.02, 0.16], f, {
          at: [cx, y0 + baseH + 0.14, -p.depth / 2 + backT + 0.06],
          rot: [-8, 0, 0],
          r: 0.06,
        }),
      );
    }

    // Sjeselong
    if (p.chaise !== "none") {
      const side = p.chaise === "left" ? -1 : 1;
      const cwid = Math.min(0.95, seatW / n + 0.1);
      const cx = side * (p.width / 2 - armW - cwid / 2);
      const extra = p.chaiseLength - p.depth;
      parts.push(box([cwid, baseH, extra], f, { at: [cx, y0, p.depth / 2 + extra / 2], r: 0.03 }));
      parts.push(box([cwid - 0.02, 0.15, extra + 0.05], f, { at: [cx, y0 + baseH, p.depth / 2 + extra / 2 - 0.03], r: 0.05 }));
      if (p.arms !== "none")
        parts.push(box([armW, p.seatHeight + 0.18 - p.legHeight, extra], f, { at: [side * (p.width / 2 - armW / 2), y0, p.depth / 2 + extra / 2], r: armR }));
      parts.push(...legs(p.legs, cwid, extra, p.legHeight, p.legMaterial).map((l) => group([l], { at: [cx, 0, p.depth / 2 + extra / 2] })));
    }

    // Hjørnedel (L)
    if (p.cornerLength > 0) {
      const side = p.cornerSide === "left" ? -1 : 1;
      const L = p.cornerLength;
      const cx = side * (p.width / 2 + p.depth / 2);
      const cz = -p.depth / 2 + L / 2;
      parts.push(box([p.depth, baseH, L], f, { at: [cx, y0, cz], r: 0.03 }));
      parts.push(box([backT, p.backHeight - p.legHeight, L], f, { at: [cx + side * (p.depth / 2 - backT / 2), y0, cz], r: 0.04 }));
      parts.push(box([p.depth, p.seatHeight + 0.18 - p.legHeight, armW || 0.2], f, { at: [cx, y0, -p.depth / 2 + L - (armW || 0.2) / 2], r: armR }));
      const m = Math.max(1, Math.round((L - p.depth) / 0.8));
      const segL = (L - p.depth - (armW || 0.2)) / m;
      for (let i = 0; i < m; i++) {
        const z = p.depth / 2 + segL * (i + 0.5);
        parts.push(box([p.depth - backT - 0.02, 0.15, segL - 0.01], f, { at: [cx - side * (backT / 2), y0 + baseH, z], r: 0.05 }));
        parts.push(
          box([0.16, p.backHeight - p.seatHeight - 0.02, segL - 0.02], f, {
            at: [cx + side * (p.depth / 2 - backT - 0.06), y0 + baseH + 0.14, z],
            rot: [0, 0, side * 8],
            r: 0.06,
          }),
        );
      }
      parts.push(...legs(p.legs, p.depth, L, p.legHeight, p.legMaterial).map((l) => group([l], { at: [cx, 0, cz] })));
    }

    parts.push(...legs(p.legs, p.width, p.depth, p.legHeight, p.legMaterial));

    // Pyntputer
    const cushionColors: MaterialRef[] = [cf, "linen-rust", "velvet-green", "linen-beige"];
    rep(p.cushions, (i) => {
      const left = i % 2 === 0;
      const k = Math.floor(i / 2);
      const x = (left ? seatX0 + 0.28 + k * 0.42 : seatX0 + seatW - 0.28 - k * 0.42) as number;
      parts.push(
        box([0.45, 0.42, 0.14], cushionColors[i % cushionColors.length], {
          at: [x, y0 + baseH + 0.14, -p.depth / 2 + backT + 0.2],
          rot: [-14, left ? 12 : -12, 0],
          r: 0.06,
        }),
      );
    });
    return parts;
  },
});


// ─── Lenestol ─────────────────────────────────────────────────────────────────

const ARMCHAIR_BACK = { lounge: 0.8, wingback: 1.08, shell: 0.74 };

export const armchair = defineProp({
  id: "armchair",
  name: "Lenestol",
  category: "seating",
  description: "Lenestol i tre stiler: lounge (lav og dyp), øreklappstol (wingback) og rund skall-/tønnestol.",
  params: {
    style: "lounge" as "lounge" | "wingback" | "shell",
    width: 0.82,
    depth: 0.84,
    seatHeight: 0.42,
    /** 0 = stilens standardhøyde. */
    backHeight: 0,
    fabric: "boucle-sand" as MaterialRef,
    legs: "wood-taper" as Legs,
    legHeight: 0.14,
    legMaterial: "oak" as MaterialRef,
    cushion: true,
    cushionFabric: "linen-rust" as MaterialRef,
  },
  docs: {
    style: "lounge = lav, dyp lenestol; wingback = høy rygg med ører; shell = rund tønnestol (bredde = diameter)",
    width: "Total bredde (m)",
    depth: "Total dybde (m)",
    seatHeight: "Setehøyde over gulv",
    backHeight: "Rygghøyde over gulv (0 = standard for stilen)",
    fabric: "Trekk (materiale)",
    legs: "Benstil: wood-taper, metal-pin, block, sled, none",
    legHeight: "Høyde på ben",
    cushion: "Pyntepute i setet",
    cushionFabric: "Materiale på pyntepute",
  },
  build: (p) => {
    const f = p.fabric;
    const parts: Part[] = [];
    const bh = p.backHeight > 0 ? p.backHeight : ARMCHAIR_BACK[p.style];
    const y0 = p.legHeight;
    const w = p.width;
    const d = p.depth;
    const seatT = 0.12;
    const baseH = Math.max(0.06, p.seatHeight - y0 - seatT);

    if (p.style === "shell") {
      const R = w / 2;
      parts.push(cyl(R - 0.03, baseH, f, { at: [0, y0, 0], seg: 40 }));
      parts.push(cyl(R - 0.09, seatT, f, { at: [0, y0 + baseH, 0.02], seg: 40 }));
      // Rygg (høy) + armlener (lavere) som buede bånd
      parts.push(slab(arcBand(R - 0.03, R - 0.11, 200, 340, 28), bh - y0, y0, f, { bevel: 0.03 }));
      parts.push(slab(arcBand(R - 0.04, R - 0.13, 150, 390, 40), p.seatHeight + 0.18 - y0, y0, f, { bevel: 0.04 }));
      parts.push(...legs(p.legs, w * 0.62, w * 0.62, y0, p.legMaterial, 0.03));
    } else if (p.style === "wingback") {
      const armW = 0.11;
      const backT = 0.14;
      parts.push(box([w - 0.04, baseH, d - 0.04], f, { at: [0, y0, 0.01], r: 0.03 }));
      parts.push(box([w - 0.06, bh - y0, backT], f, { at: [0, y0, -d / 2 + backT / 2], rot: [-5, 0, 0], r: 0.04 }));
      for (const s of [-1, 1]) {
        parts.push(box([armW, p.seatHeight + 0.2 - y0, d - 0.06], f, { at: [s * (w / 2 - armW / 2), y0, 0.02], r: 0.05 }));
        parts.push(
          box([0.09, (bh - p.seatHeight) * 0.78, 0.34], f, {
            at: [s * (w / 2 - 0.08), p.seatHeight + 0.12, -d / 2 + 0.2],
            rot: [-5, s * -14, 0],
            r: 0.04,
          }),
        );
      }
      parts.push(box([w - 2 * armW - 0.02, seatT, d - backT - 0.04], f, { at: [0, y0 + baseH, backT / 2 + 0.01], r: 0.04 }));
      parts.push(...legs(p.legs, w - 0.04, d - 0.04, y0, p.legMaterial, 0.05));
    } else {
      // lounge
      const armW = 0.13;
      const backT = 0.2;
      parts.push(box([w, baseH, d], f, { at: [0, y0, 0], r: 0.03 }));
      parts.push(box([w - 0.02, bh - y0 - 0.02, backT], f, { at: [0, y0, -d / 2 + backT / 2], r: 0.05 }));
      for (const s of [-1, 1]) parts.push(box([armW, p.seatHeight + 0.16 - y0, d], f, { at: [s * (w / 2 - armW / 2), y0, 0], r: 0.05 }));
      parts.push(box([w - 2 * armW - 0.01, seatT + 0.02, d - backT - 0.02], f, { at: [0, y0 + baseH, backT / 2 + 0.01], r: 0.05 }));
      parts.push(
        box([w - 2 * armW - 0.03, bh - p.seatHeight - 0.04, 0.15], f, {
          at: [0, y0 + baseH + seatT, -d / 2 + backT + 0.05],
          rot: [-10, 0, 0],
          r: 0.06,
        }),
      );
      parts.push(...legs(p.legs, w, d, y0, p.legMaterial, 0.06));
    }

    if (p.cushion) {
      const zc = p.style === "shell" ? -0.12 : -d / 2 + 0.3;
      parts.push(box([0.4, 0.36, 0.13], p.cushionFabric, { at: [0, p.seatHeight + 0.02, zc], rot: [-15, 0, 0], r: 0.06 }));
    }
    return parts;
  },
});

// ─── Spisestol ────────────────────────────────────────────────────────────────

type ChairStyle = "wood-spindle" | "upholstered" | "shell" | "cantilever-tube";

const CHAIR_SEAT: Record<ChairStyle, MaterialRef> = {
  "wood-spindle": "",
  upholstered: "linen-beige",
  shell: { color: "#e6e0d4", roughness: 0.45, clearcoat: 0.2 },
  "cantilever-tube": "rattan",
};

export const diningChair = defineProp({
  id: "dining-chair",
  name: "Spisestol",
  category: "seating",
  description: "Spisestol: pinnestol i tre, polstret, skallstol eller frittbærende stålrørstol (cantilever).",
  params: {
    style: "wood-spindle" as ChairStyle,
    width: 0.46,
    depth: 0.5,
    seatHeight: 0.46,
    /** Total høyde (topp av rygg). */
    height: 0.8,
    material: "oak" as MaterialRef,
    /** "" = stilens standard (tre for pinnestol, lin for polstret, lys plast for skall, rotting for cantilever). */
    seatMaterial: "" as MaterialRef,
    metalMaterial: "chrome" as MaterialRef,
    spindles: 5,
  },
  docs: {
    style: "wood-spindle (pinnestol), upholstered (polstret), shell (støpt skall på treben), cantilever-tube (frittbærende stålrør)",
    seatHeight: "Setehøyde (m)",
    height: "Total høyde til topp av rygg (m)",
    material: "Ramme/ben i tre",
    seatMaterial: "Sete/rygg-materiale ('' = stilens standard)",
    metalMaterial: "Stålrør for cantilever",
    spindles: "Antall pinner i ryggen (pinnestol)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const w = p.width;
    const d = p.depth;
    const sh = p.seatHeight;
    const H = Math.max(p.height, sh + 0.2);
    const seatMat = p.seatMaterial === "" ? CHAIR_SEAT[p.style] || p.material : p.seatMaterial;
    const m = p.material;

    if (p.style === "upholstered") {
      const lh = sh - 0.09;
      parts.push(...legs("wood-taper", w - 0.02, d - 0.02, lh, m, 0.04));
      parts.push(box([w, 0.09, d], seatMat, { at: [0, lh, 0], r: 0.025 }));
      parts.push(box([w - 0.02, H - sh + 0.02, 0.07], seatMat, { at: [0, sh - 0.02, -d / 2 + 0.04], rot: [-7, 0, 0], r: 0.03 }));
      return parts;
    }

    if (p.style === "cantilever-tube") {
      const r = 0.011;
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.015);
        parts.push(
          tube(
            [
              [x, H, -d / 2 - 0.03],
              [x, sh + 0.12, -d / 2 + 0.0],
              [x, sh - 0.025, -d / 2 + 0.06],
              [x, sh - 0.025, d / 2 - 0.09],
              [x, sh - 0.07, d / 2 - 0.01],
              [x, sh * 0.5, d / 2 - 0.0],
              [x, 0.06, d / 2 - 0.03],
              [x, r, d / 2 - 0.12],
              [x, r, -d / 2 + 0.06],
            ],
            r,
            p.metalMaterial,
            { seg: 96, radial: 10 },
          ),
        );
      }
      parts.push(rod([-w / 2 + 0.015, r, -d / 2 + 0.07], [w / 2 - 0.015, r, -d / 2 + 0.07], r, p.metalMaterial));
      parts.push(box([w - 0.01, 0.035, d - 0.1], m, { at: [0, sh - 0.015, 0.0], r: 0.008 }));
      parts.push(box([w - 0.05, 0.012, d - 0.15], seatMat, { at: [0, sh + 0.012, 0.0] }));
      const bz = -d / 2 + 0.0;
      parts.push(group([box([w - 0.01, 0.2, 0.03], m, { r: 0.008 }), box([w - 0.05, 0.15, 0.012], seatMat, { at: [0, 0.025, 0.012] })], {
        at: [0, H - 0.24, bz],
        rot: [-10, 0, 0],
      }));
      return parts;
    }

    if (p.style === "shell") {
      const prof: Vec2[] = [
        [d / 2, sh - 0.03],
        [d / 2 - 0.04, sh],
        [d / 2 - 0.14, sh - 0.012],
        [-d / 2 + 0.16, sh - 0.005],
        [-d / 2 + 0.06, sh + 0.04],
        [-d / 2 + 0.01, sh + 0.14],
        [-d / 2 - 0.02, H - 0.12],
        [-d / 2 - 0.035, H],
      ];
      parts.push(profileX(thickPath(prof, 0.014), w, seatMat, { bevel: 0.005 }));
      const ix = w / 2 - 0.09;
      const iz = d / 2 - 0.13;
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        parts.push(rod([x * (ix + 0.04), 0, z * (iz + 0.05)], [x * ix, sh - 0.02, z * iz], 0.014, m, { rTop: 0.018 }));
      }
      parts.push(box([ix * 2 + 0.04, 0.02, iz * 2 + 0.04], m, { at: [0, sh - 0.035, 0], r: 0.005 }));
      return parts;
    }

    // wood-spindle (pinnestol)
    const seatT = 0.035;
    parts.push(slab(roundedRect(w, d, 0.07), seatT, sh - seatT, seatMat, { bevel: 0.006 }));
    const lx = w / 2 - 0.055;
    const lz = d / 2 - 0.06;
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      parts.push(rod([x * (lx + 0.03), 0, z * (lz + 0.035)], [x * lx, sh - seatT, z * lz], 0.015, m, { rTop: 0.019 }));
    }
    for (const x of [-1, 1]) parts.push(rod([x * (lx + 0.017), 0.16, -lz - 0.02], [x * (lx + 0.017), 0.16, lz + 0.02], 0.009, m));
    parts.push(rod([-lx - 0.017, 0.2, 0], [lx + 0.017, 0.2, 0], 0.009, m));
    // Rygg: buet toppstykke + pinner
    const hw = w / 2 - 0.035;
    const zSeat = -d / 2 + 0.04;
    const zRail = (x: number) => zSeat - 0.1 + 0.05 * (x / hw) * (x / hw);
    const railPts = rep(9, (i) => {
      const x = -hw + (2 * hw * i) / 8;
      return [x, H - 0.03, zRail(x)] as [number, number, number];
    });
    parts.push(tube(railPts, 0.02, m, { seg: 48, radial: 12 }));
    const n = Math.max(2, Math.round(p.spindles));
    rep(n, (i) => {
      const x = -hw + (2 * hw * i) / (n - 1);
      const r = i === 0 || i === n - 1 ? 0.012 : 0.0075;
      parts.push(rod([x * 0.95, sh, zSeat], [x, H - 0.03, zRail(x)], r, m, { seg: 8 }));
    });
    return parts;
  },
});

// ─── Krakk / barkrakk ─────────────────────────────────────────────────────────

const stoolParams = {
  height: 0.45,
  diameter: 0.36,
  style: "wood" as "wood" | "metal" | "upholstered",
  backrest: false,
  /** Fotstøtte: auto når høyden > 0.6. */
  footrest: "auto" as "auto" | "yes" | "no",
  material: "oak" as MaterialRef,
  metalMaterial: "black-metal" as MaterialRef,
  seatMaterial: "" as MaterialRef,
};

const stoolDocs = {
  height: "Setehøyde (m). 0.45 = krakk, 0.65 = kjøkkenøy-høyde, 0.75 = barhøyde",
  diameter: "Setediameter (m)",
  style: "wood (treben), metal (stålben), upholstered (polstret sete på stålben)",
  backrest: "Lav ryggstøtte",
  footrest: "Fotring: auto/yes/no",
  material: "Tre (sete/ben)",
  metalMaterial: "Metall-ben",
  seatMaterial: "Setemateriale ('' = auto)",
};

function buildStool(p: typeof stoolParams): Part[] {
  const parts: Part[] = [];
  const h = p.height;
  const R = p.diameter / 2;
  const wood = p.style === "wood";
  const legMat = wood ? p.material : p.metalMaterial;
  let seatMat: MaterialRef = p.seatMaterial;
  if (seatMat === "") seatMat = p.style === "upholstered" ? "leather-cognac" : p.material;
  const seatT = p.style === "upholstered" ? 0.06 : 0.035;
  parts.push(disc(R, seatT, h - seatT, seatMat, p.style === "upholstered" ? 0.02 : 0.008));
  const n = wood ? 4 : 4;
  const rTopLeg = R * 0.62;
  const rFoot = R * 0.95 + h * 0.08;
  const legR = wood ? 0.016 : 0.009;
  const foot = (a: number, r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
  rep(n, (i) => {
    const a = (Math.PI / 2) * i + Math.PI / 4;
    parts.push(rod(foot(a, rFoot, 0), foot(a, rTopLeg, h - seatT), legR, legMat, { rTop: wood ? legR * 1.2 : legR }));
  });
  const fr = p.footrest === "yes" || (p.footrest === "auto" && h > 0.6);
  if (fr || wood) {
    const fy = fr ? Math.max(0.2, h - 0.45) : h * 0.35;
    const k = fy / (h - seatT);
    const rr = rFoot + (rTopLeg - rFoot) * k;
    const ring = rep(4, (i) => foot((Math.PI / 2) * i + Math.PI / 4, rr, fy));
    rep(4, (i) => parts.push(rod(ring[i], ring[(i + 1) % 4], fr ? 0.01 : 0.008, legMat, { seg: 8 })));
  }
  if (p.style === "upholstered") parts.push(cyl(R * 0.7, 0.02, p.metalMaterial, { at: [0, h - seatT - 0.02, 0], seg: 24 }));
  if (p.backrest) {
    const bh = 0.2;
    parts.push(slab(arcBand(R - 0.005, R - 0.035, 215, 325, 20), 0.07, h + bh - 0.07, seatMat, { bevel: 0.006 }));
    for (const a of [235, 305]) {
      const ar = (a * Math.PI) / 180;
      parts.push(rod([Math.cos(ar) * (R - 0.02), h, Math.sin(ar) * (R - 0.02)], [Math.cos(ar) * (R - 0.02), h + bh - 0.06, Math.sin(ar) * (R - 0.02)], 0.009, legMat));
    }
  }
  return parts;
}

export const stool = defineProp({
  id: "stool",
  name: "Krakk",
  category: "seating",
  description: "Rund krakk i tre eller metall. Høyden styrer om det blir lav krakk eller barkrakk (fotring kommer automatisk).",
  params: { ...stoolParams },
  docs: stoolDocs,
  build: buildStool,
});

export const barStool = defineProp({
  id: "bar-stool",
  name: "Barkrakk",
  category: "seating",
  description: "Barkrakk til kjøkkenøy/bardisk. Samme som 'stool', men med barhøyde, fotring og lav rygg som standard.",
  params: { ...stoolParams, height: 0.68, backrest: true, style: "metal" as typeof stoolParams.style, seatMaterial: "oak" as MaterialRef },
  docs: stoolDocs,
  build: buildStool,
});

// ─── Benk ─────────────────────────────────────────────────────────────────────

export const bench = defineProp({
  id: "bench",
  name: "Benk",
  category: "seating",
  description: "Sittebenk: massiv, spileplate eller polstret. Til gang, spisebord eller fotenden av sengen.",
  params: {
    width: 1.4,
    depth: 0.38,
    height: 0.45,
    style: "solid" as "solid" | "slatted" | "upholstered",
    legs: "slab" as "slab" | Legs,
    material: "oak" as MaterialRef,
    legMaterial: "" as MaterialRef,
    fabric: "linen-beige" as MaterialRef,
  },
  docs: {
    width: "Lengde (m)",
    depth: "Dybde (m)",
    height: "Setehøyde (m)",
    style: "solid (massiv plate), slatted (spiler), upholstered (polstret sete)",
    legs: "slab (endevanger), wood-taper, metal-pin, block, sled, none",
    material: "Tre",
    legMaterial: "Ben ('' = samme som material)",
    fabric: "Trekk for polstret benk",
  },
  build: (p) => {
    const parts: Part[] = [];
    const lm = p.legMaterial === "" ? p.material : p.legMaterial;
    const t = 0.04;
    const topY = p.style === "upholstered" ? p.height - 0.08 : p.height;
    const legH = topY - t;
    if (p.style === "slatted") {
      const n = Math.max(3, Math.round(p.depth / 0.07));
      const sw = p.depth / n;
      rep(n, (i) => parts.push(box([p.width, t, sw - 0.012], p.material, { at: [0, legH, -p.depth / 2 + sw * (i + 0.5)], r: 0.006 })));
      for (const x of [-1, 1]) parts.push(box([0.05, 0.04, p.depth - 0.04], p.material, { at: [x * (p.width / 2 - 0.12), legH - 0.04, 0] }));
    } else {
      parts.push(box([p.width, t, p.depth], p.material, { at: [0, legH, 0], r: 0.006 }));
    }
    if (p.style === "upholstered") parts.push(box([p.width - 0.01, 0.085, p.depth - 0.01], p.fabric, { at: [0, topY - 0.005, 0], r: 0.03 }));
    if (p.legs === "slab") {
      for (const x of [-1, 1]) parts.push(box([0.04, legH, p.depth - 0.04], lm, { at: [x * (p.width / 2 - 0.08), 0, 0], r: 0.004 }));
      parts.push(box([p.width - 0.2, 0.06, 0.03], lm, { at: [0, legH - 0.06, 0] }));
    } else {
      parts.push(...legs(p.legs, p.width, p.depth, legH, lm, 0.07));
    }
    return parts;
  },
});

// ─── Puff ─────────────────────────────────────────────────────────────────────

export const pouf = defineProp({
  id: "pouf",
  name: "Puff",
  category: "seating",
  description: "Myk puff/fotskammel, rund eller kvadratisk.",
  params: {
    shape: "round" as "round" | "square",
    width: 0.5,
    height: 0.4,
    fabric: "boucle-cream" as MaterialRef,
  },
  docs: {
    shape: "round eller square",
    width: "Diameter/bredde (m)",
    height: "Høyde (m)",
    fabric: "Trekk",
  },
  build: (p) => {
    const R = p.width / 2;
    const h = p.height;
    if (p.shape === "square") return [box([p.width, h, p.width], p.fabric, { r: Math.min(0.08, h / 3) })];
    const profile: Vec2[] = [
      [0, 0],
      [R - 0.04, 0],
      [R - 0.01, 0.015],
      [R, h * 0.25],
      [R + 0.005, h * 0.55],
      [R - 0.01, h - 0.05],
      [R - 0.05, h - 0.01],
      [R - 0.1, h],
      [0, h],
    ];
    return [lathe(profile, p.fabric, { seg: 40 })];
  },
});

// ─── Kontorstol ───────────────────────────────────────────────────────────────

export const officeChair = defineProp({
  id: "office-chair",
  name: "Kontorstol",
  category: "seating",
  description: "Kontorstol med femarmet fot på hjul, gassløft, polstret sete og rygg, valgfrie armlener.",
  params: {
    seatHeight: 0.47,
    backHeight: 0.6,
    arms: true,
    fabric: "wool-charcoal" as MaterialRef,
    frameMaterial: "black-matte" as MaterialRef,
    baseMaterial: "aluminium" as MaterialRef,
  },
  docs: {
    seatHeight: "Setehøyde (m)",
    backHeight: "Ryggens høyde over setet (m)",
    arms: "Armlener",
    fabric: "Trekk på sete/rygg",
    frameMaterial: "Plast/ramme",
    baseMaterial: "Fot (stjerne)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const sh = p.seatHeight;
    const R = 0.32;
    rep(5, (i) => {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const ex = Math.cos(a) * R;
      const ez = Math.sin(a) * R;
      parts.push(rod([0, 0.1, 0], [ex, 0.065, ez], 0.017, p.baseMaterial, { rTop: 0.012, seg: 8 }));
      parts.push(sphere(0.026, p.frameMaterial, { at: [ex, 0.028, ez], seg: 12 }));
    });
    parts.push(cyl(0.04, 0.07, p.baseMaterial, { at: [0, 0.06, 0], rTop: 0.03, seg: 16 }));
    parts.push(cyl(0.024, sh - 0.2, p.frameMaterial, { at: [0, 0.13, 0], seg: 12 }));
    parts.push(box([0.24, 0.05, 0.24], p.frameMaterial, { at: [0, sh - 0.12, 0], r: 0.01 }));
    parts.push(box([0.5, 0.075, 0.48], p.fabric, { at: [0, sh - 0.075, 0.02], r: 0.03 }));
    parts.push(box([0.06, 0.04, 0.3], p.frameMaterial, { at: [0, sh - 0.1, -0.2], r: 0.01 }));
    parts.push(box([0.06, 0.24, 0.035], p.frameMaterial, { at: [0, sh - 0.12, -0.26], rot: [-8, 0, 0], r: 0.01 }));
    parts.push(box([0.46, p.backHeight, 0.06], p.fabric, { at: [0, sh + 0.06, -0.24], rot: [-10, 0, 0], r: 0.03 }));
    if (p.arms) {
      for (const s of [-1, 1]) {
        parts.push(box([0.03, 0.22, 0.05], p.frameMaterial, { at: [s * 0.24, sh - 0.06, -0.02], r: 0.008 }));
        parts.push(box([0.07, 0.03, 0.24], p.frameMaterial, { at: [s * 0.24, sh + 0.16, 0.0], r: 0.012 }));
      }
    }
    return parts;
  },
});

// ─── Daybed ───────────────────────────────────────────────────────────────────

export const daybed = defineProp({
  id: "daybed",
  name: "Daybed",
  category: "seating",
  description: "Daybed/sovebenk med treramme, madrass og bolsterputer. Valgfri rygg eller gavler i begge ender.",
  params: {
    width: 2.0,
    depth: 0.85,
    height: 0.42,
    back: "none" as "none" | "back" | "ends",
    material: "oak" as MaterialRef,
    fabric: "linen-beige" as MaterialRef,
    bolsterFabric: "velvet-rust" as MaterialRef,
    bolsters: true,
    legHeight: 0.15,
  },
  docs: {
    width: "Lengde (m) langs x",
    depth: "Dybde (m)",
    height: "Høyde til topp av madrass",
    back: "none (åpen), back (rygg langs baksiden), ends (gavler i begge ender)",
    material: "Ramme",
    fabric: "Madrasstrekk",
    bolsterFabric: "Bolsterputer",
    bolsters: "Rull-puter i endene",
    legHeight: "Benhøyde",
  },
  build: (p) => {
    const parts: Part[] = [];
    const w = p.width;
    const d = p.depth;
    const mT = 0.14;
    const frameY = p.legHeight;
    const frameH = Math.max(0.06, p.height - mT - frameY + 0.04);
    parts.push(box([w, frameH, d], p.material, { at: [0, frameY, 0], r: 0.006 }));
    parts.push(box([w - 0.04, mT, d - 0.04], p.fabric, { at: [0, frameY + frameH - 0.04, 0], r: 0.04 }));
    parts.push(...legs("wood-taper", w, d, frameY, p.material, 0.06));
    const top = frameY + frameH - 0.04 + mT;
    if (p.back === "back") {
      parts.push(box([w, 0.38, 0.05], p.material, { at: [0, frameY + frameH, -d / 2 + 0.025], r: 0.006 }));
      rep(2, (i) =>
        parts.push(box([w / 2 - 0.08, 0.36, 0.14], p.fabric, { at: [(i - 0.5) * (w / 2), top - 0.01, -d / 2 + 0.12], rot: [-10, 0, 0], r: 0.06 })),
      );
    }
    if (p.back === "ends") {
      for (const s of [-1, 1]) parts.push(box([0.05, p.height + 0.22 - frameY, d], p.material, { at: [s * (w / 2 - 0.025), frameY, 0], r: 0.006 }));
    }
    if (p.bolsters) {
      for (const s of [-1, 1]) {
        parts.push(cyl(0.1, d - 0.12, p.bolsterFabric, { at: [s * (w / 2 - 0.17), top + 0.09, -(d - 0.12) / 2], rot: [90, 0, 0], seg: 24 }));
      }
    }
    return parts;
  },
});

export default [sofa, armchair, diningChair, stool, barStool, bench, pouf, officeChair, daybed];
