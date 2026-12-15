import { box, cyl, defineProp, group, rep, seeded, sphere, type Part } from "../engine";
import type { MaterialRef } from "../../model/types";
import {
  FRONT_T,
  cabinetBase,
  cabinetBox,
  fronts,
  or,
  rod,
  type CabinetBase,
  type CabinetCell,
  type Front,
  type HandleStyle,
  type LegStyle,
} from "./_kit";

/** Bokrygg-farger (gjenbrukes så materialene slås sammen effektivt). */
const BOOK_COLORS = ["#8c3b2e", "#2f4a63", "#d9cbb0", "#3e5446", "#c9a14f", "#1f1f22", "#efe9df", "#a3593b", "#6b7d8c", "#b7a58c"];

/**
 * Fyll et hyllerom med bøker. (x0..x0+w) × (y..y+h), dybde d fra bakkant zb.
 * Deterministisk via `rnd`.
 */
export function booksIn(x0: number, y: number, w: number, h: number, d: number, zb: number, fill: number, rnd: ReturnType<typeof seeded>): Part[] {
  const parts: Part[] = [];
  if (h < 0.12 || w < 0.08) return parts;
  const target = w * Math.min(1, Math.max(0, fill * rnd.range(0.6, 1.25)));
  const fromLeft = rnd.next() < 0.6;
  let x = 0;
  // Av og til en liggende stabel
  if (rnd.next() < 0.25 && w > 0.4) {
    const n = 2 + Math.floor(rnd.next() * 4);
    let sy = y;
    const sx = fromLeft ? x0 + w - 0.14 : x0 + 0.14;
    for (let i = 0; i < n && sy < y + h - 0.06; i++) {
      const th = rnd.range(0.025, 0.045);
      parts.push(box([rnd.range(0.17, 0.23), th, Math.min(d - 0.02, rnd.range(0.14, 0.2))], rnd.pick(BOOK_COLORS), { at: [sx, sy, zb + d / 2], rot: [0, rnd.range(-8, 8), 0] }));
      sy += th;
    }
  }
  while (x < target) {
    const bw = rnd.range(0.018, 0.05);
    if (x + bw > w - 0.005) break;
    const bh = Math.min(h - 0.015, rnd.range(0.17, 0.3));
    const bd = Math.min(d - 0.01, rnd.range(0.13, 0.22));
    const cx = fromLeft ? x0 + x + bw / 2 : x0 + w - x - bw / 2;
    parts.push(box([bw, bh, bd], rnd.pick(BOOK_COLORS), { at: [cx, y, zb + bd / 2 + 0.01] }));
    x += bw + (rnd.next() < 0.1 ? 0.01 : 0.001);
  }
  return parts;
}

// ─── Bokhylle ─────────────────────────────────────────────────────────────────

