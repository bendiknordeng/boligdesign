/**
 * Dekor: tepper, gardiner, veggkunst (bilder, plakater, gallerivegg, speil, klokke …) og pyntegjenstander.
 *
 * Veggmonterte props (art, poster, photo-frame (vegg), gallery-wall, canvas, wall-textile, wall-plates,
 * shelf-ledge, mirror-wall, wall-sculpture, neon-sign, clock (vegg), curtains):
 *   origo = nederst midt på objektet, baksiden flush mot veggen i z = 0, objektet stikker ut mot +z.
 *   Plasser med `item.mount` (vegg + høyde).
 *
 * Egne bilder: sett `image: "/homes/<id>/assets/maleri.jpg"` på art/poster/photo-frame/canvas
 * (eller `images: [...]` på gallery-wall). Uten bilde tegnes et prosedyralt motiv (style + palette + seed).
 */
import { box, cyl, defineProp, ellipse, extrude, group, lathe, leaf, light, plane, rep, roundedRect, seeded, sphere, tube, type Part } from "../engine";
import type { MaterialRef, Vec2, Vec3 } from "../../model/types";
import { dirOf, rod } from "./plants";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rect = (w: number, h: number, cx = 0, cy = 0): Vec2[] => [
  [cx - w / 2, cy - h / 2],
  [cx + w / 2, cy - h / 2],
  [cx + w / 2, cy + h / 2],
  [cx - w / 2, cy + h / 2],
];
const circle = (d: number, cx = 0, cy = 0, seg = 40): Vec2[] => ellipse(d, d, seg).map(([x, y]) => [x + cx, y + cy] as Vec2);
const matte = (color: string): MaterialRef => ({ color, roughness: 0.9 });

// ─── Prosedyral kunst ──────────────────────────────────────────────────────────

export type Palette = "earth" | "sage" | "ocean" | "sunset" | "mono" | "bauhaus" | "blush";
export const PALETTES: Record<Palette, string[]> = {
  earth: ["#efe6d8", "#c8743f", "#8a5a3b", "#d9b48a", "#3f3a35"],
  sage: ["#eeebe3", "#9aab8f", "#5f7058", "#d6c6a8", "#2f3a2f"],
  ocean: ["#eef0ee", "#2f4f6b", "#7fa3b8", "#d8cdb8", "#1d2a38"],
  sunset: ["#f4e8dc", "#e07b53", "#f2b880", "#b2445a", "#4a2c3a"],
  mono: ["#f2f0ec", "#1e1e1e", "#8c8c8c", "#cfcac2", "#4a4a4a"],
  bauhaus: ["#efe8da", "#d23c2f", "#f0b429", "#2b59a3", "#1b1b1b"],
  blush: ["#f6ece6", "#d9a5a0", "#a8665c", "#ead2c2", "#5b3a36"],
};
export type ArtStyle = "abstract-shapes" | "landscape-bands" | "line-drawing" | "botanical" | "arches" | "solid";
const ART_STYLES: ArtStyle[] = ["abstract-shapes", "landscape-bands", "line-drawing", "botanical", "arches"];

/**
 * Motiv på et lerret w × h, med forsiden mot +z. x sentrert, y fra 0 til h, bakgrunn i z = 0.
 * Med `image` brukes bildet (strukket over hele flaten).
 */
export function artwork(o: { w: number; h: number; style: ArtStyle; palette: Palette; seed: number | string; image?: string; color?: string }): Part[] {
  const { w, h } = o;
  if (o.image) return [plane([w, h], { image: o.image, roughness: 0.8 }, { at: [0, h / 2, 0], uv: "fit" })];
  const pal = PALETTES[o.palette] ?? PALETTES.earth;
  const rng = seeded(`art:${o.seed}:${o.style}`);
  const bg = o.style === "solid" ? o.color || pal[1] : pal[0];
  const parts: Part[] = [plane([w, h], matte(bg), { at: [0, h / 2, 0] })];
  let layer = 0;
  const flat = (shape: Vec2[], color: string): Part => {
    layer++;
    return extrude(shape, 0.0008, matte(color), { at: [0, 0, 0.0006 * layer + 0.0004], noShadow: true });
  };
  const m = Math.min(w, h);
  if (o.style === "abstract-shapes") {
    const n = Math.round(rng.range(3, 6));
    for (let i = 0; i < n; i++) {
      const col = pal[1 + (i % (pal.length - 1))];
      const cx = rng.range(-w * 0.3, w * 0.3);
      const cy = rng.range(h * 0.2, h * 0.8);
      const s = m * rng.range(0.2, 0.5);
      const kind = rng.pick(["circle", "rect", "half"]);
      if (kind === "circle") parts.push(flat(circle(s, cx, cy), col));
      else if (kind === "rect") parts.push(flat(rect(s * rng.range(0.5, 1.4), s * rng.range(0.5, 1.4), cx, cy), col));
      else parts.push(flat(rep(21, (k) => {
        const a = (k / 20) * Math.PI;
        return [cx + Math.cos(a) * s * 0.5, cy + Math.sin(a) * s * 0.5] as Vec2;
      }), col));
    }
  } else if (o.style === "landscape-bands") {
    parts.push(flat(circle(m * 0.22, rng.range(-w * 0.25, w * 0.25), h * rng.range(0.62, 0.78)), pal[2]));
    const bands = 4;
    for (let b = 0; b < bands; b++) {
      const base = h * (0.6 - b * 0.15);
      const amp = h * rng.range(0.03, 0.08);
      const ph = rng.range(0, 6);
      const f = rng.range(1, 2.5);
      const top: Vec2[] = rep(25, (k) => {
        const x = -w / 2 + (w * k) / 24;
        return [x, base + Math.sin(ph + (x / w) * Math.PI * 2 * f) * amp] as Vec2;
      });
      parts.push(flat([[-w / 2, 0], [w / 2, 0], ...top.reverse()], pal[[3, 1, 2, 4][b]]));
    }
  } else if (o.style === "line-drawing") {
    parts.push(flat(circle(m * 0.4, rng.range(-w * 0.15, w * 0.15), h * rng.range(0.4, 0.6)), pal[3]));
    const pts: Vec3[] = rep(13, (k) => {
      const a = (k / 12) * Math.PI * 3.2 + rng.range(-0.5, 0.5);
      const r = m * rng.range(0.22, 0.48);
      return [Math.cos(a) * r * (w / m) * 0.8, h / 2 + Math.sin(a) * r * (h / m) * 0.8, 0.004] as Vec3;
    });
    parts.push(tube(pts, Math.max(0.0015, m * 0.004), matte(pal[4]), { radial: 4, seg: 80, noShadow: true }));
  } else if (o.style === "botanical") {
    const n = Math.round(rng.range(3, 6));
    for (let i = 0; i < n; i++) {
      const ang = rng.range(-40, 40);
      const len = h * rng.range(0.35, 0.6);
      parts.push(leaf(len, len * rng.range(0.25, 0.45), { color: pal[2], roughness: 0.9, doubleSided: true }, { shape: rng.pick(["lance", "oval", "monstera"]), bend: 0, fold: 0, at: [rng.range(-w * 0.1, w * 0.1), h * 0.12, 0.003 + i * 0.0006], rot: [0, 0, ang] }));
    }
  } else if (o.style === "arches") {
    const n = 3;
    for (let i = 0; i < n; i++) {
      const aw = w * (0.7 - i * 0.18);
      const ah = h * (0.8 - i * 0.2);
      const pts: Vec2[] = [[-aw / 2, h * 0.08], [aw / 2, h * 0.08]];
      rep(21, (k) => {
        const a = (k / 20) * Math.PI;
        pts.push([Math.cos(a) * aw / 2, h * 0.08 + ah - aw / 2 + Math.sin(a) * aw / 2]);
      });
      parts.push(flat(pts, pal[1 + i]));
    }
  }
  return parts;
}

type FrameStyle = "thin" | "box" | "float" | "none";

/** Innrammet motiv. Origo nederst midt, bakside i z = 0. */
function framedArt(o: {
  w: number;
  h: number;
  frame: FrameStyle;
  frameMaterial: MaterialRef;
  frameWidth: number;
  matWidth: number;
  art: (w: number, h: number) => Part[];
  depth?: number;
}): Part[] {
  const { w, h } = o;
  const parts: Part[] = [];
  if (o.frame === "none") {
    const d = o.depth ?? 0.035;
    parts.push(box([w, h, d], matte("#f1ede4"), { at: [0, 0, d / 2], r: 0.003 }));
    parts.push(group(o.art(w - 0.004, h - 0.004), { at: [0, 0.002, d + 0.0005] }));
    return parts;
  }
  const fw = o.frame === "thin" ? Math.min(o.frameWidth, 0.015) : o.frameWidth;
  const depth = o.depth ?? (o.frame === "box" ? 0.045 : 0.028);
  const fm = o.frameMaterial;
  const zc = depth / 2;
  parts.push(box([w, fw, depth], fm, { at: [0, 0, zc], r: 0.002 }));
  parts.push(box([w, fw, depth], fm, { at: [0, h - fw, zc], r: 0.002 }));
  parts.push(box([fw, h - 2 * fw, depth], fm, { at: [-w / 2 + fw / 2, fw, zc], r: 0.002 }));
  parts.push(box([fw, h - 2 * fw, depth], fm, { at: [w / 2 - fw / 2, fw, zc], r: 0.002 }));
  const iw = w - 2 * fw;
  const ih = h - 2 * fw;
  parts.push(box([iw, ih, 0.004], matte("#f4f1ea"), { at: [0, fw, 0.002] }));
  const front = o.frame === "box" ? depth * 0.45 : depth - 0.008;
  let mw = o.matWidth;
  if (o.frame === "float") mw = Math.max(mw, Math.min(iw, ih) * 0.12);
  mw = clamp(mw, 0, Math.min(iw, ih) * 0.4);
  if (mw > 0.002) {
    parts.push(extrude(rect(iw, ih, 0, h / 2), 0.003, matte("#f7f4ee"), { holes: [rect(iw - 2 * mw, ih - 2 * mw, 0, h / 2)], at: [0, 0, front + 0.0015] }));
  }
  parts.push(group(o.art(iw - 2 * mw, ih - 2 * mw), { at: [0, fw + mw, front - 0.002] }));
  // glass
  parts.push(plane([iw, ih], { base: "glass", opacity: 0.08 }, { at: [0, h / 2, depth - 0.004], noShadow: true }));
  return parts;
}

