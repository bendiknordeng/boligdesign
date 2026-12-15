/**
 * Utemøbler og hage: solsenger, loungesofa, spisegruppe, parasoll, pergola, grill, bålpanne,
 * badestamp/spa, utedusj, utebelysning, levegg og benk med plantekasser.
 * Alle står på bakken (origo = midt på fotavtrykket, front = +z).
 */
import { box, cyl, defineProp, group, lathe, light, rep, seeded, sphere, tube, type Part } from "../engine";
import type { MaterialRef, Vec2, Vec3 } from "../../model/types";
import { SPECIES, dirOf, leafAt, plantParts, rod, type Species } from "./plants";
import { fire } from "./structure";

const GLOW: MaterialRef = "lamp-glow";
const OUT_FABRIC: MaterialRef = { base: "linen-beige", color: "#e4dccb" };
const ROPE: MaterialRef = { base: "rattan", color: "#cdbd9f", color2: "#9c8b6c", textureScale: 0.06 };

/** Dobbeltsidig rotasjonsskall (parasolltak, skjermer). */
function shell(profile: Vec2[], outer: MaterialRef, inner: MaterialRef, seg: number, o: { at?: Vec3; rot?: Vec3 } = {}): Part {
  const back = [...profile].reverse().map(([r, y]) => [r, y - 0.004] as Vec2);
  return group([lathe(profile, outer, { seg }), lathe(back, inner, { seg })], o);
}

/** Spiler langs x innenfor w × d (sete/bordplate). */
function slatsX(w: number, d: number, y: number, t: number, material: MaterialRef, pitch = 0.07, gap = 0.008): Part[] {
  const n = Math.max(2, Math.round(d / pitch));
  const sd = d / n - gap;
  return rep(n, (i) => box([w, t, sd], material, { at: [0, y, -d / 2 + (d / n) * (i + 0.5)], r: 0.003 }));
}

// ─── Stol (brukes også av spisebordet) ─────────────────────────────────────────

type ChairStyle = "teak" | "rope" | "bistro";

function chairParts(style: ChairStyle, frame: MaterialRef, cushion: MaterialRef | "", arms: boolean): Part[] {
  const W = style === "bistro" ? 0.44 : 0.56;
  const D = style === "bistro" ? 0.46 : 0.56;
  const sh = 0.45;
  const parts: Part[] = [];
  if (style === "bistro") {
    const m = frame;
    for (const sx of [-1, 1]) {
      parts.push(rod([sx * 0.19, 0, 0.2], [sx * 0.2, sh, -0.05], 0.009, 0.009, m, 8));
      parts.push(rod([sx * 0.19, 0, -0.2], [sx * 0.2, 0.85, -0.22], 0.009, 0.009, m, 8));
    }
    parts.push(...slatsX(W, D - 0.06, sh, 0.012, m, 0.05, 0.01).map((s) => group([s], { at: [0, 0, 0.02] })));
    parts.push(box([W - 0.02, 0.14, 0.012], m, { at: [0, 0.68, -0.22], rot: [-6, 0, 0], r: 0.004 }));
    return parts;
  }
  const legW = 0.045;
  for (const sx of [-1, 1]) {
    parts.push(box([legW, sh - 0.03, legW], frame, { at: [sx * (W / 2 - legW / 2), 0, D / 2 - legW / 2], r: 0.006 }));
    parts.push(group([box([legW, 0.86, legW], frame, { r: 0.006 })], { at: [sx * (W / 2 - legW / 2), 0, -D / 2 + legW / 2], rot: [-6, 0, 0] }));
    parts.push(box([legW * 0.8, 0.05, D], frame, { at: [sx * (W / 2 - legW / 2), sh - 0.08, 0] }));
    if (arms) parts.push(box([0.06, 0.025, D + 0.02], frame, { at: [sx * (W / 2 - 0.02), 0.66, 0.01], r: 0.008 }));
    if (arms) parts.push(box([legW * 0.8, 0.66 - sh + 0.03, legW * 0.8], frame, { at: [sx * (W / 2 - legW / 2), sh - 0.03, D / 2 - legW / 2] }));
  }
  if (style === "rope") {
    parts.push(box([W - 0.08, 0.02, D - 0.06], ROPE, { at: [0, sh - 0.04, 0.01] }));
    parts.push(group([box([W - 0.08, 0.36, 0.02], ROPE)], { at: [0, sh + 0.02, -D / 2 + 0.05], rot: [-10, 0, 0] }));
  } else {
    parts.push(...slatsX(W - legW * 2, D - 0.04, sh - 0.03, 0.02, frame, 0.07));
    rep(3, (i) => parts.push(group([box([W - legW * 2, 0.07, 0.02], frame, { at: [0, 0.2 + i * 0.1, 0], r: 0.004 })], { at: [0, sh - 0.05, -D / 2 + 0.06], rot: [-8, 0, 0] })));
  }
  if (cushion) parts.push(box([W - 0.1, 0.05, D - 0.1], cushion, { at: [0, sh - 0.01, 0.02], r: 0.02 }));
  return parts;
}

export const outdoorChair = defineProp({
  id: "outdoor-chair",
  name: "Utestol",
  category: "outdoor",
  description: "Utestol til spisegruppe: teak med spiler, tauflettet sete/rygg, eller sammenleggbar bistrostol i metall.",
  params: { style: "teak" as ChairStyle, frame: "teak" as MaterialRef, cushion: OUT_FABRIC as MaterialRef | "", arms: true },
  docs: { style: "teak | rope (tauflett) | bistro (metall)", frame: "Rammemateriale: teak, black-metal, anthracite-alu, white-metal …", cushion: "Setepute (stoff) eller tom streng for ingen", arms: "Armlener (teak/rope)" },
  build: (p) => chairParts(p.style, p.style === "bistro" && p.frame === "teak" ? "sage-lacquer" : p.frame, p.cushion, p.arms),
});