export const bookshelf = defineProp({
  id: "bookshelf",
  name: "Bokhylle",
  category: "storage",
  description: "Bokhylle med kolonner × rader, valgfri bakvegg og bøker i varierte farger/høyder (deterministisk via seed).",
  params: {
    width: 0.9,
    height: 1.9,
    depth: 0.32,
    cols: 2,
    rows: 5,
    back: true,
    books: true,
    /** Hvor fulle hyllene er (0–1). */
    bookFill: 0.65,
    seed: 1,
    material: "oak" as MaterialRef,
    backMaterial: "" as MaterialRef,
    plinth: 0.06,
  },
  docs: {
    width: "Bredde (m)",
    height: "Høyde (m)",
    depth: "Dybde (m)",
    cols: "Antall kolonner",
    rows: "Antall hyllerom i høyden",
    back: "Bakvegg på/av",
    books: "Fyll hyllene med bøker",
    bookFill: "Fyllgrad 0–1",
    seed: "Endre for annen bokfordeling",
    material: "Hylle-materiale (f.eks. oak, white-matte, walnut)",
    backMaterial: "Bakvegg ('' = samme som hyllen)",
    plinth: "Sokkelhøyde (m)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const t = 0.022;
    const { width: w, height: H, depth: d } = p;
    const cols = Math.max(1, Math.round(p.cols));
    const rows = Math.max(1, Math.round(p.rows));
    const y0 = p.plinth;
    parts.push(box([t, H, d], p.material, { at: [-w / 2 + t / 2, 0, 0] }), box([t, H, d], p.material, { at: [w / 2 - t / 2, 0, 0] }));
    if (y0 > 0) parts.push(box([w - 2 * t, y0, 0.018], p.material, { at: [0, 0, d / 2 - 0.03] }));
    const innerW = w - 2 * t;
    const colW = (innerW - (cols - 1) * t) / cols;
    const rowH = (H - y0 - (rows + 1) * t) / rows;
    for (let r = 0; r <= rows; r++) parts.push(box([innerW, t, d - 0.01], p.material, { at: [0, y0 + r * (rowH + t), 0.005] }));
    for (let c = 1; c < cols; c++) parts.push(box([t, H - y0 - 2 * t, d - 0.01], p.material, { at: [-innerW / 2 + c * (colW + t) - t / 2, y0 + t, 0.005] }));
    if (p.back) parts.push(box([innerW, H - y0, 0.008], or(p.backMaterial, p.material), { at: [0, y0, -d / 2 + 0.004] }));
    if (p.books) {
      const rnd = seeded(`bookshelf-${p.seed}`);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          if (rnd.next() < 0.12) continue; // noen tomme rom
          const x0 = -innerW / 2 + c * (colW + t);
          parts.push(...booksIn(x0, y0 + t + r * (rowH + t), colW, rowH, d - 0.02, -d / 2 + 0.01, p.bookFill, rnd));
        }
    }
    return parts;
  },
});

// ─── Vegghylle ────────────────────────────────────────────────────────────────

export const wallShelf = defineProp({
  id: "wall-shelf",
  name: "Vegghylle",
  category: "storage",
  description: "Veggmontert – bruk item.mount. Flytende hylleplater (eller med konsoller) over hverandre. Origo = nederste hylles underkant, bakkant mot veggen (z = 0).",
  params: {
    width: 0.9,
    depth: 0.22,
    thickness: 0.04,
    count: 3,
    spacing: 0.35,
    style: "floating" as "floating" | "bracket",
    material: "oak" as MaterialRef,
    bracketMaterial: "black-metal" as MaterialRef,
    books: false,
    seed: 1,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    thickness: "Platetykkelse (m)",
    count: "Antall hyller",
    spacing: "Avstand mellom hyllene (m)",
    style: "floating (skjult feste) eller bracket (synlige konsoller)",
    material: "Hylle-materiale",
    bracketMaterial: "Konsoller",
    books: "Bøker/pynt på hyllene",
    seed: "Variasjon på bøker",
  },
  build: (p) => {
    const parts: Part[] = [];
    const n = Math.max(1, Math.round(p.count));
    const rnd = seeded(`wall-shelf-${p.seed}`);
    for (let i = 0; i < n; i++) {
      const y = i * p.spacing;
      parts.push(box([p.width, p.thickness, p.depth], p.material, { at: [0, y, p.depth / 2], r: 0.003 }));
      if (p.style === "bracket") {
        for (const s of [-1, 1]) {
          const x = s * (p.width / 2 - Math.min(0.15, p.width * 0.18));
          parts.push(box([0.015, 0.16, 0.004], p.bracketMaterial, { at: [x, y - 0.16, 0.002] }));
          parts.push(box([0.015, 0.004, p.depth * 0.85], p.bracketMaterial, { at: [x, y - 0.004, (p.depth * 0.85) / 2] }));
        }
      }
      if (p.books && p.spacing > 0.2) {
        parts.push(...booksIn(-p.width / 2 + 0.03, y + p.thickness, p.width * 0.55, p.spacing - p.thickness - 0.02, p.depth - 0.02, 0.01, 0.8, rnd));
        if (rnd.next() < 0.7) parts.push(cyl(0.05, 0.12, rnd.pick(["ceramic", "ceramic-sand", "ceramic-terracotta", "ceramic-green"] as MaterialRef[]), { at: [p.width * 0.3, y + p.thickness, p.depth / 2], rTop: 0.04, seg: 20 }));
      }
    }
    return parts;
  },
});

// ─── Skjenk / skap / TV-benk ──────────────────────────────────────────────────

type CabLayout = "doors" | "drawers" | "doors-drawers" | "drawers-top" | "open" | "open-center" | "glass" | "flaps";