const artParams = {
  style: "abstract-shapes" as ArtStyle,
  palette: "earth" as Palette,
  seed: 1,
  /** URL til eget bilde, f.eks. "/homes/<id>/assets/maleri.jpg". Tom = prosedyralt motiv. */
  image: "",
};
const artDocs = {
  style: "Prosedyralt motiv når image er tomt: abstract-shapes | landscape-bands | line-drawing | botanical | arches | solid",
  palette: "Fargepalett: earth | sage | ocean | sunset | mono | bauhaus | blush",
  seed: "Endre for et nytt motiv i samme stil",
  image: "Eget bilde (URL, f.eks. /homes/<id>/assets/bilde.jpg). Strekkes over flaten – sett width/height i bildets proporsjoner",
};

export const art = defineProp({
  id: "art",
  name: "Bilde / maleri",
  category: "decor",
  description:
    "Innrammet bilde. Veggmontert – bruk item.mount. Origo nederst midt, bakside i z=0. Eget bilde via `image`, ellers prosedyralt motiv (style/palette/seed).",
  params: {
    width: 0.6,
    height: 0.8,
    ...artParams,
    frame: "thin" as FrameStyle,
    frameMaterial: "oak" as MaterialRef,
    frameWidth: 0.025,
    /** Passepartout-bredde (m). */
    matWidth: 0,
    color: "",
  },
  docs: {
    width: "Ytre bredde inkl. ramme (m)",
    height: "Ytre høyde inkl. ramme (m)",
    ...artDocs,
    frame: "thin (smal list) | box (dyp kasseramme) | float (svevende med bred kant) | none (lerret uten ramme)",
    frameMaterial: "Rammemateriale: oak, walnut, black-metal, brass, white-matte …",
    matWidth: "Bredde på hvit passepartout (m), 0 = ingen",
    color: "Farge for style=solid (#hex)",
  },
  build: (p) =>
    framedArt({
      w: p.width,
      h: p.height,
      frame: p.frame,
      frameMaterial: p.frameMaterial,
      frameWidth: p.frameWidth,
      matWidth: p.matWidth,
      art: (w, h) => artwork({ w, h, style: p.style, palette: p.palette, seed: p.seed, image: p.image, color: p.color }),
    }),
});

export const canvas = defineProp({
  id: "canvas",
  name: "Lerret",
  category: "decor",
  description: "Rammeløst lerret spent på blindramme (4 cm dypt). Veggmontert – bruk item.mount. Origo nederst midt, bakside i z=0.",
  params: { width: 0.9, height: 1.2, ...artParams, style: "landscape-bands" as ArtStyle, depth: 0.04 },
  docs: { width: "Bredde (m)", height: "Høyde (m)", ...artDocs, depth: "Dybde på blindrammen (m)" },
  build: (p) =>
    framedArt({
      w: p.width,
      h: p.height,
      frame: "none",
      frameMaterial: "oak",
      frameWidth: 0,
      matWidth: 0,
      depth: p.depth,
      art: (w, h) => artwork({ w, h, style: p.style, palette: p.palette, seed: p.seed, image: p.image }),
    }),
});

export const poster = defineProp({
  id: "poster",
  name: "Plakat",
  category: "decor",
  description: "Tynn plakat med plakatlister i tre, smal ramme eller teip. Veggmontert – bruk item.mount. Origo nederst midt, bakside i z=0.",
  params: { width: 0.5, height: 0.7, ...artParams, style: "arches" as ArtStyle, hanger: "wood" as "wood" | "frame" | "tape", hangerMaterial: "oak" as MaterialRef },
  docs: { width: "Bredde (m)", height: "Høyde (m)", ...artDocs, hanger: "wood (plakatlister oppe og nede) | frame (smal aluramme) | tape (bare papiret)", hangerMaterial: "Materiale på lister/ramme" },
  build: (p) => {
    if (p.hanger === "frame") {
      return framedArt({ w: p.width, h: p.height, frame: "thin", frameMaterial: p.hangerMaterial === "oak" ? "black-metal" : p.hangerMaterial, frameWidth: 0.01, matWidth: 0, depth: 0.015, art: (w, h) => artwork({ w, h, style: p.style, palette: p.palette, seed: p.seed, image: p.image }) });
    }
    const parts: Part[] = [group(artwork({ w: p.width, h: p.height, style: p.style, palette: p.palette, seed: p.seed, image: p.image }), { at: [0, 0, 0.003] })];
    if (p.hanger === "wood") {
      for (const y of [-0.008, p.height - 0.008]) parts.push(box([p.width + 0.02, 0.016, 0.012], p.hangerMaterial, { at: [0, y, 0.006], r: 0.003 }));
      parts.push(tube([[-p.width * 0.3, p.height + 0.005, 0.008], [0, p.height + 0.12, 0.004], [p.width * 0.3, p.height + 0.005, 0.008]], 0.0012, "black-matte", { radial: 3, seg: 16 }));
    }
    return parts;
  },
});

export const photoFrame = defineProp({
  id: "photo-frame",
  name: "Fotoramme",
  category: "decor",
  description: "Liten fotoramme. standing=true: står på bord/hylle (bruk item.elevation). standing=false: veggmontert – bruk item.mount (origo nederst midt, bakside i z=0).",
  params: { width: 0.15, height: 0.2, standing: true, ...artParams, style: "landscape-bands" as ArtStyle, palette: "ocean" as Palette, frameMaterial: "black-metal" as MaterialRef, matWidth: 0.02 },
  docs: { width: "Bredde (m)", height: "Høyde (m)", standing: "Står på et bord (true) eller henger på vegg (false)", ...artDocs, frameMaterial: "Rammemateriale", matWidth: "Passepartout (m)" },
  build: (p) => {
    const parts = framedArt({ w: p.width, h: p.height, frame: "thin", frameMaterial: p.frameMaterial, frameWidth: 0.012, matWidth: p.matWidth, depth: 0.015, art: (w, h) => artwork({ w, h, style: p.style, palette: p.palette, seed: p.seed, image: p.image }) });
    if (!p.standing) return parts;
    // Begge føttene står på hylla. Fest støtten i den skrå baksiden.
    const tilt = 12 * Math.PI / 180;
    const hinge = p.height * 0.68;
    return [
      group(parts, { rot: [-12, 0, 0] }),
      rod([0, 0, -p.height * 0.39], [0, hinge * Math.cos(tilt), -hinge * Math.sin(tilt) - 0.003], 0.005, 0.004, p.frameMaterial),
    ];
  },
});

export const galleryWall = defineProp({
  id: "gallery-wall",
  name: "Gallerivegg",
  category: "decor",
  description:
    "Gruppe med innrammede bilder innenfor width × height, i rutenett eller salongoppheng. Veggmontert – bruk item.mount (origo nederst midt på gruppen, bakside i z=0). Bruk `images` for egne bilder (brukes i rekkefølge, resten blir prosedyrale motiver).",
  params: {
    width: 2,
    height: 1.2,
    frames: 7,
    layout: "salon" as "grid" | "salon",
    images: [] as string[],
    palette: "earth" as Palette,
    seed: 1,
    frameMaterial: "black-metal" as MaterialRef,
    /** Bland inn et par rammer i eik/messing. */
    mixFrames: true,
    gap: 0.07,
  },
  docs: {
    width: "Total bredde for gruppen (m)",
    height: "Total høyde for gruppen (m)",
    frames: "Antall rammer",
    layout: "grid (jevnt rutenett) | salon (tilfeldige størrelser, tett pakket)",
    images: "Liste med bilde-URL-er brukt i rekkefølge, f.eks. ['/homes/<id>/assets/a.jpg']",
    palette: "Palett for prosedyrale motiver",
    seed: "Endre for ny komposisjon",
    frameMaterial: "Hovedmateriale på rammene",
    mixFrames: "Variér rammematerialene litt",
    gap: "Minste avstand mellom rammene (m)",
  },
  build: (p) => {
    const rng = seeded(`gallery:${p.seed}`);
    const n = Math.max(1, Math.round(p.frames));
    type Cell = { x: number; y: number; w: number; h: number };
    let cells: Cell[] = [];
    if (p.layout === "grid") {
      const cols = Math.max(1, Math.round(Math.sqrt((n * p.width) / p.height)));
      const rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols);
        const inRow = Math.min(cols, n - r * cols);
        const c = i % cols;
        const cw = p.width / cols;
        const ch = p.height / rows;
        cells.push({ x: -((inRow - 1) * cw) / 2 + c * cw - cw / 2, y: p.height - (r + 1) * ch, w: cw, h: ch });
      }
    } else {
      cells = [{ x: -p.width / 2, y: 0, w: p.width, h: p.height }];
      while (cells.length < n) {
        cells.sort((a, b) => b.w * b.h - a.w * a.h);
        const c = cells.shift()!;
        const t = rng.range(0.38, 0.62);
        if (c.w >= c.h) cells.push({ ...c, w: c.w * t }, { ...c, x: c.x + c.w * t, w: c.w * (1 - t) });
        else cells.push({ ...c, h: c.h * t }, { ...c, y: c.y + c.h * t, h: c.h * (1 - t) });
      }
      cells.sort((a, b) => b.y - a.y || a.x - b.x);
    }
    const mats: MaterialRef[] = p.mixFrames ? [p.frameMaterial, p.frameMaterial, "oak", "brass", "white-matte"] : [p.frameMaterial];
    const parts: Part[] = [];
    cells.forEach((c, i) => {
      const shrink = p.layout === "salon" ? rng.range(0, 0.18) : 0;
      const portrait = c.h > c.w;
      const fw = Math.max(0.08, (c.w - p.gap) * (portrait ? 1 : 1 - shrink));
      const fh = Math.max(0.08, (c.h - p.gap) * (portrait ? 1 - shrink : 1));
      const img = p.images[i] ?? "";
      const style = ART_STYLES[Math.floor(rng.next() * ART_STYLES.length)];
      const mw = rng.next() < 0.4 ? Math.min(fw, fh) * 0.1 : 0;
      parts.push(
        group(
          framedArt({ w: fw, h: fh, frame: "thin", frameMaterial: mats[i % mats.length], frameWidth: 0.02, matWidth: img ? 0 : mw, art: (w, h) => artwork({ w, h, style, palette: p.palette, seed: `${p.seed}-${i}`, image: img }) }),
          { at: [c.x + c.w / 2, c.y + (c.h - fh) / 2, 0] },
        ),
      );
    });
    return parts;
  },
});