export const outdoorDiningTable = defineProp({
  id: "outdoor-dining-table",
  name: "Utebord",
  category: "outdoor",
  description: "Spisebord for terrasse/hage med spileplate. `chairs` > 0 plasserer stoler rundt bordet automatisk (langs langsidene, deretter kortendene).",
  params: {
    length: 2,
    width: 0.9,
    height: 0.74,
    shape: "rect" as "rect" | "round",
    material: "teak" as MaterialRef,
    legs: "block" as "block" | "metal",
    legMaterial: "black-metal" as MaterialRef,
    chairs: 0,
    chairStyle: "teak" as ChairStyle,
    chairFrame: "teak" as MaterialRef,
    cushion: OUT_FABRIC as MaterialRef | "",
  },
  docs: {
    length: "Lengde langs x (m). Rund: diameter",
    width: "Bredde langs z (m)",
    shape: "rect | round",
    material: "Bordplate/ben: teak, oak, decking-grey …",
    legs: "block (tre) | metal (slanke metallben)",
    chairs: "Antall stoler rundt bordet (0 = ingen – plasser outdoor-chair separat)",
    chairStyle: "teak | rope | bistro",
    cushion: "Setepute på stolene (tom streng = ingen)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const H = p.height;
    const L = p.length;
    const W = p.shape === "round" ? p.length : p.width;
    const t = 0.03;
    const lm = p.legs === "metal" ? p.legMaterial : p.material;
    if (p.shape === "round") {
      const n = Math.round(L / 0.08);
      rep(n, (i) => {
        const z = -L / 2 + (L / n) * (i + 0.5);
        const half = Math.sqrt(Math.max(0, (L / 2) ** 2 - z * z));
        parts.push(box([half * 2, t, L / n - 0.008], p.material, { at: [0, H - t, z], r: 0.003 }));
      });
      parts.push(cyl(L * 0.4, 0.05, p.material, { at: [0, H - t - 0.05, 0], seg: 32 }));
      rep(4, (i) => {
        const d = dirOf(i * 90 + 45, 90);
        parts.push(rod([d[0] * L * 0.3, 0, d[2] * L * 0.3], [d[0] * 0.08, H - 0.08, d[2] * 0.08], 0.025, 0.02, lm, 8));
      });
    } else {
      parts.push(...slatsX(L, W, H - t, t, p.material, 0.09));
      parts.push(box([L - 0.1, 0.07, 0.04], p.material, { at: [0, H - t - 0.07, W / 2 - 0.08] }));
      parts.push(box([L - 0.1, 0.07, 0.04], p.material, { at: [0, H - t - 0.07, -W / 2 + 0.08] }));
      const lw = p.legs === "metal" ? 0.035 : 0.07;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([lw, H - t, lw], lm, { at: [sx * (L / 2 - 0.1), 0, sz * (W / 2 - 0.1)], r: 0.005 }));
    }
    const n = Math.max(0, Math.round(p.chairs));
    if (n > 0) {
      const chair = chairParts(p.chairStyle, p.chairStyle === "bistro" && p.chairFrame === "teak" ? "sage-lacquer" : p.chairFrame, p.cushion, p.chairStyle !== "bistro");
      const spots: { x: number; z: number; rot: number }[] = [];
      if (p.shape === "round") {
        rep(n, (i) => {
          const a = (i / n) * 360;
          const d = dirOf(a, 90);
          spots.push({ x: d[0] * (L / 2 + 0.25), z: d[2] * (L / 2 + 0.25), rot: a + 180 });
        });
      } else {
        const ends = n > 4 && n % 2 === 0 && L / ((n - 2) / 2) < 0.55 ? 2 : 0;
        const sides = n - ends;
        const perSide = Math.ceil(sides / 2);
        for (let i = 0; i < sides; i++) {
          const side = i < perSide ? 1 : -1;
          const k = i < perSide ? i : i - perSide;
          const m = i < perSide ? perSide : sides - perSide;
          const x = -L / 2 + (L * (k + 0.5)) / m;
          spots.push({ x, z: side * (W / 2 + 0.22), rot: side > 0 ? 180 : 0 });
        }
        if (ends) spots.push({ x: L / 2 + 0.25, z: 0, rot: 270 }, { x: -L / 2 - 0.25, z: 0, rot: 90 });
      }
      for (const s of spots) parts.push(group(chair, { at: [s.x, 0, s.z], rot: [0, s.rot, 0] }));
    }
    return parts;
  },
});

export const loungeChair = defineProp({
  id: "lounge-chair",
  name: "Solseng",
  category: "outdoor",
  description: "Solseng/dekkstol med justerbar rygg (hodeenden mot -z, fotenden mot +z) og hjul ved hodeenden.",
  params: { length: 1.95, width: 0.68, height: 0.32, backAngle: 40, material: "teak" as MaterialRef, cushion: OUT_FABRIC as MaterialRef | "", towel: false },
  docs: { length: "Lengde (m)", width: "Bredde (m)", height: "Høyde til liggeflaten (m)", backAngle: "Ryggvinkel i grader (0 = flat)", material: "teak, white-metal, anthracite-alu …", cushion: "Madrass (stoff) eller tom streng", towel: "Håndkle over ryggen" },
  build: (p) => {
    const parts: Part[] = [];
    const L = p.length;
    const W = p.width;
    const H = p.height;
    const m = p.material;
    for (const s of [-1, 1]) parts.push(box([0.04, 0.1, L], m, { at: [s * (W / 2 - 0.02), H - 0.1, 0], r: 0.006 }));
    for (const sz of [-1, 1]) parts.push(box([W, 0.05, 0.04], m, { at: [0, H - 0.08, sz * (L / 2 - 0.02)] }));
    for (const s of [-1, 1]) {
      parts.push(box([0.05, H - 0.1, 0.05], m, { at: [s * (W / 2 - 0.03), 0, L / 2 - 0.1] }));
      parts.push(cyl(0.07, 0.03, "black-matte", { at: [s * (W / 2 + 0.005), 0.07, -L / 2 + 0.12], rot: [0, 0, 90], seg: 16 }));
      parts.push(box([0.05, H - 0.14, 0.05], m, { at: [s * (W / 2 - 0.03), 0.07, -L / 2 + 0.12] }));
    }
    const backL = 0.7;
    const hinge = -L / 2 + backL;
    const flatL = L - backL;
    parts.push(group(slatsX(W - 0.1, flatL - 0.02, -0.02, 0.02, m, 0.07), { at: [0, H, hinge + flatL / 2] }));
    const back: Part[] = slatsX(W - 0.1, backL - 0.02, -0.02, 0.02, m, 0.07).map((s) => group([s], { at: [0, 0, -backL / 2] }));
    if (p.cushion) {
      parts.push(box([W - 0.08, 0.06, flatL - 0.02], p.cushion, { at: [0, H, hinge + flatL / 2], r: 0.025 }));
      back.push(box([W - 0.08, 0.06, backL - 0.02], p.cushion, { at: [0, 0, -backL / 2], r: 0.025 }));
    }
    if (p.towel) back.push(box([W * 0.6, 0.01, backL * 0.95], { base: "linen-white", color: "#e9eef0" }, { at: [0, 0.06, -backL / 2], r: 0.004 }));
    parts.push(group(back, { at: [0, H, hinge], rot: [p.backAngle, 0, 0] }));
    if (p.backAngle > 5) {
      const a = (p.backAngle * Math.PI) / 180;
      parts.push(rod([0, H - 0.06, hinge - 0.15], [0, H + Math.sin(a) * backL * 0.6 - 0.02, hinge - Math.cos(a) * backL * 0.6], 0.012, 0.012, m, 6));
    }
    return parts;
  },
});