const cabinetParams = {
  width: 1.8,
  height: 0.75,
  depth: 0.45,
  layout: "doors-drawers" as CabLayout,
  cols: 3,
  /** Skuffer/klaffer/hyllerom i høyden. */
  rows: 3,
  base: "legs" as CabinetBase,
  legs: "wood-taper" as LegStyle,
  baseHeight: 0.15,
  material: "oak" as MaterialRef,
  frontMaterial: "" as MaterialRef,
  topMaterial: "" as MaterialRef,
  legMaterial: "" as MaterialRef,
  handle: "edge" as HandleStyle,
  handleMaterial: "brushed-brass" as MaterialRef,
};

const cabinetDocs = {
  width: "Bredde (m)",
  height: "Total høyde inkl. ben/sokkel (m)",
  depth: "Dybde inkl. fronter (m)",
  layout:
    "doors (dører), drawers (skuffer), doors-drawers (skuffer i midten, dører på sidene), drawers-top (skuff over dør), open (åpne hyller), open-center (åpen midtseksjon), glass (glassdører), flaps (klaffer)",
  cols: "Antall seksjoner i bredden",
  rows: "Antall skuffer/klaffer/hyllerom i høyden",
  base: "legs (ben), plinth (sokkel), wall (vegghengt – bakkant i z = 0, bruk item.mount)",
  legs: "Benstil: wood-taper, metal-pin, block, sled",
  baseHeight: "Høyde på ben/sokkel (m)",
  material: "Korpus",
  frontMaterial: "Fronter ('' = samme som korpus)",
  topMaterial: "Topplate ('' = samme som korpus)",
  legMaterial: "Ben ('' = samme som korpus)",
  handle: "bar, knob, edge (profil-list), none (trykk-åpne), handleless (grepslist)",
  handleMaterial: "Håndtak",
};

function layoutCell(layout: CabLayout, cols: number, rows: number) {
  return (c: number, r: number): CabinetCell => {
    const mid = cols >= 3 ? c > 0 && c < cols - 1 : cols === 2 && c === 1;
    if (r > 0 && layout !== "open" && layout !== "glass" && layout !== "open-center") return { kind: "panel" };
    switch (layout) {
      case "drawers":
        return { kind: "drawer", stack: rows };
      case "flaps":
        return { kind: "flap", stack: rows };
      case "doors-drawers":
        if (cols === 1) return { kind: "door" };
        return mid ? { kind: "drawer", stack: rows } : { kind: "door" };
      case "open":
        return { kind: "open" };
      case "open-center":
        if (cols === 1) return { kind: "open" };
        return mid ? { kind: "open" } : { kind: "door" };
      case "glass":
        return { kind: "glass" };
      default:
        return { kind: "door" };
    }
  };
}

function buildCabinet(p: typeof cabinetParams): Part[] {
  const cols = Math.max(1, Math.round(p.cols));
  const rows = Math.max(1, Math.round(p.rows));
  const fm = or(p.frontMaterial, p.material);
  const lm = or(p.legMaterial, p.material);
  const b = cabinetBase(p.base, p.legs, p.width, p.depth, p.baseHeight, p.material, lm);
  const bodyH = p.height - b.y0;
  const parts = [...b.parts];
  const common = {
    w: p.width,
    d: p.depth,
    y0: b.y0,
    material: p.material,
    frontMaterial: fm,
    topMaterial: or(p.topMaterial, p.material),
    handle: p.handle,
    handleMaterial: p.handleMaterial,
  };
  if (p.layout === "drawers-top") {
    // Skuffrad øverst (ca. 0.16 m), dører under
    const dh = Math.min(0.18, bodyH * 0.3);
    parts.push(...cabinetBox({ ...common, h: bodyH, cols, rows: 2, rowWeights: [bodyH - dh, dh], cell: (_c, r) => ({ kind: r === 1 ? "drawer" : "door" }) }));
  } else if (p.layout === "open" || p.layout === "glass" || p.layout === "open-center") {
    // Hyllerom: rader = rom i høyden (hylleplater mellom)
    const cellFn = layoutCell(p.layout, cols, rows);
    parts.push(
      ...cabinetBox({
        ...common,
        h: bodyH,
        cols,
        rows: 1,
        cell: (c) => cellFn(c, 0),
        shelves: rows - 1,
      }),
    );
  } else {
    parts.push(...cabinetBox({ ...common, h: bodyH, cols, rows: 1, cell: layoutCell(p.layout, cols, rows) }));
  }
  // Vegghengt: bakkant i z = 0 (item.mount)
  if (p.base === "wall") return [group(parts, { at: [0, 0, p.depth / 2] })];
  return parts;
}