export const wallTextile = defineProp({
  id: "wall-textile",
  name: "Veggteppe",
  category: "decor",
  description: "Vevd veggteppe/tapestry som henger fra en trestang, med frynser nederst. Veggmontert – bruk item.mount (origo nederst midt, bakside i z=0).",
  params: { width: 0.9, height: 1.2, material: "rug-berber" as MaterialRef, rodMaterial: "oak" as MaterialRef, fringe: 0.08, fringeColor: "#e9e1d2" },
  docs: { width: "Bredde (m)", height: "Høyde inkl. stang (m)", material: "Tekstil/mønster, f.eks. rug-berber, rug-stripes, rug-checker, wool-ochre, eller { image: '...' }", rodMaterial: "Stangmateriale", fringe: "Frynselengde (m), 0 = ingen", fringeColor: "Frynsefarge" },
  build: (p) => {
    const parts: Part[] = [];
    const top = p.height - 0.03;
    const fh = top - p.fringe;
    const n = Math.max(3, Math.round(p.width / 0.12));
    const pts: Vec2[] = [];
    rep(n * 6 + 1, (k) => {
      const x = -p.width / 2 + (p.width * k) / (n * 6);
      pts.push([x, 0.012 + 0.008 * Math.sin((k / 6) * Math.PI * 2)]);
    });
    const back = [...pts].reverse().map(([x, y]) => [x, y - 0.006] as Vec2);
    // Ekstrudert bølget flate (vertikal): form i XY = (x, -z), ekstrudert langs høyden
    parts.push(extrude([...pts, ...back], fh, p.material, { at: [0, p.fringe + fh / 2, 0], rot: [90, 0, 0], uv: "fit" }));
    parts.push(cyl(0.012, p.width + 0.16, p.rodMaterial, { at: [-p.width / 2 - 0.08, top, 0.02], rot: [0, 0, -90], seg: 12 }));
    parts.push(tube([[-p.width / 2, top + 0.01, 0.02], [0, top + 0.16, 0.01], [p.width / 2, top + 0.01, 0.02]], 0.0015, matte("#c9b99a"), { radial: 3, seg: 16 }));
    if (p.fringe > 0) {
      const m = Math.round(p.width / 0.025);
      rep(m, (i) => parts.push(box([0.006, p.fringe, 0.004], matte(p.fringeColor), { at: [-p.width / 2 + (p.width * (i + 0.5)) / m, 0.0, 0.014] })));
    }
    return parts;
  },
});

export const wallPlates = defineProp({
  id: "wall-plates",
  name: "Dekorative tallerkener",
  category: "decor",
  description: "Gruppe med dekorative tallerkener på veggen. Veggmontert – bruk item.mount (origo nederst midt på gruppen, bakside i z=0).",
  params: { count: 5, size: 0.26, spread: 0.8, palette: "sage" as Palette, material: "" as MaterialRef, seed: 1 },
  docs: { count: "Antall tallerkener", size: "Diameter på største tallerken (m)", spread: "Ca. bredde/høyde på gruppen (m)", palette: "Fargepalett for tallerkenene", material: "Overstyr materialet på alle (f.eks. ceramic)", seed: "Ny komposisjon" },
  build: (p) => {
    const rng = seeded(`plates:${p.seed}`);
    const pal = PALETTES[p.palette] ?? PALETTES.sage;
    const parts: Part[] = [];
    const n = Math.max(1, Math.round(p.count));
    const S = p.spread;
    for (let i = 0; i < n; i++) {
      const d = p.size * (i === 0 ? 1 : rng.range(0.45, 0.85));
      const a = i * 137.5 * (Math.PI / 180);
      const r = i === 0 ? 0 : (S / 2 - d / 2) * Math.sqrt(i / n) * 1.2;
      const x = clamp(Math.cos(a) * r, -S / 2 + d / 2, S / 2 - d / 2);
      const y = clamp(S / 2 + Math.sin(a) * r, d / 2, S - d / 2);
      const R = d / 2;
      const col: MaterialRef = p.material || { base: "ceramic", color: pal[i % pal.length] };
      const prof: Vec2[] = [[0, 0], [R * 0.6, 0], [R * 0.65, 0.006], [R * 0.95, 0.018], [R, 0.02]];
      parts.push(lathe(prof, col, { seg: 36, at: [x, y, 0], rot: [90, 0, 0] }));
      parts.push(cyl(R * 0.55, 0.002, { base: "ceramic", color: pal[(i + 2) % pal.length] }, { at: [x, y, 0.0045], rot: [90, 0, 0], seg: 32 }));
    }
    return parts;
  },
});

export const shelfLedge = defineProp({
  id: "shelf-ledge",
  name: "Bildelist",
  category: "decor",
  description: "Bildehylle/bildelist med bilder som står lent mot veggen. Veggmontert – bruk item.mount (origo nederst midt på listen, bakside i z=0).",
  params: { length: 1.2, depth: 0.1, frames: 3, material: "oak" as MaterialRef, frameMaterial: "black-metal" as MaterialRef, images: [] as string[], palette: "sage" as Palette, seed: 1, vase: true },
  docs: { length: "Listelengde (m)", depth: "Dybde (m)", frames: "Antall bilder på listen", material: "Listemateriale", frameMaterial: "Rammemateriale", images: "Egne bilde-URL-er i rekkefølge", palette: "Palett for prosedyrale motiver", vase: "Liten vase på listen" },
  build: (p) => {
    const rng = seeded(`ledge:${p.seed}`);
    const parts: Part[] = [box([p.length, 0.035, p.depth], p.material, { at: [0, 0, p.depth / 2], r: 0.003 }), box([p.length, 0.025, 0.012], p.material, { at: [0, 0.035, p.depth - 0.006], r: 0.003 })];
    const n = Math.max(0, Math.round(p.frames));
    let x = -p.length / 2 + 0.04;
    const avail = p.length - 0.08 - (p.vase ? 0.12 : 0);
    for (let i = 0; i < n; i++) {
      const w = (avail / n) * rng.range(0.7, 0.95);
      const h = w * rng.range(1.1, 1.4);
      const style = ART_STYLES[Math.floor(rng.next() * ART_STYLES.length)];
      const frame = framedArt({ w, h, frame: "thin", frameMaterial: i % 2 ? "oak" : p.frameMaterial, frameWidth: 0.015, matWidth: Math.min(w, h) * 0.1, depth: 0.02, art: (aw, ah) => artwork({ w: aw, h: ah, style, palette: p.palette, seed: `${p.seed}-${i}`, image: p.images[i] ?? "" }) });
      parts.push(group(frame, { at: [x + w / 2, 0.035, 0.02 + (i % 2) * 0.03], rot: [-6, 0, 0] }));
      x += avail / n;
    }
    if (p.vase) {
      parts.push(lathe([[0, 0], [0.035, 0], [0.045, 0.05], [0.02, 0.11], [0.015, 0.14], [0.012, 0.14]], "ceramic-black", { at: [p.length / 2 - 0.08, 0.035, p.depth * 0.55], seg: 20 }));
      parts.push(tube([[p.length / 2 - 0.08, 0.1, p.depth * 0.55], [p.length / 2 - 0.1, 0.25, p.depth * 0.55], [p.length / 2 - 0.15, 0.33, p.depth * 0.6]], 0.002, "bark", { radial: 3, seg: 12 }));
    }
    return parts;
  },
});

type MirrorShape = "rect" | "round" | "arch" | "organic" | "pill";