type SofaStyle = "teak" | "rope" | "alu";

export const outdoorSofa = defineProp({
  id: "outdoor-sofa",
  name: "Loungesofa (ute)",
  category: "outdoor",
  description: "Modulær utesofa med tykke puter. modules = antall seter langs x; corner gir en L-del på venstre/høyre side som strekker seg fremover (+z).",
  params: {
    modules: 3,
    corner: "none" as "none" | "left" | "right",
    cornerModules: 2,
    style: "teak" as SofaStyle,
    frame: "" as MaterialRef,
    cushion: OUT_FABRIC as MaterialRef,
    accentCushions: 2,
    accent: "linen-rust" as MaterialRef,
  },
  docs: {
    modules: "Antall setemoduler langs ryggen",
    corner: "Hjørnedel: none | left | right (sett forfra)",
    cornerModules: "Antall moduler i hjørnedelen",
    style: "teak (spileramme) | rope (tauflett) | alu (aluramme)",
    frame: "Rammemateriale. Tom = stilens standard",
    cushion: "Putetrekk",
    accentCushions: "Pyntepute-antall",
    accent: "Pyntepute-stoff",
  },
  build: (p) => {
    const mw = 0.8;
    const D = 0.85;
    const sh = 0.4;
    const n = Math.max(1, Math.round(p.modules));
    let frame: MaterialRef = p.frame || "teak";
    if (!p.frame && p.style === "rope") frame = ROPE;
    if (!p.frame && p.style === "alu") frame = "anthracite-alu";
    const W = n * mw;
    const module = (withArmL: boolean, withArmR: boolean): Part[] => {
      const parts: Part[] = [];
      parts.push(box([mw, 0.2, D], frame, { at: [0, 0.06, 0], r: 0.01 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([0.05, 0.06, 0.05], p.style === "teak" ? frame : "black-matte", { at: [sx * (mw / 2 - 0.04), 0, sz * (D / 2 - 0.04)] }));
      parts.push(box([mw, 0.42, 0.08], frame, { at: [0, 0.06, -D / 2 + 0.04], r: 0.01 }));
      parts.push(box([mw - 0.02, 0.15, D - 0.12], p.cushion, { at: [0, 0.26, 0.04], r: 0.05 }));
      parts.push(group([box([mw - 0.04, 0.42, 0.16], p.cushion, { r: 0.06 })], { at: [0, sh - 0.02, -D / 2 + 0.16], rot: [-10, 0, 0] }));
      for (const [on, s] of [
        [withArmL, -1],
        [withArmR, 1],
      ] as [boolean, number][]) {
        if (on) parts.push(box([0.09, 0.58, D], frame, { at: [s * (mw / 2 + 0.045), 0.0, 0], r: 0.015 }));
      }
      return parts;
    };
    const parts: Part[] = [];
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + mw * (i + 0.5);
      const armL = i === 0 && p.corner !== "left";
      const armR = i === n - 1 && p.corner !== "right";
      parts.push(group(module(armL, armR), { at: [x, 0, 0] }));
    }
    if (p.corner !== "none") {
      const s = p.corner === "left" ? -1 : 1;
      const cm = Math.max(1, Math.round(p.cornerModules));
      // hjørnemodul (uten rygg foran) + moduler som vender innover
      parts.push(group(module(false, false), { at: [s * (W / 2 + D / 2), 0, -D / 2 + mw / 2], rot: [0, -s * 90, 0] }));
      parts.push(box([D, 0.42, 0.08], frame, { at: [s * (W / 2 + D / 2), 0.06, -D / 2 + 0.04], r: 0.01 }));
      parts.push(group([box([D - 0.2, 0.42, 0.16], p.cushion, { r: 0.06 })], { at: [s * (W / 2 + D / 2 - 0.08), sh - 0.02, -D / 2 + 0.16], rot: [-10, 0, 0] }));
      for (let i = 0; i < cm; i++) {
        const last = i === cm - 1;
        parts.push(group(module(s < 0 ? false : last, s < 0 ? last : false), { at: [s * (W / 2 + D / 2), 0, -D / 2 + mw * (i + 1.5)], rot: [0, -s * 90, 0] }));
      }
    }
    const k = Math.max(0, Math.round(p.accentCushions));
    rep(k, (i) => {
      const left = i % 2 === 0;
      const x = left ? -W / 2 + 0.3 + Math.floor(i / 2) * 0.4 : W / 2 - 0.3 - Math.floor(i / 2) * 0.4;
      parts.push(box([0.45, 0.42, 0.13], i % 4 < 2 ? p.accent : p.cushion, { at: [x, 0.38, -D / 2 + 0.28], rot: [-14, left ? 10 : -10, 0], r: 0.06 }));
    });
    return parts;
  },
});

export const parasol = defineProp({
  id: "parasol",
  name: "Parasoll",
  category: "outdoor",
  description: "Oppslått parasoll, rund eller kvadratisk. center = midtstang; cantilever = hengeparasoll med stang på siden (−x) og arm over. Origo = under midten av duken.",
  params: {
    shape: "round" as "round" | "square",
    size: 3,
    height: 2.5,
    style: "center" as "center" | "cantilever",
    canopy: { base: "linen-beige", color: "#e8e0cf" } as MaterialRef,
    pole: "teak" as MaterialRef,
    base: "stone-grey" as MaterialRef,
  },
  docs: {
    shape: "round | square",
    size: "Diameter (rund) eller sidelengde (kvadratisk), m",
    height: "Høyde til toppen av duken (m)",
    style: "center (midtstang, typisk i bordet) | cantilever (hengeparasoll med stang ved siden)",
    canopy: "Dukmateriale/farge",
    pole: "Stang: teak, aluminium, black-metal …",
    base: "Fot",
  },
  build: (p) => {
    const parts: Part[] = [];
    const square = p.shape === "square";
    const R = square ? (p.size / 2) * Math.SQRT2 : p.size / 2;
    const ch = p.size * 0.12;
    const top = p.height;
    const y0 = top - ch;
    const seg = square ? 4 : 8;
    const rotY = square ? 45 : 22.5;
    const prof: Vec2[] = [
      [R, 0],
      [R * 0.98, ch * 0.08],
      [R * 0.5, ch * 0.7],
      [0.05, ch],
      [0, ch + 0.01],
    ];
    parts.push(shell(prof, p.canopy, p.canopy, seg, { at: [0, y0, 0], rot: [0, rotY, 0] }));
    // Spiler under duken
    rep(seg, (i) => {
      const a = rotY + (i * 360) / seg + 90;
      const d = dirOf(a, 90);
      const tip: Vec3 = [d[0] * R * 0.97, y0 - 0.01, d[2] * R * 0.97];
      parts.push(rod([0, top - 0.02, 0], tip, 0.006, 0.005, "white-metal", 5));
      parts.push(rod([0, top - ch - 0.5, 0], [d[0] * R * 0.45, y0 + ch * 0.35, d[2] * R * 0.45], 0.005, 0.005, "white-metal", 5));
    });
    parts.push(cyl(0.03, 0.12, p.pole, { at: [0, top, 0], seg: 12 }));
    if (p.style === "cantilever") {
      const px = -R * 0.95 - 0.1;
      parts.push(cyl(0.04, top + 0.2, p.pole, { at: [px, 0, 0], seg: 14 }));
      parts.push(tube([[px, top + 0.15, 0], [px * 0.5, top + 0.35, 0], [0, top + 0.12, 0]], 0.03, p.pole, { radial: 10, seg: 24 }));
      parts.push(box([1.0, 0.06, 0.12], p.base, { at: [px, 0, 0] }));
      parts.push(box([0.12, 0.06, 1.0], p.base, { at: [px, 0, 0] }));
    } else {
      parts.push(cyl(0.022, top, p.pole, { seg: 12 }));
      parts.push(cyl(0.035, 0.04, "steel", { at: [0, top - ch - 0.5, 0], seg: 12 }));
      parts.push(cyl(0.25, 0.08, p.base, { seg: 28 }));
    }
    return parts;
  },
});

export const pergola = defineProp({
  id: "pergola",
  name: "Pergola",
  category: "outdoor",
  description: "Frittstående pergola med stolper, bjelker og takspiler (eller glasstak/seilduk). Valgfrie klatreplanter på stolpene og over taket.",
  params: {
    width: 3.6,
    depth: 3,
    height: 2.5,
    material: "black-wood" as MaterialRef,
    roof: "slats" as "slats" | "glass" | "fabric" | "open",
    slatSpacing: 0.25,
    climbingPlants: false,
    leafMaterial: "leaf" as MaterialRef,
    flowers: false,
    fabric: { base: "linen-white", color: "#efe9dd" } as MaterialRef,
    seed: 1,
  },
  docs: {
    width: "Bredde langs x (m)",
    depth: "Dybde langs z (m)",
    height: "Høyde til underkant bjelker (m)",
    material: "Tre/metall: black-wood, oak, teak, pine, black-metal …",
    roof: "slats (spiler) | glass (glasstak) | fabric (seilduk mellom spilene) | open (kun bjelker)",
    slatSpacing: "Avstand mellom takspilene (m)",
    climbingPlants: "Klatreplanter (vin/klematis) opp stolpene og over taket",
    leafMaterial: "Bladmateriale på klatreplantene",
    flowers: "Blomster på klatreplantene (f.eks. blåregn)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const W = p.width;
    const D = p.depth;
    const H = p.height;
    const m = p.material;
    const ps = 0.12;
    const postsX = W > 4 ? [-W / 2 + ps / 2, 0, W / 2 - ps / 2] : [-W / 2 + ps / 2, W / 2 - ps / 2];
    const zs = [-D / 2 + ps / 2, D / 2 - ps / 2];
    for (const x of postsX) for (const z of zs) {
      parts.push(box([ps, H, ps], m, { at: [x, 0, z], r: 0.006 }));
      parts.push(box([0.2, 0.02, 0.2], "concrete", { at: [x, 0, z] }));
    }
    const bh = 0.2;
    for (const z of zs) parts.push(box([W + 0.3, bh, 0.06], m, { at: [0, H, z], r: 0.004 }));
    for (const x of postsX) parts.push(box([0.06, bh, D + 0.3], m, { at: [x, H, 0], r: 0.004 }));
    const topY = H + bh;
    if (p.roof !== "open") {
      const n = Math.max(2, Math.round(W / p.slatSpacing));
      rep(n + 1, (i) => parts.push(box([0.045, 0.12, D + 0.4], m, { at: [-W / 2 + (W * i) / n, topY, 0], r: 0.004 })));
      if (p.roof === "glass") parts.push(box([W + 0.1, 0.012, D + 0.3], "glass", { at: [0, topY + 0.12, 0], noShadow: true }));
      if (p.roof === "fabric") {
        rep(Math.ceil(n / 2), (i) => {
          const x0 = -W / 2 + (W * (i * 2)) / n;
          const pts: Vec3[] = rep(7, (k) => [x0 + ((W / n) * 2 * k) / 6, topY - 0.06 * Math.sin((k / 6) * Math.PI), 0] as Vec3);
          parts.push(group(pts.slice(0, -1).map((pt, k) => box([(W / n) * 2 / 6 + 0.01, 0.004, D + 0.2], p.fabric, { at: [(pt[0] + pts[k + 1][0]) / 2, (pt[1] + pts[k + 1][1]) / 2, 0] }))));
        });
      }
    }
    if (p.climbingPlants) {
      const rng = seeded(`pergola:${p.seed}`);
      const stem: MaterialRef = { base: "bark", color: "#5b4a3a" };
      const flower: MaterialRef = { base: "flower", color: "#a796d6" };
      const climbPosts: Vec3[] = [[postsX[0], 0, zs[1]], [postsX[postsX.length - 1], 0, zs[1]]];
      for (const c of climbPosts) {
        const path: Vec3[] = rep(10, (k) => {
          const a = k * 1.4;
          return [c[0] + Math.cos(a) * 0.08, (k / 9) * (topY + 0.05), c[2] + Math.sin(a) * 0.08] as Vec3;
        });
        parts.push(tube(path, 0.012, stem, { radial: 5, seg: 60 }));
        rep(22, (k) => {
          const pt = path[Math.min(9, 2 + Math.floor((k / 22) * 8))];
          parts.push(leafAt([pt[0] + rng.range(-0.08, 0.08), pt[1] + rng.range(-0.1, 0.1), pt[2] + rng.range(-0.08, 0.08)], rng.range(0, 360), rng.range(50, 120), 0.12, 0.11, p.leafMaterial, { shape: "heart", bend: 0.3 }));
        });
      }
      // Ranker over taket langs bakre og fremre bjelke + hengende klaser
      for (const z of zs) {
        rep(40, () => {
          const x = rng.range(-W / 2, W / 2);
          const zz = z + rng.range(-0.3, 0.3);
          parts.push(leafAt([x, topY + 0.1, zz], rng.range(0, 360), rng.range(40, 150), 0.13, 0.12, p.leafMaterial, { shape: "heart", bend: 0.4 }));
        });
        if (p.flowers) {
          rep(8, () => {
            const x = rng.range(-W / 2 + 0.2, W / 2 - 0.2);
            parts.push(sphere(0.04, flower, { at: [x, topY - 0.15, z + rng.range(-0.1, 0.1)], scale: [1, 3, 1], seg: 8 }));
          });
        }
      }
    }
    return parts;
  },
});

export const bbq = defineProp({
  id: "bbq",
  name: "Grill",
  category: "outdoor",
  description: "Grill: kulegrill på tre ben, eller gassgrill på vogn med lokk og sidebrett.",
  params: { style: "kettle" as "kettle" | "gas", material: "black-matte" as MaterialRef, open: false },
  docs: { style: "kettle (kulegrill) | gas (gassgrill)", material: "Farge på grillen: black-matte, steel, { base: 'black-lacquer', color: '#7a2a24' } …", open: "Lokket åpent (viser rist)" },
  build: (p) => {
    const parts: Part[] = [];
    const m = p.material;
    if (p.style === "gas") {
      const W = 0.65;
      parts.push(box([W, 0.75, 0.5], m, { at: [0, 0.1, 0], r: 0.01 }));
      rep(4, (i) => parts.push(cyl(0.05, 0.03, "black-matte", { at: [(i % 2 ? 1 : -1) * (W / 2 - 0.06), 0.05, (i < 2 ? 1 : -1) * 0.2], rot: [0, 0, 90], seg: 14 })));
      for (const s of [-1, 1]) parts.push(box([0.35, 0.025, 0.45], "steel", { at: [s * (W / 2 + 0.175), 0.83, 0], r: 0.004 }));
      parts.push(box([W, 0.12, 0.5], "steel", { at: [0, 0.85, 0], r: 0.006 }));
      rep(4, (i) => parts.push(cyl(0.018, 0.02, "black-matte", { at: [-0.2 + i * 0.13, 0.9, 0.25], rot: [90, 0, 0], seg: 10 })));
      if (p.open) {
        parts.push(group([cyl(0.25, W, m, { rot: [0, 0, -90], seg: 24, at: [-W / 2, 0, 0], scale: [1, 1, 0.6] })], { at: [0, 0.97, -0.25], rot: [-70, 0, 0] }));
        rep(10, (i) => parts.push(box([W - 0.06, 0.008, 0.012], "steel", { at: [0, 0.97, -0.22 + i * 0.045] })));
      } else {
        parts.push(group([cyl(0.25, W, m, { rot: [0, 0, -90], seg: 24, at: [-W / 2, 0, 0], scale: [1, 1, 0.6] })], { at: [0, 0.97, 0], scale: [1, 0.85, 1] }));
        parts.push(rod([-0.22, 1.1, 0.27], [0.22, 1.1, 0.27], 0.012, 0.012, "steel", 8));
      }
      return parts;
    }
    const R = 0.29;
    const y = 0.68;
    rep(3, (i) => {
      const d = dirOf(i * 120 + 60, 90);
      parts.push(rod([d[0] * 0.3, 0, d[2] * 0.3], [d[0] * R * 0.6, y - 0.12, d[2] * R * 0.6], 0.014, 0.014, "steel", 8));
    });
    parts.push(cyl(0.05, 0.03, "black-matte", { at: [-0.27, 0.05, 0.12], rot: [0, 0, 90], seg: 14 }));
    parts.push(lathe([[0, y - R * 0.75], [R * 0.6, y - R * 0.6], [R * 0.95, y - R * 0.2], [R, y], [R * 0.98, y + 0.005]], m, { seg: 32 }));
    rep(3, (i) => {
      const d = dirOf(i * 120, 90);
      parts.push(rod([d[0] * 0.3, 0.12, d[2] * 0.3], [-d[0] * 0.15, 0.12, -d[2] * 0.15], 0.008, 0.008, "steel", 6));
    });
    if (p.open) {
      parts.push(cyl(R - 0.01, 0.006, "steel", { at: [0, y - 0.02, 0], seg: 32 }));
      parts.push(group([lathe([[R, 0], [R * 0.85, R * 0.4], [R * 0.4, R * 0.7], [0, R * 0.75]], m, { seg: 32 })], { at: [0, y, -R - 0.02], rot: [-80, 0, 0] }));
    } else {
      parts.push(lathe([[R, 0], [R * 0.85, R * 0.4], [R * 0.4, R * 0.7], [0, R * 0.75]], m, { at: [0, y + 0.005, 0], seg: 32 }));
      parts.push(box([0.12, 0.03, 0.03], "black-matte", { at: [0, y + R * 0.75, 0] }));
    }
    return parts;
  },
});

export const firePit = defineProp({
  id: "fire-pit",
  name: "Bålpanne",
  category: "outdoor",
  description: "Bålpanne/ildsted med levende flammer (lyser i mørket): bowl (cortenstål-skål), square (lavt gassbord i betong), ring (steinring på bakken).",
  params: { style: "bowl" as "bowl" | "square" | "ring", diameter: 0.9, material: "" as MaterialRef, lit: true, intensity: 1.8 },
  docs: { style: "bowl | square | ring", diameter: "Diameter/bredde (m)", material: "Materiale. Tom = stilens standard (corten, betong, stein)", lit: "Fyr i bålet", intensity: "Lysstyrke" },
  build: (p) => {
    const parts: Part[] = [];
    const R = p.diameter / 2;
    if (p.style === "square") {
      const m = p.material || "concrete";
      parts.push(box([p.diameter * 1.4, 0.4, p.diameter], m, { r: 0.01 }));
      parts.push(box([p.diameter * 0.7, 0.01, p.diameter * 0.35], { color: "#2a2a2c", roughness: 0.4 }, { at: [0, 0.4, 0] }));
      if (p.lit) parts.push(group(fire(p.diameter * 0.6, true, p.intensity).slice(3), { at: [0, 0.41, 0] }));
      parts.push(box([p.diameter * 0.74, 0.15, p.diameter * 0.39], { base: "glass", opacity: 0.12 }, { at: [0, 0.4, 0], noShadow: true }));
      return parts;
    }
    if (p.style === "ring") {
      const m = p.material || "stone-grey";
      const n = Math.round((Math.PI * 2 * R) / 0.17);
      rep(n, (i) => {
        const d = dirOf((i / n) * 360, 90);
        parts.push(sphere(0.1, m, { at: [d[0] * R, 0.05, d[2] * R], scale: [1.1, 0.7, 0.9], rot: [0, i * 37, 0], seg: 8 }));
      });
      parts.push(cyl(R - 0.08, 0.01, "gravel", { seg: 24 }));
      parts.push(group(fire(R * 1.2, p.lit, p.intensity), { at: [0, 0.01, 0] }));
      return parts;
    }
    const m = p.material || { color: "#7a4a2e", roughness: 0.85 };
    parts.push(cyl(R * 0.45, 0.12, m, { rTop: R * 0.35, seg: 28 }));
    parts.push(lathe([[0, 0.12], [R * 0.6, 0.15], [R * 0.9, 0.25], [R, 0.33], [R * 0.97, 0.335], [R * 0.86, 0.26], [R * 0.55, 0.18], [0, 0.16]], m, { seg: 40 }));
    parts.push(group(fire(R * 1.1, p.lit, p.intensity), { at: [0, 0.17, 0] }));
    return parts;
  },
});

export const hotTub = defineProp({
  id: "hot-tub",
  name: "Badestamp / boblebad",
  category: "outdoor",
  description: "Vedfyrt badestamp i tre (med ovn, pipe og trapp) eller kvadratisk boblebad (spa) med kabinett. Trappen/inngangen er foran (+z).",
  params: {
    style: "wood-fired" as "wood-fired" | "spa",
    diameter: 1.8,
    height: 1.0,
    material: "" as MaterialRef,
    water: { color: "#3f8193", roughness: 0.05, metalness: 0.1, opacity: 0.82 } as MaterialRef,
    cover: false,
    stove: true,
  },
  docs: {
    style: "wood-fired (badestamp) | spa (kvadratisk boblebad)",
    diameter: "Diameter (stamp) eller sidelengde (spa), m",
    height: "Høyde (m)",
    material: "Tre/kabinett. Tom = stilens standard (thermo-gran / grå kompositt)",
    water: "Vannmateriale",
    cover: "Lokk på",
    stove: "Badestamp: vedovn med pipe bak (−z)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const H = p.height;
    if (p.style === "spa") {
      const S = p.diameter;
      parts.push(box([S, H, S], p.material || "cladding-black", { r: 0.03 }));
      parts.push(box([S - 0.04, 0.04, S - 0.04], "white-lacquer", { at: [0, H, 0], r: 0.015 }));
      if (p.cover) parts.push(box([S, 0.1, S], { base: "leather-black", color: "#4a4a4c" }, { at: [0, H, 0], r: 0.04 }));
      else parts.push(box([S - 0.2, 0.012, S - 0.2], p.water, { at: [0, H - 0.08, 0], noShadow: true }));
      parts.push(box([0.8, 0.2, 0.4], p.material || "cladding-black", { at: [0, 0, S / 2 + 0.2], r: 0.01 }));
      return parts;
    }
    const R = p.diameter / 2;
    const wood: MaterialRef = p.material || { base: "cladding-natural", color: "#8a6a4a" };
    const n = Math.round((Math.PI * 2 * R) / 0.09);
    rep(n, (i) => {
      const a = (i / n) * 360;
      parts.push(group([box([0.088, H, 0.045], wood, { at: [0, 0, R - 0.0225], r: 0.004 })], { rot: [0, a, 0] }));
    });
    parts.push(cyl(R - 0.04, 0.05, wood, { at: [0, 0.1, 0], seg: 32 }));
    for (const y of [0.15, H - 0.2]) {
      parts.push(tube(rep(40, (k) => {
        const a = (k / 40) * Math.PI * 2;
        return [Math.cos(a) * (R + 0.006), y, Math.sin(a) * (R + 0.006)] as Vec3;
      }), 0.008, "black-metal", { closed: true, radial: 5, seg: 80 }));
    }
    parts.push(lathe([[R - 0.05, 0.45], [R - 0.3, 0.45], [R - 0.3, 0.42]], wood, { seg: 32 }));
    if (p.cover) parts.push(cyl(R + 0.02, 0.05, wood, { at: [0, H, 0], seg: 40 }));
    else parts.push(cyl(R - 0.05, 0.01, p.water, { at: [0, H - 0.18, 0], seg: 40, noShadow: true }));
    // Trapp foran
    for (let k = 0; k < 3; k++) parts.push(box([0.6, 0.03, 0.22], wood, { at: [0, 0.22 + k * 0.25, R + 0.42 - k * 0.2], r: 0.004 }));
    for (const s of [-1, 1]) parts.push(group([box([0.04, 0.9, 0.12], wood)], { at: [s * 0.3, 0, R + 0.25], rot: [-22, 0, 0] }));
    if (p.stove) {
      const sz = -R - 0.25;
      parts.push(box([0.4, 0.55, 0.45], "black-matte", { at: [0, 0.05, sz], r: 0.01 }));
      parts.push(box([0.2, 0.12, 0.01], { color: "#ff7a2a", emissive: "#ff5a10", emissiveIntensity: 1.6 }, { at: [0, 0.2, sz - 0.226] }));
      parts.push(cyl(0.06, 1.6, "steel", { at: [0, 0.6, sz], seg: 14 }));
      parts.push(cyl(0.08, 0.04, "steel", { at: [0, 2.2, sz], seg: 14 }));
      for (const y of [0.25, 0.5]) parts.push(rod([0, y, sz + 0.22], [0, y, -R + 0.02], 0.025, 0.025, "steel", 8));
      parts.push(light({ at: [0, 0.3, sz - 0.4], color: "#ff9a4a", intensity: 0.4, distance: 3 }));
    }
    return parts;
  },
});

export const outdoorShower = defineProp({
  id: "outdoor-shower",
  name: "Utedusj",
  category: "outdoor",
  description: "Frittstående utedusj med stor dusjhode og spilerist i tre. Dusjhodet stikker fremover (+z).",
  params: { style: "pipe" as "pipe" | "post", height: 2.2, material: "black-metal" as MaterialRef, postMaterial: "teak" as MaterialRef, tray: true, trayMaterial: "teak" as MaterialRef },
  docs: { style: "pipe (metallrør) | post (trestolpe med rør)", height: "Høyde (m)", material: "Rør/dusjhode: black-metal, brass, steel …", postMaterial: "Stolpe (post)", tray: "Spilerist å stå på", trayMaterial: "Rist-materiale" },
  build: (p) => {
    const parts: Part[] = [];
    const H = p.height;
    const bz = -0.35;
    if (p.style === "post") parts.push(box([0.12, H + 0.05, 0.12], p.postMaterial, { at: [0, 0, bz - 0.08], r: 0.005 }));
    parts.push(cyl(0.02, H, p.material, { at: [0, 0, bz], seg: 12 }));
    parts.push(tube([[0, H, bz], [0, H + 0.08, bz + 0.05], [0, H + 0.08, bz + 0.3]], 0.018, p.material, { radial: 10, seg: 16 }));
    parts.push(cyl(0.13, 0.02, p.material, { at: [0, H + 0.03, bz + 0.33], seg: 32 }));
    parts.push(cyl(0.12, 0.002, "steel", { at: [0, H + 0.028, bz + 0.33], seg: 32 }));
    parts.push(cyl(0.03, 0.08, p.material, { at: [0, 1.0, bz + 0.02], rot: [90, 0, 0], seg: 12 }));
    parts.push(box([0.08, 0.01, 0.02], p.material, { at: [0, 1.02, bz + 0.1] }));
    if (p.tray) parts.push(group(slatsX(0.9, 0.9, 0.04, 0.025, p.trayMaterial, 0.075), { at: [0, 0, 0] }), box([0.88, 0.04, 0.88], p.trayMaterial, { at: [0, 0, 0] }));
    return parts;
  },
});

export const deckLight = defineProp({
  id: "deck-light",
  name: "Utelampe",
  category: "outdoor",
  description: "Utebelysning som tennes i mørket: bollard (lav pullert), lantern (lykt på bakken), post-lantern (hagelykt på stolpe).",
  params: { style: "lantern" as "bollard" | "lantern" | "post-lantern", height: 0, material: "black-metal" as MaterialRef, intensity: 0.6 },
  docs: { style: "bollard | lantern | post-lantern", height: "Høyde (m). 0 = typisk for stilen (0.6 / 0.45 / 1.8)", material: "black-metal, anthracite-alu, brass, teak …", intensity: "Lysstyrke" },
  build: (p) => {
    const parts: Part[] = [];
    const lantern = (w: number, h: number, at: Vec3) => {
      const g: Part[] = [];
      g.push(box([w, 0.03, w], p.material, { r: 0.004 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.push(box([0.015, h, 0.015], p.material, { at: [(sx * (w - 0.015)) / 2, 0.03, (sz * (w - 0.015)) / 2] }));
      g.push(box([w - 0.01, h, w - 0.01], { base: "glass-frosted", opacity: 0.35 }, { at: [0, 0.03, 0], noShadow: true }));
      g.push(cyl(w * 0.72, 0.08, p.material, { rTop: 0.02, at: [0, h + 0.03, 0], seg: 4, rot: [0, 45, 0] }));
      g.push(tube([[-w * 0.25, h + 0.11, 0], [0, h + 0.2, 0], [w * 0.25, h + 0.11, 0]], 0.005, p.material, { radial: 5, seg: 12 }));
      g.push(sphere(w * 0.15, GLOW, { at: [0, 0.03 + h * 0.45, 0], scale: [1, 1.6, 1], seg: 12, noShadow: true }));
      g.push(light({ at: [0, 0.03 + h * 0.5, 0], intensity: p.intensity, distance: 4, color: "#ffcf8a" }));
      return group(g, { at });
    };
    if (p.style === "bollard") {
      const H = p.height || 0.6;
      parts.push(cyl(0.07, H - 0.1, p.material, { seg: 24 }));
      parts.push(cyl(0.065, 0.08, GLOW, { at: [0, H - 0.1, 0], seg: 24, noShadow: true }));
      parts.push(cyl(0.08, 0.02, p.material, { at: [0, H - 0.02, 0], seg: 24 }));
      parts.push(light({ at: [0, H - 0.06, 0.12], intensity: p.intensity, distance: 3 }));
    } else if (p.style === "post-lantern") {
      const H = p.height || 1.8;
      parts.push(box([0.2, 0.03, 0.2], p.material));
      parts.push(cyl(0.035, H - 0.4, p.material, { at: [0, 0.03, 0], seg: 12 }));
      parts.push(lantern(0.2, 0.28, [0, H - 0.38, 0]));
    } else {
      const H = p.height || 0.45;
      parts.push(lantern(H * 0.5, H * 0.7, [0, 0, 0]));
    }
    return parts;
  },
});

export const privacyScreen = defineProp({
  id: "privacy-screen",
  name: "Levegg",
  category: "outdoor",
  description: "Levegg/skjermvegg med spiler (vannrette eller loddrette) mellom stolper, langs x.",
  params: { width: 1.8, height: 1.8, orientation: "horizontal" as "horizontal" | "vertical", slatWidth: 0.07, gap: 0.02, material: "cladding-natural" as MaterialRef, postMaterial: "" as MaterialRef },
  docs: { width: "Lengde (m), langs x. Stolpe ca. hver 1.8 m", height: "Høyde (m)", orientation: "horizontal | vertical spiler", slatWidth: "Spilebredde (m)", gap: "Åpning mellom spiler (m)", material: "Spilemateriale: cladding-natural, cladding-black, teak, decking-grey …", postMaterial: "Stolper. Tom = samme som spiler" },
  build: (p) => {
    const parts: Part[] = [];
    const pm = p.postMaterial || p.material;
    const bays = Math.max(1, Math.round(p.width / 1.8));
    const ps = 0.09;
    rep(bays + 1, (i) => parts.push(box([ps, p.height + 0.03, ps], pm, { at: [-p.width / 2 + (p.width * i) / bays, 0, 0], r: 0.004 })));
    const pitch = p.slatWidth + p.gap;
    if (p.orientation === "vertical") {
      for (let b = 0; b < bays; b++) {
        const x0 = -p.width / 2 + (p.width * b) / bays + ps / 2;
        const bw = p.width / bays - ps;
        const n = Math.max(1, Math.floor((bw + p.gap) / pitch));
        for (const y of [0.1, p.height - 0.08]) parts.push(box([bw, 0.045, 0.045], pm, { at: [x0 + bw / 2, y, -0.03] }));
        rep(n, (i) => parts.push(box([p.slatWidth, p.height - 0.08, 0.02], p.material, { at: [x0 + p.slatWidth / 2 + i * pitch + (bw - (n * pitch - p.gap)) / 2, 0.06, 0] })));
      }
    } else {
      const n = Math.max(1, Math.floor((p.height - 0.05 + p.gap) / pitch));
      rep(n, (i) => parts.push(box([p.width, p.slatWidth, 0.022], p.material, { at: [0, 0.05 + i * pitch, 0.056], r: 0.002 })));
    }
    return parts;
  },
});

export const benchPlanter = defineProp({
  id: "bench-planter",
  name: "Benk med plantekasser",
  category: "outdoor",
  description: "Utebenk i tre med innebygde plantekasser i én eller begge ender, fylt med planter. Sitteflaten vender fremover (+z).",
  params: {
    length: 2.2,
    planters: "both" as "both" | "left" | "right",
    species: "ornamental-grass" as Species,
    plantHeight: 0,
    material: "cladding-natural" as MaterialRef,
    seatMaterial: "teak" as MaterialRef,
    backrest: false,
    seed: 1,
  },
  docs: {
    length: "Total lengde inkl. kasser (m)",
    planters: "both | left | right",
    species: "Planteart i kassene (se plant.species), f.eks. ornamental-grass, lavender, boxwood-ball, japanese-maple",
    plantHeight: "Plantehøyde over jord (m). 0 = auto",
    material: "Kassemateriale",
    seatMaterial: "Setemateriale",
    backrest: "Ryggstø",
  },
  build: (p) => {
    const parts: Part[] = [];
    const bw = 0.5;
    const bh = 0.5;
    const D = 0.5;
    const sh = 0.45;
    const ends: number[] = [];
    if (p.planters !== "right") ends.push(-1);
    if (p.planters !== "left") ends.push(1);
    const info = SPECIES[p.species] ?? SPECIES["ornamental-grass"];
    const ph = p.plantHeight > 0 ? p.plantHeight : Math.min(1, info.height * (1 - info.potRatio));
    for (const s of ends) {
      const x = s * (p.length / 2 - bw / 2);
      parts.push(box([bw, bh, D], p.material, { at: [x, 0, 0], r: 0.006 }));
      parts.push(box([bw - 0.06, 0.01, D - 0.06], "soil", { at: [x, bh - 0.04, 0] }));
      parts.push(group(plantParts(p.species, { height: ph, seed: `${p.seed}${s}`, potR: bw / 2 - 0.03, maxDrop: bh - 0.05 }), { at: [x, bh - 0.03, 0] }));
    }
    const x0 = ends.includes(-1) ? -p.length / 2 + bw : -p.length / 2;
    const x1 = ends.includes(1) ? p.length / 2 - bw : p.length / 2;
    const sw = x1 - x0;
    parts.push(group(slatsX(sw, D - 0.04, sh - 0.035, 0.035, p.seatMaterial, 0.08), { at: [(x0 + x1) / 2, 0, 0] }));
    const support = (x: number) => parts.push(box([0.06, sh - 0.035, D - 0.1], p.material, { at: [x, 0, 0] }));
    if (!ends.includes(-1)) support(x0 + 0.05);
    if (!ends.includes(1)) support(x1 - 0.05);
    if (sw > 1.4) support((x0 + x1) / 2);
    if (p.backrest) rep(3, (i) => parts.push(group([box([sw, 0.07, 0.025], p.seatMaterial, { r: 0.004 })], { at: [(x0 + x1) / 2, sh + 0.1 + i * 0.1, -D / 2 + 0.02], rot: [-8, 0, 0] })));
    return parts;
  },
});

export default [loungeChair, outdoorSofa, outdoorDiningTable, outdoorChair, parasol, pergola, bbq, firePit, hotTub, outdoorShower, deckLight, privacyScreen, benchPlanter];