export const sideboard = defineProp({
  id: "sideboard",
  name: "Skjenk",
  category: "storage",
  description: "Lav skjenk med dører og/eller skuffer på ben eller sokkel. Kan også henges på vegg (base: wall → veggmontert, bruk item.mount).",
  params: { ...cabinetParams },
  docs: cabinetDocs,
  build: buildCabinet,
});

export const cabinet = defineProp({
  id: "cabinet",
  name: "Skap",
  category: "storage",
  description: "Frittstående skap/vitrineskap med dører, glassdører, skuffer eller åpne hyller. Samme parametre som skjenk.",
  params: { ...cabinetParams, width: 0.9, height: 1.4, depth: 0.42, layout: "doors" as CabLayout, cols: 1, rows: 4, base: "plinth" as CabinetBase, baseHeight: 0.07, material: "white-matte" as MaterialRef, handle: "knob" as HandleStyle },
  docs: cabinetDocs,
  build: buildCabinet,
});

export const tvBench = defineProp({
  id: "tv-bench",
  name: "TV-benk",
  category: "storage",
  description: "Lav TV-benk med åpen midtseksjon, skuffer eller klaffer. Kan henges på vegg (base: wall → veggmontert, bruk item.mount).",
  params: { ...cabinetParams, width: 1.8, height: 0.45, depth: 0.4, layout: "open-center" as CabLayout, cols: 3, rows: 2, baseHeight: 0.12, handle: "none" as HandleStyle },
  docs: cabinetDocs,
  build: buildCabinet,
});

export const shoeCabinet = defineProp({
  id: "shoe-cabinet",
  name: "Skoskap",
  category: "storage",
  description: "Smalt skoskap med vippeklaffer, til gangen. Kan henges på vegg (base: wall → veggmontert, bruk item.mount).",
  params: { ...cabinetParams, width: 0.8, height: 1.05, depth: 0.26, layout: "flaps" as CabLayout, cols: 1, rows: 3, base: "plinth" as CabinetBase, baseHeight: 0.06, material: "white-matte" as MaterialRef, handle: "knob" as HandleStyle, handleMaterial: "oak" as MaterialRef },
  docs: cabinetDocs,
  build: buildCabinet,
});

// ─── Garderobeskap ────────────────────────────────────────────────────────────

export const wardrobe = defineProp({
  id: "wardrobe",
  name: "Garderobeskap",
  category: "storage",
  description: "Garderobeskap med dører i full høyde, valgfri speildør og egen toppskap-rad.",
  params: {
    width: 2.0,
    height: 2.3,
    depth: 0.6,
    doors: 4,
    mirrorDoor: -1,
    topRow: 0,
    plinth: 0.08,
    material: "white-matte" as MaterialRef,
    frontMaterial: "" as MaterialRef,
    handle: "bar" as HandleStyle,
    handleMaterial: "black-metal" as MaterialRef,
  },
  docs: {
    width: "Bredde (m)",
    height: "Høyde (m)",
    depth: "Dybde (m)",
    doors: "Antall dører",
    mirrorDoor: "Indeks (0 = venstre) for dør med speil, -1 = ingen",
    topRow: "Høyde på separat toppskap-rad (m), 0 = ingen",
    plinth: "Sokkelhøyde (m)",
    material: "Korpus",
    frontMaterial: "Dører ('' = samme som korpus)",
    handle: "bar, knob, edge, none",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const n = Math.max(1, Math.round(p.doors));
    const fm = or(p.frontMaterial, p.material);
    const parts: Part[] = [];
    const y0 = p.plinth;
    if (y0 > 0) parts.push(box([p.width - 0.02, y0, p.depth - 0.06], p.material, { at: [0, 0, -0.03] }));
    const H = p.height - y0;
    const top = Math.max(0, Math.min(p.topRow, H * 0.4));
    const bd = p.depth - FRONT_T;
    parts.push(box([p.width, H, bd], p.material, { at: [0, y0, -FRONT_T / 2] }));
    const dw = p.width / n;
    const list: Front[] = [];
    rep(n, (i) => {
      const x = -p.width / 2 + dw * (i + 0.5);
      const hinge: "left" | "right" = i % 2 === 0 ? "left" : "right";
      list.push({ x, y: y0, w: dw, h: H - top, kind: i === Math.round(p.mirrorDoor) ? "mirror" : "door", hinge, handleY: Math.min(1.05, y0 + H - top - 0.25) });
      if (top > 0) list.push({ x, y: y0 + H - top, w: dw, h: top, kind: "door", hinge, handleY: y0 + H - top + 0.08 });
    });
    parts.push(...fronts(list, p.depth / 2 - FRONT_T, { material: fm, handle: p.handle, handleMaterial: p.handleMaterial }));
    return parts;
  },
});