function mirrorOutline(shape: MirrorShape, w: number, h: number, seed: number | string): Vec2[] {
  if (shape === "round") return ellipse(w, h, 64).map(([x, y]) => [x, y + h / 2] as Vec2);
  if (shape === "pill") return roundedRect(w, h, w / 2, 12).map(([x, y]) => [x, y + h / 2] as Vec2);
  if (shape === "arch") {
    const pts: Vec2[] = [[w / 2, 0], [w / 2, h - w / 2]];
    rep(25, (k) => {
      const a = (k / 24) * Math.PI;
      pts.push([(Math.cos(a) * w) / 2, h - w / 2 + (Math.sin(a) * w) / 2]);
    });
    pts.push([-w / 2, 0]);
    return pts;
  }
  if (shape === "organic") {
    const rng = seeded(`mirror:${seed}`);
    const k1 = rng.range(0, 6);
    const k2 = rng.range(0, 6);
    return rep(64, (i) => {
      const a = (i / 64) * Math.PI * 2;
      const r = 1 + 0.07 * Math.sin(a * 2 + k1) + 0.05 * Math.sin(a * 3 + k2);
      return [(Math.cos(a) * r * w) / 2.15, h / 2 + (Math.sin(a) * r * h) / 2.15] as Vec2;
    });
  }
  return roundedRect(w, h, 0.01, 2).map(([x, y]) => [x, y + h / 2] as Vec2);
}
function inset(pts: Vec2[], w: number, h: number, d: number): Vec2[] {
  const cy = h / 2;
  const sx = (w / 2 - d) / (w / 2);
  const sy = (h / 2 - d) / (h / 2);
  return pts.map(([x, y]) => [x * sx, cy + (y - cy) * sy] as Vec2);
}

export const mirrorWall = defineProp({
  id: "mirror-wall",
  name: "Speil",
  category: "decor",
  description: "Veggspeil med ramme. Veggmontert – bruk item.mount (origo nederst midt, bakside i z=0). For et gulvspeil som står på gulvet: elevation 0 og høyde ~1.7–1.9.",
  params: { shape: "arch" as MirrorShape, width: 0.6, height: 1.2, frameWidth: 0.03, frameMaterial: "brass" as MaterialRef, seed: 1, reflect: false },
  docs: { shape: "rect | round | arch (buet topp) | organic (organisk form) | pill (stadion)", width: "Bredde (m)", height: "Høyde (m)", frameWidth: "Rammebredde (m), 0 = rammeløst", frameMaterial: "Rammemateriale: brass, oak, black-metal, rattan …", seed: "Variasjon for organic", reflect: "Vis rommet i speilet i Inne-modus" },
  build: (p) => {
    const out = mirrorOutline(p.shape, p.width, p.height, p.seed);
    const fw = p.frameWidth;
    const parts: Part[] = [];
    if (fw > 0.001) {
      const inner = inset(out, p.width, p.height, fw);
      parts.push(extrude(out, 0.03, p.frameMaterial, { holes: [[...inner].reverse()], at: [0, 0, 0.015], bevel: 0.004 }));
      parts.push(extrude(inset(out, p.width, p.height, fw * 0.6), 0.008, "mirror", { at: [0, 0, 0.02] }));
    } else {
      parts.push(extrude(out, 0.01, "mirror", { at: [0, 0, 0.005], bevel: 0.002 }));
    }
    return parts;
  },
});

export const wallSculpture = defineProp({
  id: "wall-sculpture",
  name: "Veggskulptur",
  category: "decor",
  description: "Tredimensjonal veggdekor. Veggmontert – bruk item.mount (origo nederst midt, bakside i z=0).",
  params: { style: "discs" as "discs" | "rings" | "waves", size: 0.8, material: "" as MaterialRef, seed: 1 },
  docs: { style: "discs (sky av messingskiver) | rings (overlappende ringer) | waves (bølgende treribber)", size: "Omtrentlig bredde/høyde (m)", material: "Materiale. Tom = stilens standard", seed: "Variasjon" },
  build: (p) => {
    const rng = seeded(`ws:${p.seed}`);
    const S = p.size;
    const parts: Part[] = [];
    if (p.style === "rings") {
      const m = p.material || "black-metal";
      rep(3, (i) => {
        const R = S * rng.range(0.22, 0.35);
        const c: Vec3 = [rng.range(-S * 0.2, S * 0.2), S / 2 + rng.range(-S * 0.15, S * 0.15), 0.02 + i * 0.012];
        parts.push(tube(rep(40, (k) => {
          const a = (k / 40) * Math.PI * 2;
          return [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2]] as Vec3;
        }), 0.006, m, { closed: true, radial: 6, seg: 64 }));
      });
    } else if (p.style === "waves") {
      const m = p.material || "oak";
      const n = 9;
      rep(n, (i) => {
        const x = -S / 2 + (S * (i + 0.5)) / n;
        const path: Vec3[] = rep(9, (k) => [x, (S * k) / 8, 0.02 + 0.03 * Math.sin((k / 8) * Math.PI * 2 + i * 0.5)] as Vec3);
        parts.push(tube(path, S / n / 3, m, { radial: 6, seg: 32 }));
      });
    } else {
      const m = p.material || "brushed-brass";
      rep(14, (i) => {
        const d = S * rng.range(0.08, 0.24);
        const a = i * 137.5 * (Math.PI / 180);
        const r = (S / 2 - d / 2) * Math.sqrt((i + 0.5) / 14);
        parts.push(cyl(d / 2, 0.006, m, { at: [Math.cos(a) * r, S / 2 + Math.sin(a) * r, 0.01 + (i % 3) * 0.006], rot: [90, 0, 0], seg: 28 }));
        parts.push(cyl(0.004, 0.015, "black-metal", { at: [Math.cos(a) * r, S / 2 + Math.sin(a) * r, 0], rot: [90, 0, 0], seg: 6 }));
      });
    }
    return parts;
  },
});

export const neonSign = defineProp({
  id: "neon-sign",
  name: "Neonskilt",
  category: "decor",
  description: "Selvlysende neonrør-motiv på klar akrylplate. Veggmontert – bruk item.mount (origo nederst midt, bakside i z=0).",
  params: { motif: "squiggle" as "squiggle" | "heart" | "moon" | "circle" | "smile", size: 0.6, color: "#ff5fa2", backplate: true, intensity: 0.5 },
  docs: { motif: "squiggle | heart | moon | circle | smile", size: "Bredde (m)", color: "Lysfarge (#hex)", backplate: "Klar akrylplate bak", intensity: "Lysstyrke når mørkt" },
  build: (p) => {
    const S = p.size;
    const z = 0.03;
    const glow: MaterialRef = { color: p.color, emissive: p.color, emissiveIntensity: 2.2, roughness: 0.4 };
    const paths: Vec3[][] = [];
    const P = (x: number, y: number): Vec3 => [x * S, S / 2 + y * S, z];
    if (p.motif === "heart") {
      paths.push(rep(48, (k) => {
        const t = (k / 48) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        return P(x / 36, y / 36);
      }));
    } else if (p.motif === "moon") {
      const outer = rep(25, (k) => {
        const a = Math.PI * 0.5 + (k / 24) * Math.PI;
        return P(Math.cos(a) * 0.4, Math.sin(a) * 0.4);
      });
      const inner = rep(25, (k) => {
        const a = Math.PI * 1.35 - (k / 24) * Math.PI * 0.7;
        return P(0.18 + Math.cos(a) * 0.48, Math.sin(a) * 0.48);
      });
      paths.push([...outer, ...inner.slice(1, -1)]);
    } else if (p.motif === "circle") {
      paths.push(rep(48, (k) => P(Math.cos((k / 48) * Math.PI * 2) * 0.42, Math.sin((k / 48) * Math.PI * 2) * 0.42)));
    } else if (p.motif === "smile") {
      paths.push(rep(48, (k) => P(Math.cos((k / 48) * Math.PI * 2) * 0.42, Math.sin((k / 48) * Math.PI * 2) * 0.42)));
      paths.push(rep(13, (k) => P(-0.22 + (0.44 * k) / 12, -0.1 - Math.sin((k / 12) * Math.PI) * 0.12)));
      paths.push([P(-0.13, 0.12), P(-0.13, 0.2)]);
      paths.push([P(0.13, 0.12), P(0.13, 0.2)]);
    } else {
      paths.push(rep(40, (k) => P(-0.45 + (0.9 * k) / 39, Math.sin((k / 39) * Math.PI * 4) * 0.12 + ((k / 39) - 0.5) * 0.15)));
    }
    const parts: Part[] = paths.map((path, i) => tube(path, Math.max(0.004, S * 0.009), glow, { radial: 8, seg: path.length * 4, closed: p.motif !== "squiggle" && p.motif !== "moon" && i === 0, noShadow: true }));
    if (p.backplate) parts.push(box([S * 1.05, S * 1.05, 0.008], { base: "glass", opacity: 0.15 }, { at: [0, -S * 0.025, 0.012], r: 0.003, noShadow: true }));
    parts.push(light({ at: [0, S / 2, 0.15], color: p.color, intensity: p.intensity, distance: 3 }));
    return parts;
  },
});

export const clock = defineProp({
  id: "clock",
  name: "Klokke",
  category: "decor",
  description: "Klokke. wall-*: veggmontert – bruk item.mount (origo nederst midt, bakside i z=0). table: bordklokke på fot (bruk item.elevation).",
  params: { style: "wall-round" as "wall-round" | "wall-minimal" | "table", diameter: 0.35, face: "white-matte" as MaterialRef, frame: "oak" as MaterialRef, hands: "black-matte" as MaterialRef, time: "10:10" },
  docs: { style: "wall-round (tallmarkeringer og ramme) | wall-minimal (kun streker og visere) | table (liten bordklokke)", diameter: "Diameter (m)", face: "Urskive", frame: "Ramme/kasse", hands: "Visere og markeringer", time: "Klokkeslett viserne viser, f.eks. '10:10'" },
  build: (p) => {
    const D = p.style === "table" ? Math.min(p.diameter, 0.16) : p.diameter;
    const R = D / 2;
    const [hh, mm] = p.time.split(":").map((v) => Number(v) || 0);
    const face: Part[] = [];
    const frameD = p.style === "wall-minimal" ? 0.012 : 0.04;
    if (p.style !== "wall-minimal") face.push(cyl(R, frameD, p.frame, { rot: [90, 0, 0], seg: 48 }));
    face.push(cyl(R * (p.style === "wall-minimal" ? 1 : 0.9), 0.004, p.face, { at: [0, 0, frameD - 0.002], rot: [90, 0, 0], seg: 48 }));
    const zf = frameD + 0.003;
    rep(12, (i) => {
      const a = (i / 12) * 360;
      const len = i % 3 === 0 ? R * 0.14 : R * 0.07;
      face.push(group([box([R * 0.025, len, 0.002], p.hands, { at: [0, R * 0.8 - len, 0] })], { at: [0, 0, zf], rot: [0, 0, -a] }));
    });
    face.push(group([box([R * 0.05, R * 0.5, 0.003], p.hands, { at: [0, -R * 0.08, 0] })], { at: [0, 0, zf + 0.003], rot: [0, 0, -((hh % 12) + mm / 60) * 30] }));
    face.push(group([box([R * 0.03, R * 0.75, 0.003], p.hands, { at: [0, -R * 0.08, 0] })], { at: [0, 0, zf + 0.007], rot: [0, 0, -mm * 6] }));
    face.push(cyl(R * 0.04, 0.012, p.hands, { at: [0, 0, zf], rot: [90, 0, 0], seg: 12 }));
    if (p.style === "table") {
      return [box([D * 0.8, 0.02, 0.06], p.frame, { r: 0.004 }), group(face, { at: [0, 0.02 + R, -frameD / 2], rot: [-5, 0, 0] })];
    }
    return [group(face, { at: [0, R, 0] })];
  },
});

// ─── Tekstiler ───────────────────────────────────────────────────────────────

export const rug = defineProp({
  id: "rug",
  name: "Teppe",
  category: "textiles",
  description: "Gulvteppe. Mønstrede tepper (rug-persian, rug-berber, rug-stripes, rug-checker eller { image }) strekkes over hele teppet; ensfargede/tuftede materialer flislegges.",
  params: { shape: "rect" as "rect" | "round" | "oval" | "runner", width: 2, length: 3, material: "rug-berber" as MaterialRef, thickness: 0.012, fringe: false, fringeColor: "#ebe3d3" },
  docs: {
    shape: "rect | round (diameter = width) | oval | runner (smal løper: bredde maks 0.9 m)",
    width: "Bredde langs x (m)",
    length: "Lengde langs z (m)",
    material: "rug-berber, rug-persian, rug-stripes, rug-checker, rug-wool-natural, carpet-grey, eller { image: '/homes/<id>/assets/teppe.jpg' }",
    thickness: "Tykkelse (m)",
    fringe: "Frynser på kortendene",
  },
  build: (p) => {
    let w = p.width;
    let l = p.length;
    if (p.shape === "runner") {
      w = Math.min(w, 0.9);
      l = Math.max(l, w * 2.5);
    }
    if (p.shape === "round") l = w;
    const t = p.thickness;
    const parts: Part[] = [];
    if (p.shape === "round" || p.shape === "oval") {
      parts.push(extrude(ellipse(w, l, 72), t, p.material, { at: [0, t / 2, 0], rot: [-90, 0, 0] }));
    } else {
      parts.push(box([w, t, l], p.material, { r: Math.min(0.004, t / 2.5) }));
    }
    if (p.fringe && p.shape !== "round" && p.shape !== "oval") {
      const n = Math.round(w / 0.03);
      for (const s of [-1, 1]) {
        rep(n, (i) => parts.push(box([0.008, 0.003, 0.05], matte(p.fringeColor), { at: [-w / 2 + (w * (i + 0.5)) / n, 0, s * (l / 2 + 0.022)], noShadow: true })));
      }
    }
    return parts;
  },
});

export const curtains = defineProp({
  id: "curtains",
  name: "Gardiner",
  category: "textiles",
  description:
    "Gardiner med stang. Veggmontert – bruk item.mount (origo nederst midt = underkant gardin, bakside/braketter i z=0). `height` = fra underkant til stanga. `open` 0 = trukket for, 1 = helt trukket fra (samlet ved sidene).",
  params: {
    width: 2.2,
    height: 2.5,
    open: 0.7,
    panels: "pair" as "pair" | "left" | "right",
    material: "linen-white" as MaterialRef,
    /** Foldedybde (m). */
    foldDepth: 0.05,
    rod: true,
    rodMaterial: "black-metal" as MaterialRef,
  },
  docs: {
    width: "Stangbredde/dekket bredde (m)",
    height: "Høyde fra underkant gardin til stang (m). Gulvlange gardiner: elevation 0 og height = stanghøyde",
    open: "0 = helt trukket for, 1 = helt trukket fra",
    panels: "pair (to lengder) | left | right (én lengde, samlet på den siden)",
    material: "Stoff: linen-white, linen-beige, velvet-green … Tynt/gjennomsiktig: { base: 'linen-white', opacity: 0.55 }",
    foldDepth: "Hvor dype foldene er (m)",
    rod: "Vis gardinstang",
  },
  build: (p) => {
    const parts: Part[] = [];
    const W = p.width;
    const H = p.height;
    const zc = 0.09;
    if (p.rod) {
      parts.push(cyl(0.012, W + 0.16, p.rodMaterial, { at: [-W / 2 - 0.08, H + 0.03, zc], rot: [0, 0, -90], seg: 12 }));
      for (const s of [-1, 1]) {
        parts.push(sphere(0.022, p.rodMaterial, { at: [s * (W / 2 + 0.09), H + 0.03, zc], seg: 12 }));
        parts.push(cyl(0.008, zc, p.rodMaterial, { at: [s * (W / 2 - 0.05), H + 0.03, 0], rot: [90, 0, 0], seg: 8 }));
      }
    }
    const open = clamp(p.open, 0, 1);
    const panelDefs: { side: number; full: number }[] = [];
    if (p.panels === "pair") panelDefs.push({ side: -1, full: W / 2 }, { side: 1, full: W / 2 });
    else panelDefs.push({ side: p.panels === "left" ? -1 : 1, full: W });
    for (const pd of panelDefs) {
      const pw = Math.max(0.14, pd.full * (1 - open * 0.85));
      const folds = Math.max(3, Math.round((pd.full * 1.8) / 0.16));
      const A = clamp(p.foldDepth * (0.5 + (pd.full / pw) * 0.35), 0.01, 0.14);
      const k = folds * 8;
      const front: Vec2[] = rep(k + 1, (i) => {
        const x = -pw / 2 + (pw * i) / k;
        return [x, A * Math.sin((i / 8) * Math.PI * 2)] as Vec2;
      });
      const back = [...front].reverse().map(([x, y]) => [x, y - 0.006] as Vec2);
      const cx = pd.side * (W / 2 - pw / 2);
      const hh = H - 0.01;
      parts.push(extrude([...front, ...back], hh, p.material, { at: [cx, hh / 2, zc], rot: [90, 0, 0] }));
    }
    return parts;
  },
});

export const cushion = defineProp({
  id: "cushion",
  name: "Pute",
  category: "textiles",
  description: "Pyntepute eller gulvpute. Legg på sofa/seng med item.elevation (setehøyde) og `lean` for å lene den bakover.",
  params: { style: "square" as "square" | "lumbar" | "round" | "floor", size: 0.5, fabric: "linen-rust" as MaterialRef, lean: 0, piping: false, pipingMaterial: "linen-beige" as MaterialRef },
  docs: { style: "square (45–50 cm) | lumbar (avlang) | round | floor (stor gulvpute)", size: "Bredde (m)", fabric: "Stoff", lean: "Lener puten bakover i grader (0 = står rett, 90 = ligger flatt)", piping: "Kantbånd", pipingMaterial: "Materiale på kantbånd" },
  build: (p) => {
    const S = p.size;
    let w = S;
    let h = S;
    let t = S * 0.28;
    if (p.style === "lumbar") {
      h = S * 0.55;
      t = S * 0.22;
    }
    if (p.style === "floor") {
      h = 0.18;
      t = S;
      const parts: Part[] = [box([w, h, t], p.fabric, { r: 0.07 })];
      parts.push(cyl(0.025, 0.012, p.pipingMaterial, { at: [0, h - 0.008, 0], seg: 12 }));
      return parts;
    }
    const parts: Part[] = [];
    if (p.style === "round") parts.push(sphere(S / 2, p.fabric, { at: [0, S / 2, 0], scale: [1, 1, 0.32], seg: 24 }));
    else parts.push(box([w, h, t], p.fabric, { r: Math.min(t * 0.48, 0.09), at: [0, 0, 0] }));
    if (p.piping && p.style !== "round") {
      const z = 0;
      const ring: Vec3[] = [[-w / 2 + 0.03, 0.03, z], [w / 2 - 0.03, 0.03, z], [w / 2 - 0.03, h - 0.03, z], [-w / 2 + 0.03, h - 0.03, z]];
      parts.push(tube(ring, 0.006, p.pipingMaterial, { closed: true, radial: 5, seg: 40 }));
    }
    return [group(parts, { rot: [-p.lean, 0, 0], at: [0, 0, 0] })];
  },
});