// ─── Innebygd skapvegg ────────────────────────────────────────────────────────

export const builtIn = defineProp({
  id: "built-in",
  name: "Innebygd skapvegg",
  category: "storage",
  description:
    "Generisk innredning: kolonner × rader av fronter (dører/skuffer) eller åpne nisjer, gjerne fra gulv til tak. Brukes til skapvegger, garderober, mediavegger.",
  params: {
    width: 3.0,
    height: 2.4,
    depth: 0.6,
    cols: 5,
    rows: 2,
    /** Relative radhøyder nedenfra (tom = like). F.eks. [4, 1] = høye dører + lave toppskap. */
    rowHeights: [4, 1] as number[],
    /** Rader (0 = nederst) som har skuffer i stedet for dører. */
    drawerRows: [] as number[],
    /** Antall skuffer per skufferad. */
    drawersPerCell: 3,
    /** Åpne nisjer: [[kolonne, rad], …]. */
    openCells: [] as number[][],
    shelves: 2,
    plinth: 0.08,
    material: "white-matte" as MaterialRef,
    frontMaterial: "" as MaterialRef,
    interiorMaterial: "" as MaterialRef,
    handle: "none" as HandleStyle,
    handleMaterial: "brushed-brass" as MaterialRef,
  },
  docs: {
    width: "Total bredde (m)",
    height: "Total høyde (m), f.eks. takhøyde",
    depth: "Dybde (m)",
    cols: "Antall kolonner",
    rows: "Antall rader",
    rowHeights: "Relative radhøyder nedenfra, f.eks. [4,1]; tom liste = like høye",
    drawerRows: "Radindekser (0 = nederst) med skuffer",
    drawersPerCell: "Skuffer per celle i skufferader",
    openCells: "Åpne nisjer som [[kol, rad], …] (0-indeksert fra venstre/nede)",
    shelves: "Hyller i åpne nisjer",
    plinth: "Sokkelhøyde (m)",
    material: "Korpus",
    frontMaterial: "Fronter ('' = samme som korpus)",
    interiorMaterial: "Bakvegg i nisjer ('' = korpus), f.eks. oak",
    handle: "none (trykk-åpne), bar, knob, edge, handleless",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const cols = Math.max(1, Math.round(p.cols));
    const rows = Math.max(1, Math.round(p.rows));
    const parts: Part[] = [];
    if (p.plinth > 0) parts.push(box([p.width - 0.01, p.plinth, p.depth - 0.06], p.material, { at: [0, 0, -0.03] }));
    const open = new Set((p.openCells ?? []).map((c) => `${c[0]},${c[1]}`));
    const drawers = new Set(p.drawerRows ?? []);
    parts.push(
      ...cabinetBox({
        w: p.width,
        h: p.height - p.plinth,
        d: p.depth,
        y0: p.plinth,
        cols,
        rows,
        rowWeights: p.rowHeights,
        material: p.material,
        frontMaterial: or(p.frontMaterial, p.material),
        interiorMaterial: or(p.interiorMaterial, p.material),
        handle: p.handle,
        handleMaterial: p.handleMaterial,
        shelves: p.shelves,
        cell: (c, r) => {
          if (open.has(`${c},${r}`)) return { kind: "open" };
          if (drawers.has(r)) return { kind: "drawer", stack: p.drawersPerCell };
          return { kind: "door", hinge: c % 2 === 0 ? "left" : "right" };
        },
      }),
    );
    if ((p.openCells ?? []).length > 0 && p.interiorMaterial !== "") {
      // Nisjebakvegg i eget materiale
      const colW = p.width / cols;
      const ws = Array.from({ length: rows }, (_, i) => (p.rowHeights[i] && p.rowHeights[i] > 0 ? p.rowHeights[i] : 1));
      const sum = ws.reduce((a, b) => a + b, 0);
      const H = p.height - p.plinth;
      for (const [c, r] of p.openCells) {
        if (c >= cols || r >= rows) continue;
        const y = p.plinth + (H * ws.slice(0, r).reduce((a, b) => a + b, 0)) / sum;
        const h = (H * ws[r]) / sum;
        parts.push(box([colW - 0.02, h - 0.02, 0.006], p.interiorMaterial, { at: [-p.width / 2 + colW * (c + 0.5), y + 0.01, -p.depth / 2 + 0.012] }));
      }
    }
    return parts;
  },
});