export const throwBlanket = defineProp({
  id: "throw-blanket",
  name: "Pledd",
  category: "textiles",
  description: "Pledd. folded = sammenbrettet bunke (på seng, benk eller kurv). draped = drapert over en kant (stol-/sofaarm) med fall ned på begge sider. Bruk item.elevation for å legge det på et møbel.",
  params: { style: "folded" as "folded" | "draped", width: 0.5, material: "wool-ochre" as MaterialRef, dropHeight: 0.5, fringe: true },
  docs: { style: "folded | draped", width: "Bredde (m) på det sammenbrettede/draperte pleddet", material: "Stoff: wool-ochre, wool-grey, boucle-cream, linen-rust …", dropHeight: "Draped: hvor langt pleddet henger ned (m); origo = toppen av kanten det henger over", fringe: "Frynser i endene" },
  build: (p) => {
    const parts: Part[] = [];
    if (p.style === "draped") {
      const D = p.dropHeight;
      const pts: Vec2[] = [];
      rep(7, (i) => pts.push([-0.1 - 0.01 * Math.sin(i), -D + (D * i) / 6]));
      rep(7, (i) => {
        const a = Math.PI - (i / 6) * Math.PI;
        pts.push([Math.cos(a) * 0.1, 0.012 + Math.sin(a) * 0.04]);
      });
      rep(7, (i) => pts.push([0.1 + 0.012 * Math.sin(i * 1.3), -((D * 0.7) * i) / 6]));
      const outer = pts;
      const inner = [...pts].reverse().map(([x, y]) => [x * 0.88, y - 0.01] as Vec2);
      parts.push(extrude([...outer, ...inner], p.width, p.material, { at: [0, 0, 0], bevel: 0.004 }));
      if (p.fringe) rep(Math.round(p.width / 0.03), (i) => parts.push(box([0.005, 0.05, 0.004], p.material, { at: [-0.1, -D - 0.05, -p.width / 2 + 0.015 + i * 0.03] })));
      return parts;
    }
    const L = p.width * 0.75;
    rep(3, (i) => parts.push(box([p.width - i * 0.004, 0.028, L - i * 0.006], p.material, { at: [0, i * 0.026, 0], r: 0.012, rot: [0, i * 1.5, 0] })));
    parts.push(cyl(0.03, p.width - 0.01, p.material, { at: [-(p.width - 0.01) / 2, 0.04, L / 2 - 0.02], rot: [0, 0, -90], seg: 14 }));
    if (p.fringe) rep(Math.round(p.width / 0.03), (i) => parts.push(box([0.005, 0.003, 0.05], p.material, { at: [-p.width / 2 + 0.015 + i * 0.03, 0, -L / 2 - 0.02] })));
    return parts;
  },
});

// ─── Pyntegjenstander ─────────────────────────────────────────────────────────

const BOOK_COLORS = ["#8c3b2f", "#2f4a5c", "#c9b38a", "#3e5b45", "#e7dfcf", "#b5653d", "#1f1f22", "#7e8a96", "#d1a54f", "#5b3a4a", "#efe9de"];

export const books = defineProp({
  id: "books",
  name: "Bøker",
  category: "decor",
  description: "Bøker i rad (i hylle) eller stablet (på bord). Origo = midt på bunnen. Plasser i hylle med item.elevation.",
  params: { arrangement: "row" as "row" | "stack" | "mixed", count: 12, seed: 1, bookends: false, bookendMaterial: "black-metal" as MaterialRef, colors: [] as string[] },
  docs: { arrangement: "row (stående rad langs x) | stack (liggende bunke) | mixed (rad + liten bunke)", count: "Antall bøker", seed: "Variasjon i størrelse/farge", bookends: "Bokstøtter i endene (row)", colors: "Egne ryggfarger (#hex-liste). Tom = dempet blanding" },
  build: (p) => {
    const rng = seeded(`books:${p.seed}`);
    const cols = p.colors.length ? p.colors : BOOK_COLORS;
    const parts: Part[] = [];
    const n = Math.max(1, Math.round(p.count));
    const mk = () => ({ h: rng.range(0.19, 0.29), d: rng.range(0.13, 0.2), t: rng.range(0.018, 0.045), c: rng.pick(cols) });
    const stack = (x: number, m: number) => {
      let y = 0;
      for (let i = 0; i < m; i++) {
        const b = mk();
        parts.push(box([b.h, b.t, b.d], matte(b.c), { at: [x + rng.range(-0.01, 0.01), y, rng.range(-0.01, 0.01)], rot: [0, rng.range(-8, 8), 0], r: 0.002 }));
        parts.push(box([b.h - 0.006, b.t - 0.006, b.d - 0.004], matte("#f3eee2"), { at: [x + 0.004, y + 0.003, 0.004], rot: [0, 0, 0] }));
        y += b.t;
      }
    };
    if (p.arrangement === "stack") {
      stack(0, n);
      return parts;
    }
    const rowN = p.arrangement === "mixed" ? Math.max(1, n - 4) : n;
    const list = rep(rowN, mk);
    const total = list.reduce((s, b) => s + b.t, 0);
    let x = -total / 2;
    list.forEach((b, i) => {
      const lean = i === rowN - 1 && !p.bookends ? 8 : 0;
      parts.push(box([b.t, b.h, b.d], matte(b.c), { at: [x + b.t / 2, 0, -0.1 + b.d / 2], rot: [0, 0, -lean], r: 0.002 }));
      x += b.t;
    });
    if (p.bookends) {
      for (const s of [-1, 1]) {
        parts.push(box([0.004, 0.16, 0.12], p.bookendMaterial, { at: [s * (total / 2 + 0.002), 0, -0.04] }));
        parts.push(box([0.06, 0.003, 0.12], p.bookendMaterial, { at: [s * (total / 2 - 0.03), 0, -0.04] }));
      }
    }
    if (p.arrangement === "mixed") stack(total / 2 + 0.16, 4);
    return parts;
  },
});

type VaseStyle = "bulb" | "bottle" | "cylinder" | "amphora" | "bud" | "ribbed";

export function vaseProfile(style: VaseStyle, H: number): Vec2[] {
  const R = H * 0.33;
  switch (style) {
    case "bottle":
      return [[0, 0], [R * 0.8, 0], [R, H * 0.15], [R, H * 0.55], [R * 0.3, H * 0.78], [R * 0.25, H], [R * 0.2, H], [R * 0.2, H * 0.85]];
    case "cylinder":
      return [[0, 0], [R * 0.75, 0], [R * 0.75, H], [R * 0.68, H], [R * 0.68, 0.01]];
    case "amphora":
      return [[0, 0], [R * 0.4, 0], [R * 0.45, H * 0.08], [R * 1.05, H * 0.45], [R * 0.6, H * 0.8], [R * 0.45, H * 0.9], [R * 0.6, H], [R * 0.5, H], [R * 0.4, H * 0.88]];
    case "bud":
      return [[0, 0], [R * 0.55, 0], [R * 0.7, H * 0.25], [R * 0.25, H * 0.75], [R * 0.15, H], [R * 0.1, H], [R * 0.1, H * 0.85]];
    case "ribbed":
      return [[0, 0], [R * 0.7, 0], ...rep(11, (i) => [R * (0.9 + 0.06 * Math.cos(i * Math.PI)) - Math.abs(i - 5) * R * 0.02, H * (0.05 + i * 0.09)] as Vec2), [R * 0.55, H], [R * 0.48, H], [R * 0.48, H * 0.9]];
    default:
      return [[0, 0], [R * 0.6, 0], [R * 1.1, H * 0.4], [R * 0.75, H * 0.8], [R * 0.4, H * 0.92], [R * 0.48, H], [R * 0.4, H], [R * 0.35, H * 0.92]];
  }
}

export const vase = defineProp({
  id: "vase",
  name: "Vase",
  category: "decor",
  description: "Dekorativ vase (uten blomster – se flower-vase for vase med blomster/greiner). Plasser på møbler med item.elevation.",
  params: { style: "amphora" as VaseStyle, height: 0.3, material: "ceramic-sand" as MaterialRef, branch: false },
  docs: { style: "bulb | bottle | cylinder | amphora | bud (liten knoppvase) | ribbed (riflet)", height: "Høyde (m)", material: "ceramic, ceramic-sand, ceramic-black, ceramic-terracotta, glass, brass …", branch: "En enkel tørket gren i vasen" },
  build: (p) => {
    const parts: Part[] = [lathe(vaseProfile(p.style, p.height), p.material, { seg: 36 })];
    if (p.branch) {
      const H = p.height;
      parts.push(tube([[0, H * 0.5, 0], [0, H, 0], [H * 0.15, H * 1.8, 0.02], [H * 0.4, H * 2.4, -0.03]], 0.003, "bark", { radial: 4, seg: 24 }));
      parts.push(rod([H * 0.12, H * 1.6, 0.02], [-H * 0.2, H * 2.1, 0.05], 0.002, 0.0015, "bark", 4));
    }
    return parts;
  },
});

export const bowl = defineProp({
  id: "bowl",
  name: "Skål",
  category: "decor",
  description: "Dekorativ skål eller fruktskål. Plasser på bord med item.elevation.",
  params: { style: "low" as "low" | "deep" | "footed", diameter: 0.3, material: "ceramic" as MaterialRef, contents: "none" as "none" | "fruit" | "lemons" | "apples" | "oranges", seed: 1 },
  docs: { style: "low (lav og vid) | deep (dyp) | footed (på fot)", diameter: "Diameter (m)", material: "Materiale", contents: "none | fruit (blandet) | lemons | apples | oranges" },
  build: (p) => {
    const R = p.diameter / 2;
    const rng = seeded(`bowl:${p.seed}`);
    let prof: Vec2[];
    let inner = R * 0.25;
    if (p.style === "deep") {
      prof = [[0, 0], [R * 0.45, 0], [R * 0.8, R * 0.4], [R, R * 0.75], [R * 0.95, R * 0.75], [R * 0.75, R * 0.4], [R * 0.4, R * 0.08], [0, R * 0.08]];
      inner = R * 0.15;
    } else if (p.style === "footed") {
      prof = [[0, 0], [R * 0.35, 0], [R * 0.3, R * 0.25], [R * 0.6, R * 0.32], [R, R * 0.55], [R * 0.96, R * 0.56], [R * 0.55, R * 0.38], [0, R * 0.35]];
      inner = R * 0.39;
    } else {
      prof = [[0, 0], [R * 0.5, 0], [R * 0.85, R * 0.18], [R, R * 0.32], [R * 0.96, R * 0.33], [R * 0.8, R * 0.2], [R * 0.45, R * 0.06], [0, R * 0.06]];
      inner = R * 0.07;
    }
    const parts: Part[] = [lathe(prof, p.material, { seg: 40 })];
    if (p.contents !== "none") {
      const kinds: { mat: MaterialRef; r: number; sy: number }[] = [];
      const lemon = { mat: { base: "ceramic", color: "#e8c93a", roughness: 0.5 } as MaterialRef, r: 0.032, sy: 1.25 };
      const apple = { mat: { base: "ceramic", color: "#b8352b", roughness: 0.4 } as MaterialRef, r: 0.038, sy: 0.9 };
      const orange = { mat: { base: "ceramic", color: "#e7862a", roughness: 0.6 } as MaterialRef, r: 0.038, sy: 0.95 };
      if (p.contents === "lemons") kinds.push(lemon);
      else if (p.contents === "apples") kinds.push(apple, { ...apple, mat: { base: "ceramic", color: "#8bb04a", roughness: 0.4 } });
      else if (p.contents === "oranges") kinds.push(orange);
      else kinds.push(lemon, apple, orange);
      const n = Math.max(3, Math.round((R * R) / 0.0025));
      for (let i = 0; i < n; i++) {
        const k = kinds[i % kinds.length];
        const a = i * 137.5;
        const rr = (R * 0.6) * Math.sqrt((i + 0.5) / n);
        const d = dirOf(a, 90);
        parts.push(sphere(k.r, k.mat, { at: [d[0] * rr, inner + k.r * k.sy * 0.9 + (i > n * 0.6 ? k.r * 0.8 : 0), d[2] * rr], scale: [1, k.sy, 1], rot: [rng.range(-30, 30), 0, rng.range(-30, 30)], seg: 14 }));
      }
    }
    return parts;
  },
});