// ─── Knaggrekke / stumtjener ──────────────────────────────────────────────────

export const coatRack = defineProp({
  id: "coat-rack",
  name: "Knaggrekke",
  category: "storage",
  description:
    "Stumtjener (standing, står på gulvet) eller knaggrekke på vegg (wall – veggmontert, bruk item.mount; origo = underkant list, bakkant i z = 0).",
  params: {
    style: "standing" as "standing" | "wall",
    height: 1.75,
    width: 0.9,
    hooks: 6,
    shelf: true,
    material: "oak" as MaterialRef,
    hookMaterial: "black-metal" as MaterialRef,
  },
  docs: {
    style: "standing (frittstående stumtjener) eller wall (knaggrekke på vegg)",
    height: "Høyde for stumtjener (m)",
    width: "Bredde på knaggrekke (m)",
    hooks: "Antall knagger",
    shelf: "Hatthylle over knaggene (wall)",
    material: "Tre",
    hookMaterial: "Knagger",
  },
  build: (p) => {
    const parts: Part[] = [];
    const n = Math.max(1, Math.round(p.hooks));
    if (p.style === "wall") {
      parts.push(box([p.width, 0.1, 0.022], p.material, { at: [0, 0, 0.011], r: 0.004 }));
      rep(n, (i) => {
        const x = -p.width / 2 + (p.width / n) * (i + 0.5);
        parts.push(rod([x, 0.05, 0.022], [x, 0.075, 0.08], 0.008, p.hookMaterial, { seg: 10 }), sphere(0.012, p.hookMaterial, { at: [x, 0.077, 0.082], seg: 12 }));
      });
      if (p.shelf) {
        parts.push(box([p.width, 0.022, 0.24], p.material, { at: [0, 0.22, 0.12], r: 0.003 }));
        for (const s of [-1, 1]) parts.push(box([0.02, 0.12, 0.2], p.material, { at: [s * (p.width / 2 - 0.06), 0.1, 0.1] }));
      }
      return parts;
    }
    const h = p.height;
    parts.push(cyl(0.02, h, p.material, { rTop: 0.017, seg: 16 }));
    rep(3, (i) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      parts.push(rod([0, 0.3, 0], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.014, p.material));
    });
    rep(n, (i) => {
      const a = (i / n) * Math.PI * 2;
      const y = h - 0.12 - (i % 2) * 0.14;
      parts.push(rod([Math.cos(a) * 0.015, y, Math.sin(a) * 0.015], [Math.cos(a) * 0.12, y + 0.07, Math.sin(a) * 0.12], 0.009, p.material, { seg: 10 }));
      parts.push(sphere(0.014, p.material, { at: [Math.cos(a) * 0.12, y + 0.07, Math.sin(a) * 0.12], seg: 12 }));
    });
    parts.push(sphere(0.03, p.material, { at: [0, h, 0], seg: 16 }));
    return parts;
  },
});

export default [bookshelf, wallShelf, sideboard, cabinet, tvBench, shoeCabinet, wardrobe, builtIn, coatRack];