export const candleHolder = defineProp({
  id: "candle-holder",
  name: "Lysestaker",
  category: "decor",
  description: "Lysestaker med levende lys som tennes i mørket. Plasser på bord/peishylle med item.elevation.",
  params: { style: "taper" as "taper" | "pillar" | "lantern" | "tealights", count: 3, material: "brass" as MaterialRef, candleColor: "#f3eee3", lit: true },
  docs: { style: "taper (høye staker med kronelys) | pillar (blokklys på brett) | lantern (lykt med glass) | tealights (telys i glass)", count: "Antall staker/lys", material: "Stakemateriale: brass, black-metal, ceramic, glass …", candleColor: "Lysfarge (#hex)", lit: "Tente lys (flamme + lys i mørket)" },
  build: (p) => {
    const parts: Part[] = [];
    const n = Math.max(1, Math.round(p.count));
    const wax: MaterialRef = { color: p.candleColor, roughness: 0.6 };
    const flame = (at: Vec3) => {
      if (!p.lit) return;
      parts.push(sphere(0.007, { color: "#ffcf6a", emissive: "#ffa53a", emissiveIntensity: 3 }, { at: [at[0], at[1] + 0.012, at[2]], scale: [1, 2.2, 1], seg: 8, noShadow: true }));
    };
    if (p.style === "pillar") {
      parts.push(box([0.12 * n + 0.04, 0.015, 0.16], p.material, { r: 0.005 }));
      for (let i = 0; i < n; i++) {
        const h = [0.15, 0.1, 0.12][i % 3];
        const x = -0.06 * (n - 1) + i * 0.12;
        parts.push(cyl(0.035, h, wax, { at: [x, 0.015, 0], seg: 20 }));
        flame([x, 0.015 + h, 0]);
      }
    } else if (p.style === "lantern") {
      const w = 0.16;
      const h = 0.28;
      parts.push(box([w, 0.02, w], p.material, { r: 0.003 }));
      parts.push(box([w, 0.025, w], p.material, { at: [0, h - 0.025, 0], r: 0.003 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([0.012, h - 0.04, 0.012], p.material, { at: [(sx * (w - 0.012)) / 2, 0.02, (sz * (w - 0.012)) / 2] }));
      parts.push(box([w - 0.01, h - 0.045, w - 0.01], { base: "glass", opacity: 0.15 }, { at: [0, 0.02, 0], noShadow: true }));
      parts.push(tube([[-0.04, h, 0], [0, h + 0.07, 0], [0.04, h, 0]], 0.004, p.material, { radial: 5, seg: 12 }));
      parts.push(cyl(0.035, 0.1, wax, { at: [0, 0.02, 0], seg: 20 }));
      flame([0, 0.12, 0]);
    } else if (p.style === "tealights") {
      for (let i = 0; i < n; i++) {
        const a = i * 137.5;
        const d = dirOf(a, 90);
        const r = i === 0 ? 0 : 0.06 * Math.sqrt(i);
        const at: Vec3 = [d[0] * r, 0, d[2] * r];
        parts.push(lathe([[0, 0], [0.03, 0], [0.032, 0.06], [0.029, 0.06], [0.027, 0.004]], p.material === "brass" ? { base: "glass", color: "#e6c9a0", opacity: 0.5 } : p.material, { at, seg: 20 }));
        parts.push(cyl(0.019, 0.016, wax, { at: [at[0], 0.004, at[2]], seg: 16 }));
        flame([at[0], 0.02, at[2]]);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const h = 0.16 + ((i * 2) % 3) * 0.07;
        const x = -0.07 * (n - 1) + i * 0.14;
        parts.push(lathe([[0, 0], [0.045, 0], [0.045, 0.008], [0.012, 0.02], [0.01, h * 0.45], [0.018, h * 0.5], [0.009, h * 0.55], [0.012, h - 0.015], [0.022, h - 0.01], [0.022, h], [0, h]], p.material, { at: [x, 0, 0], seg: 20 }));
        parts.push(cyl(0.011, 0.22, wax, { at: [x, h, 0], rTop: 0.009, seg: 12 }));
        flame([x, h + 0.22, 0]);
      }
    }
    if (p.lit) parts.push(light({ at: [0, 0.35, 0], intensity: 0.25 + n * 0.05, distance: 3, color: "#ffb768" }));
    return parts;
  },
});

export const recordPlayer = defineProp({
  id: "record-player",
  name: "Platespiller",
  category: "decor",
  description: "Platespiller med vinyl, tonearm og støvdeksel. Plasser på skjenk/hylle med item.elevation.",
  params: { plinth: "walnut" as MaterialRef, lid: true, speakers: false, speakerMaterial: "walnut" as MaterialRef },
  docs: { plinth: "Kabinettmateriale", lid: "Støvdeksel i røykfarget glass", speakers: "Et par små høyttalere ved siden av (±0.35 m)", speakerMaterial: "Høyttalerkabinett" },
  build: (p) => {
    const W = 0.44;
    const D = 0.35;
    const parts: Part[] = [box([W, 0.09, D], p.plinth, { at: [0, 0.012, 0], r: 0.006 })];
    rep(4, (i) => parts.push(cyl(0.018, 0.012, "black-matte", { at: [(i % 2 ? 1 : -1) * (W / 2 - 0.04), 0, (i < 2 ? 1 : -1) * (D / 2 - 0.04)], seg: 12 })));
    parts.push(cyl(0.15, 0.012, "aluminium", { at: [-0.05, 0.102, 0], seg: 48 }));
    parts.push(cyl(0.148, 0.003, "black-lacquer", { at: [-0.05, 0.114, 0], seg: 48 }));
    parts.push(cyl(0.045, 0.0035, matte("#c7472e"), { at: [-0.05, 0.1145, 0], seg: 24 }));
    parts.push(cyl(0.003, 0.012, "chrome", { at: [-0.05, 0.114, 0], seg: 6 }));
    parts.push(cyl(0.022, 0.03, "aluminium", { at: [0.16, 0.102, -0.1], seg: 16 }));
    parts.push(tube([[0.16, 0.13, -0.1], [0.15, 0.132, 0.02], [0.1, 0.13, 0.08]], 0.0035, "chrome", { radial: 6, seg: 16 }));
    parts.push(box([0.018, 0.012, 0.03], "black-matte", { at: [0.1, 0.122, 0.085], rot: [0, 25, 0] }));
    parts.push(cyl(0.01, 0.01, "aluminium", { at: [0.17, 0.102, 0.13], seg: 12 }));
    if (p.lid) parts.push(box([W - 0.004, 0.07, D - 0.004], "glass-smoked", { at: [0, 0.102, 0], r: 0.004, noShadow: true }));
    if (p.speakers) {
      for (const s of [-1, 1]) {
        parts.push(box([0.18, 0.3, 0.22], p.speakerMaterial, { at: [s * 0.4, 0, 0], r: 0.006 }));
        parts.push(box([0.16, 0.28, 0.004], "wool-charcoal", { at: [s * 0.4, 0.01, 0.111] }));
      }
    }
    return parts;
  },
});

export const piano = defineProp({
  id: "piano",
  name: "Piano",
  category: "decor",
  description: "Klassisk pianino (upright) med tangenter og valgfri pianokrakk foran (+z). Baksiden mot veggen.",
  params: { width: 1.5, height: 1.22, depth: 0.6, material: "black-lacquer" as MaterialRef, bench: true, benchMaterial: "black-lacquer" as MaterialRef, open: true, sheetMusic: true },
  docs: { width: "Bredde (m)", height: "Høyde (m)", depth: "Dybde på kabinettet (m)", material: "Kabinett: black-lacquer, white-lacquer, walnut, oak …", bench: "Pianokrakk foran", open: "Klaffen oppe (tangentene synlige)", sheetMusic: "Noter på notestativet" },
  build: (p) => {
    const W = p.width;
    const H = p.height;
    const D = p.depth;
    const m = p.material;
    const parts: Part[] = [];
    const back = -D / 2;
    const kbY = 0.72;
    const bodyD = D * 0.45;
    parts.push(box([W, H, bodyD], m, { at: [0, 0, back + bodyD / 2], r: 0.01 }));
    parts.push(box([W, 0.03, D * 0.62], m, { at: [0, H - 0.03, back + D * 0.31], r: 0.008 }));
    parts.push(box([W - 0.12, H - kbY - 0.22, 0.03], m, { at: [0, kbY + 0.16, back + bodyD + 0.015], r: 0.006 }));
    for (const s of [-1, 1]) {
      parts.push(box([0.06, kbY + 0.1, D * 0.95], m, { at: [s * (W / 2 - 0.03), 0, back + (D * 0.95) / 2], r: 0.008 }));
      parts.push(box([0.05, 0.05, 0.05], "brass", { at: [s * (W / 2 - 0.03), 0, back + D * 0.9] }));
    }
    parts.push(box([W - 0.12, 0.05, D * 0.5], m, { at: [0, kbY - 0.05, back + bodyD + D * 0.25 - 0.06], r: 0.004 }));
    const kbW = W - 0.14;
    const nWhite = 52;
    const kw = kbW / nWhite;
    const kz = back + bodyD + 0.02;
    if (p.open) {
      for (let i = 0; i < nWhite; i++) parts.push(box([kw - 0.001, 0.02, 0.15], "white-lacquer", { at: [-kbW / 2 + kw * (i + 0.5), kbY, kz + 0.075] }));
      for (let i = 0; i < nWhite - 1; i++) {
        const n = (i + 5) % 7;
        if (n === 2 || n === 6) continue;
        parts.push(box([kw * 0.55, 0.012, 0.095], "black-lacquer", { at: [-kbW / 2 + kw * (i + 1), kbY + 0.02, kz + 0.047] }));
      }
      parts.push(box([kbW, 0.08, 0.02], m, { at: [0, kbY + 0.03, kz - 0.005], rot: [-8, 0, 0] }));
    } else {
      parts.push(box([kbW, 0.04, 0.17], m, { at: [0, kbY, kz + 0.08], r: 0.006 }));
    }
    if (p.sheetMusic) {
      parts.push(box([0.6, 0.012, 0.03], m, { at: [0, kbY + 0.16, back + bodyD + 0.05] }));
      parts.push(box([0.42, 0.3, 0.004], matte("#f3efe4"), { at: [0, kbY + 0.17, back + bodyD + 0.04], rot: [-12, 0, 0] }));
    }
    if (p.bench) {
      const bz = D / 2 + 0.25;
      parts.push(box([0.78, 0.06, 0.34], p.benchMaterial, { at: [0, 0.44, bz], r: 0.01 }));
      parts.push(box([0.74, 0.04, 0.3], "leather-black", { at: [0, 0.5, bz], r: 0.015 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([0.045, 0.44, 0.045], p.benchMaterial, { at: [sx * 0.34, 0, bz + sz * 0.13], r: 0.006 }));
    }
    return parts;
  },
});

export const sculpture = defineProp({
  id: "sculpture",
  name: "Skulptur",
  category: "decor",
  description: "Skulptur til bord, hylle eller gulv (med sokkel). Plasser på møbler med item.elevation.",
  params: { style: "stacked-stones" as "stacked-stones" | "loop" | "bust" | "totem" | "orb", height: 0.35, material: "" as MaterialRef, pedestal: 0, pedestalMaterial: "white-matte" as MaterialRef, seed: 1 },
  docs: { style: "stacked-stones (balanserte steiner) | loop (knute av rør) | bust (abstrakt hode) | totem (stablede former) | orb (kule i ring)", height: "Høyde på selve skulpturen (m)", material: "Materiale. Tom = stilens standard", pedestal: "Høyde på sokkel (m), 0 = ingen (bruk ~0.9 for gulvsokkel)", pedestalMaterial: "Sokkelmateriale", seed: "Variasjon" },
  build: (p) => {
    const rng = seeded(`sculpt:${p.seed}`);
    const H = p.height;
    const y0 = p.pedestal;
    const parts: Part[] = [];
    if (y0 > 0) parts.push(box([H * 0.9 + 0.1, y0, H * 0.9 + 0.1], p.pedestalMaterial, { r: 0.005 }));
    const inner: Part[] = [];
    if (p.style === "loop") {
      const m = p.material || "brass";
      const R = H * 0.38;
      inner.push(tube(rep(64, (i) => {
        const t = (i / 64) * Math.PI * 2;
        return [Math.sin(t) * R + Math.sin(2 * t) * R * 0.25, H / 2 + Math.cos(t) * R * 0.95, Math.sin(3 * t) * R * 0.35] as Vec3;
      }), H * 0.05, m, { closed: true, radial: 12, seg: 128 }));
      inner.push(box([H * 0.4, 0.02, H * 0.25], m, { at: [0, 0, 0], r: 0.004 }));
    } else if (p.style === "bust") {
      const m = p.material || "white-matte";
      inner.push(box([H * 0.35, H * 0.08, H * 0.3], m, { r: 0.006 }));
      inner.push(cyl(H * 0.07, H * 0.25, m, { at: [0, H * 0.08, 0], seg: 20 }));
      inner.push(sphere(H * 0.22, m, { at: [0, H * 0.62, 0.02], scale: [0.8, 1.1, 0.95], seg: 28 }));
      inner.push(sphere(H * 0.05, m, { at: [0, H * 0.6, H * 0.21], scale: [0.6, 1.2, 0.8], seg: 10 }));
    } else if (p.style === "totem") {
      const m = p.material || "ceramic-terracotta";
      let y = 0;
      const shapes = ["sphere", "cyl", "sphere", "cone"];
      const unit = H / 4;
      shapes.forEach((s, i) => {
        const r = unit * rng.range(0.4, 0.6);
        if (s === "sphere") {
          inner.push(sphere(r, m, { at: [0, y + r, 0], seg: 20 }));
          y += r * 2;
        } else if (s === "cyl") {
          inner.push(cyl(r * 0.9, unit * 0.8, i % 2 ? "ceramic-sand" : m, { at: [0, y, 0], seg: 24 }));
          y += unit * 0.8;
        } else {
          inner.push(cyl(r, unit, m, { at: [0, y, 0], rTop: 0, seg: 24 }));
          y += unit;
        }
      });
    } else if (p.style === "orb") {
      const m = p.material || "brushed-brass";
      inner.push(cyl(H * 0.2, H * 0.04, "marble-black", { seg: 32 }));
      inner.push(tube(rep(48, (i) => {
        const a = (i / 48) * Math.PI * 2;
        return [Math.sin(a) * H * 0.45, H * 0.5 + Math.cos(a) * H * 0.45, 0] as Vec3;
      }), H * 0.02, m, { closed: true, radial: 8, seg: 96 }));
      inner.push(sphere(H * 0.2, m, { at: [0, H * 0.5, 0], seg: 28 }));
    } else {
      const m = p.material || "stone-grey";
      let y = 0;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const r = (H / n) * rng.range(0.8, 1.3) * (1 - i * 0.1);
        const sy = rng.range(0.45, 0.6);
        inner.push(sphere(r, m, { at: [rng.range(-0.01, 0.01), y + r * sy, rng.range(-0.01, 0.01)], scale: [1.15, sy, 1], rot: [rng.range(-6, 6), rng.range(0, 90), rng.range(-6, 6)], seg: 18 }));
        y += r * sy * 2 * 0.92;
      }
    }
    parts.push(group(inner, { at: [0, y0, 0] }));
    return parts;
  },
});

export default [
  rug,
  curtains,
  art,
  canvas,
  poster,
  photoFrame,
  galleryWall,
  wallTextile,
  wallPlates,
  shelfLedge,
  mirrorWall,
  wallSculpture,
  neonSign,
  clock,
  books,
  vase,
  bowl,
  candleHolder,
  cushion,
  throwBlanket,
  recordPlayer,
  piano,
  sculpture,
];
