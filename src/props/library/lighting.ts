/**
 * Belysning: taklamper (pendler), gulvlamper, bordlamper, vegglamper, spotter og lysslynger.
 * Hver lampe har en `light()` ved pæren (tennes når det er mørkt) og en selvlysende skjerm/pære.
 *
 * Takmonterte lamper (pendant, ceiling-spot): origo = takfestet (y = 0) og lampen henger NED
 * til negativ y. Plasser med `item.elevation` = takhøyden i rommet (f.eks. 2.5).
 * Vegglamper (wall-sconce): origo = nederst midt på bakplaten, bakside mot veggen i z = 0.
 */
import { box, cyl, defineProp, group, lathe, light, rep, sphere, tube, type Part, type PartOpts } from "../engine";
import type { MaterialRef, Vec2, Vec3 } from "../../model/types";
import { rod } from "./plants";

const GLOW: MaterialRef = "lamp-glow";
const PAPER_GLOW: MaterialRef = { base: "paper-white", emissive: "#fff0d6", emissiveIntensity: 0.65 };
const LINEN_GLOW: MaterialRef = { base: "linen-white", emissive: "#ffe9c8", emissiveIntensity: 0.45 };

/** Dobbeltsidig rotasjonsskall (lampeskjerm): utside + innside med eget materiale. Profil [r, y] med stigende y. */
function shell(profile: Vec2[], outer: MaterialRef, inner: MaterialRef, o: PartOpts & { t?: number; seg?: number } = {}): Part {
  const t = o.t ?? 0.003;
  const seg = o.seg ?? 36;
  const back = [...profile].reverse().map(([r, y]) => [Math.max(0, r - t), y] as Vec2);
  return group([lathe(profile, outer, { seg }), lathe(back, inner, { seg })], { at: o.at, rot: o.rot, scale: o.scale });
}

/** Pære (selvlysende kule) + lyskilde. */
function bulb(at: Vec3, r: number, intensity: number, distance = 6, color = "#ffd9a0"): Part[] {
  return [sphere(r, GLOW, { at, seg: 12, noShadow: true }), light({ at, intensity, distance, color })];
}

/** Takrosett + ledning ned til y = -drop. */
function canopyCord(drop: number, cord: MaterialRef, canopy: MaterialRef, r = 0.055, x = 0, z = 0): Part[] {
  return [cyl(r, 0.025, canopy, { at: [x, -0.025, z], seg: 24 }), cyl(0.0025, Math.max(0.01, drop - 0.025), cord, { at: [x, -drop, z], seg: 6 })];
}

type PendantStyle = "globe" | "dome" | "cone" | "cluster" | "paper-lantern" | "linear";

export const pendant = defineProp({
  id: "pendant",
  name: "Taklampe (pendel)",
  category: "lighting",
  description:
    "Pendellampe som henger fra taket. Origo = takfestet (y=0) og lampen henger NED til negativ y – plasser med item.elevation = takhøyden (f.eks. 2.5). `drop` = ledningslengde fra tak til toppen av skjermen. Over spisebord: drop slik at underkant er ca. 0.65 m over bordplaten.",
  params: {
    style: "dome" as PendantStyle,
    /** Ledningslengde fra tak til toppen av skjermen (m). */
    drop: 0.8,
    /** Diameter på skjermen (m). For linear: dybde. */
    size: 0.4,
    /** Kun linear: lengde (m). */
    length: 1.2,
    /** Kun cluster: antall kuler. */
    count: 5,
    shade: "" as MaterialRef,
    innerShade: "white-matte" as MaterialRef,
    canopyMaterial: "white-matte" as MaterialRef,
    cord: "black-matte" as MaterialRef,
    accent: "brass" as MaterialRef,
    intensity: 1.4,
  },
  docs: {
    style: "globe (opalkule) | dome (metallkuppel) | cone (smal kjegle) | cluster (flere kuler i ulike høyder) | paper-lantern (rispapir) | linear (lang armatur over spisebord)",
    drop: "Ledningslengde fra tak til toppen av skjermen (m)",
    size: "Skjermdiameter (m)",
    length: "Lengde på linear-armatur (m)",
    count: "Antall kuler i cluster",
    shade: "Skjermmateriale. Tom = stilens standard (dome: black-matte, globe: lamp-glow, paper: rispapir)",
    innerShade: "Innsiden av metallskjermer",
    accent: "Detaljer (sokkel/holder), f.eks. brass, black-metal",
    intensity: "Lysstyrke når det er mørkt",
  },
  build: (p) => {
    const parts: Part[] = [];
    const R = p.size / 2;
    const top = -p.drop;
    if (p.style === "cluster") {
      const n = Math.max(1, Math.round(p.count));
      parts.push(cyl(Math.max(0.08, R * 0.6), 0.03, p.canopyMaterial, { at: [0, -0.03, 0], seg: 28 }));
      const gr = Math.max(0.06, R * 0.32);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = n === 1 ? 0 : R * 0.55;
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        const d = p.drop * (0.7 + 0.3 * ((i * 7) % n) / Math.max(1, n - 1));
        parts.push(cyl(0.002, d, p.cord, { at: [x, -d, z], seg: 5 }));
        parts.push(cyl(0.012, 0.03, p.accent, { at: [x, -d - 0.02, z], seg: 12 }));
        parts.push(sphere(gr, p.shade || GLOW, { at: [x, -d - gr * 0.95, z], seg: 20, noShadow: true }));
        if (i % 2 === 0) parts.push(light({ at: [x, -d - gr, z], intensity: (p.intensity * 1.5) / Math.ceil(n / 2), distance: 6 }));
      }
      return parts;
    }
    if (p.style === "linear") {
      const L = p.length;
      const d = Math.max(0.06, p.size * 0.2);
      for (const x of [-L / 2 + 0.1, L / 2 - 0.1]) parts.push(...canopyCord(p.drop, p.cord, p.canopyMaterial, 0.04, x, 0));
      parts.push(box([L, 0.05, d], p.shade || "black-matte", { at: [0, top - 0.05, 0], r: 0.008 }));
      parts.push(box([L - 0.02, 0.004, d - 0.015], GLOW, { at: [0, top - 0.053, 0], noShadow: true }));
      rep(3, (i) => parts.push(light({ at: [(i - 1) * (L / 3), top - 0.12, 0], intensity: p.intensity * 0.6, distance: 5 })));
      return parts;
    }
    parts.push(...canopyCord(p.drop, p.cord, p.canopyMaterial));
    if (p.style === "globe") {
      parts.push(cyl(0.025, 0.05, p.accent, { at: [0, top - 0.04, 0], seg: 16 }));
      parts.push(sphere(R, p.shade || GLOW, { at: [0, top - 0.035 - R, 0], seg: 32, noShadow: true }));
      parts.push(light({ at: [0, top - R, 0], intensity: p.intensity, distance: 7 }));
    } else if (p.style === "paper-lantern") {
      const H = R * 1.9;
      const prof: Vec2[] = rep(13, (i) => {
        const t = i / 12;
        return [Math.max(0.04, Math.sin(Math.PI * t) * R), t * H] as Vec2;
      });
      const shadeM = p.shade || PAPER_GLOW;
      parts.push(shell(prof, shadeM, shadeM, { at: [0, top - H, 0], seg: 32 }));
      rep(7, (i) => {
        const t = (i + 1) / 8;
        const rr = Math.sin(Math.PI * t) * R + 0.002;
        const ring = rep(32, (k) => {
          const a = (k / 32) * Math.PI * 2;
          return [Math.cos(a) * rr, top - H + t * H, Math.sin(a) * rr] as Vec3;
        });
        parts.push(tube(ring, 0.0015, { base: "paper-white", color: "#e7e2d6" }, { closed: true, radial: 3, seg: 32, noShadow: true }));
      });
      parts.push(...bulb([0, top - H * 0.5, 0], 0.03, p.intensity, 7));
    } else {
      const cone = p.style === "cone";
      const H = cone ? R * 1.5 : R * 0.8;
      const prof: Vec2[] = cone
        ? [
            [R, 0],
            [R * 0.98, 0.01],
            [R * 0.35, H * 0.92],
            [0.03, H],
          ]
        : [
            [R, 0],
            [R * 0.97, 0.015],
            [R * 0.82, H * 0.35],
            [R * 0.5, H * 0.75],
            [0.06, H * 0.95],
            [0.03, H],
          ];
      parts.push(cyl(0.022, 0.06, p.accent, { at: [0, top - 0.05, 0], seg: 16 }));
      parts.push(shell(prof, p.shade || "black-matte", p.innerShade, { at: [0, top - 0.02 - H, 0] }));
      parts.push(...bulb([0, top - 0.02 - H * 0.55, 0], Math.min(0.045, R * 0.25), p.intensity, 7));
    }
    return parts;
  },
});

type FloorStyle = "arc" | "tripod" | "globe" | "paper";

export const floorLamp = defineProp({
  id: "floor-lamp",
  name: "Gulvlampe",
  category: "lighting",
  description: "Gulvlampe. arc = buelampe som strekker seg fremover (+z) over sofa/bord, med fot bak; tripod = trebeinslampe med tekstilskjerm; globe = opalkule på stang; paper = høy rispapirlampe.",
  params: {
    style: "tripod" as FloorStyle,
    height: 1.6,
    /** Kun arc: hvor langt buen rekker fremover (m). */
    reach: 1.5,
    shade: "" as MaterialRef,
    frame: "" as MaterialRef,
    base: "marble-white" as MaterialRef,
    intensity: 1.2,
  },
  docs: {
    style: "arc | tripod | globe | paper",
    height: "Totalhøyde (m). Arc: høyde på buens topp (typisk 2.0)",
    reach: "Arc: horisontal rekkevidde fremover fra foten (m)",
    shade: "Skjermmateriale. Tom = stilens standard",
    frame: "Stativ/stang. Tom = stilens standard (arc: steel, tripod: oak, globe: brass, paper: black-metal)",
    base: "Fot (arc/globe), f.eks. marble-white, marble-black, black-metal",
  },
  build: (p) => {
    const parts: Part[] = [];
    const H = p.height;
    if (p.style === "arc") {
      const reach = p.reach;
      const top = Math.max(H, 1.7);
      const z0 = -reach / 2;
      const frame = p.frame || "steel";
      parts.push(box([0.32, 0.12, 0.22], p.base, { at: [0, 0, z0], r: 0.015 }));
      const angle = Math.PI * 0.62;
      const radius = reach / (1 - Math.cos(angle));
      const path: Vec3[] = rep(13, (i) => {
        const a = (i / 12) * angle;
        return [0, 0.12 + Math.sin(a) * (top - 0.12), z0 + (1 - Math.cos(a)) * radius] as Vec3;
      });
      parts.push(tube(path, 0.011, frame, { radial: 12, seg: 64 }));
      const [, y, z] = path[path.length - 1];
      const shade = p.shade || "steel";
      const prof: Vec2[] = rep(13, (i) => {
        const a = (i / 12) * Math.PI / 2;
        return [0.2 * Math.cos(a), 0.135 * Math.sin(a)] as Vec2;
      });
      parts.push(sphere(0.017, frame, { at: [0, y, z] }));
      parts.push(cyl(0.011, 0.05, frame, { at: [0, y - 0.05, z] }));
      parts.push(cyl(0.032, 0.018, shade, { at: [0, y - 0.055, z] }));
      parts.push(shell(prof, shade, "white-matte", { at: [0, y - 0.185, z], seg: 48 }));
      parts.push(...bulb([0, y - 0.16, z], 0.04, p.intensity, 7));
    } else if (p.style === "globe") {
      const R = 0.17;
      parts.push(cyl(0.16, 0.025, p.base, { seg: 32 }));
      parts.push(cyl(0.012, H - R * 2 - 0.02, p.frame || "brass", { at: [0, 0.025, 0], seg: 10 }));
      parts.push(sphere(R, p.shade || GLOW, { at: [0, H - R, 0], seg: 28, noShadow: true }));
      parts.push(light({ at: [0, H - R, 0], intensity: p.intensity, distance: 6 }));
    } else if (p.style === "paper") {
      const W = 0.22;
      const hh = H - 0.12;
      const shadeM = p.shade || PAPER_GLOW;
      const prof: Vec2[] = [[W, 0], [W * 1.02, hh * 0.5], [W, hh]];
      parts.push(shell(prof, shadeM, shadeM, { at: [0, 0.1, 0], seg: 28 }));
      parts.push(cyl(W * 0.98, 0.004, shadeM, { at: [0, H - 0.02, 0], seg: 28 }));
      rep(4, (i) => {
        const a = (i / 4) * 360 + 45;
        const s = Math.sin((a * Math.PI) / 180) * W * 0.85;
        const c = Math.cos((a * Math.PI) / 180) * W * 0.85;
        parts.push(cyl(0.006, 0.11, p.frame || "black-metal", { at: [s, 0, c], seg: 6 }));
      });
      rep(10, (i) => {
        const y = 0.1 + (hh * (i + 0.5)) / 10;
        const rr = W * (1 + 0.02 * Math.sin(Math.PI * ((i + 0.5) / 10))) + 0.002;
        const ring = rep(28, (k) => {
          const a = (k / 28) * Math.PI * 2;
          return [Math.cos(a) * rr, y, Math.sin(a) * rr] as Vec3;
        });
        parts.push(tube(ring, 0.0012, "#ddd6c8", { closed: true, radial: 3, seg: 28, noShadow: true }));
      });
      parts.push(...bulb([0, H * 0.55, 0], 0.04, p.intensity, 6));
    } else {
      // Tripod
      const frame = p.frame || "oak";
      const shadeH = 0.32;
      const shadeR = 0.24;
      const apex: Vec3 = [0, H - shadeH * 0.7, 0];
      rep(3, (i) => {
        const a = ((i / 3) * 360 + 90) * (Math.PI / 180);
        parts.push(rod([Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], apex, 0.014, 0.011, frame, 10));
      });
      parts.push(sphere(0.022, "brass", { at: apex, seg: 12 }));
      parts.push(shell([[shadeR, 0], [shadeR * 0.9, shadeH]], p.shade || LINEN_GLOW, p.shade || LINEN_GLOW, { at: [0, H - shadeH, 0], t: 0.002 }));
      parts.push(...bulb([0, H - shadeH * 0.55, 0], 0.035, p.intensity, 6));
    }
    return parts;
  },
});

type TableStyle = "mushroom" | "drum" | "globe" | "bell";

export const tableLamp = defineProp({
  id: "table-lamp",
  name: "Bordlampe",
  category: "lighting",
  description: "Bordlampe til sidebord, kommode eller nattbord. Plasser med item.elevation = høyden på møbelet den står på.",
  params: {
    style: "mushroom" as TableStyle,
    height: 0.45,
    shade: "" as MaterialRef,
    base: "" as MaterialRef,
    intensity: 0.7,
  },
  docs: {
    style: "mushroom (sopplampe i ett materiale) | drum (keramikkfot + tekstilskjerm) | globe (opalkule på messingfot) | bell (klokkeformet metallskjerm)",
    height: "Totalhøyde (m)",
    shade: "Skjermmateriale. Tom = stilens standard",
    base: "Fotens materiale. Tom = stilens standard",
  },
  build: (p) => {
    const H = p.height;
    const parts: Part[] = [];
    if (p.style === "drum") {
      const base = p.base || "ceramic-sand";
      const bh = H * 0.5;
      parts.push(lathe([[0, 0], [0.06, 0], [0.085, bh * 0.35], [0.075, bh * 0.75], [0.02, bh * 0.95], [0.012, bh]], base, { seg: 28 }));
      parts.push(cyl(0.006, H * 0.25, "brass", { at: [0, bh, 0], seg: 8 }));
      const sh = H * 0.42;
      const sr = H * 0.35;
      const shadeM = p.shade || LINEN_GLOW;
      parts.push(shell([[sr, 0], [sr * 0.82, sh]], shadeM, shadeM, { at: [0, H - sh, 0], t: 0.002 }));
      parts.push(...bulb([0, H - sh * 0.6, 0], 0.025, p.intensity, 4));
    } else if (p.style === "globe") {
      const R = H * 0.3;
      parts.push(cyl(0.07, 0.02, p.base || "brass", { seg: 28 }));
      parts.push(cyl(0.008, H - R * 2 + 0.01, p.base || "brass", { at: [0, 0.02, 0], seg: 8 }));
      parts.push(sphere(R, p.shade || GLOW, { at: [0, H - R, 0], seg: 24, noShadow: true }));
      parts.push(light({ at: [0, H - R, 0], intensity: p.intensity, distance: 4 }));
    } else if (p.style === "bell") {
      const base = p.base || "black-metal";
      parts.push(cyl(0.075, 0.018, base, { seg: 28 }));
      parts.push(cyl(0.007, H * 0.6, base, { at: [0, 0.018, 0], seg: 8 }));
      const R = H * 0.3;
      const sh = H * 0.42;
      parts.push(shell([[R, 0], [R * 0.95, sh * 0.1], [R * 0.55, sh * 0.55], [R * 0.3, sh * 0.85], [0.015, sh]], p.shade || "black-metal", "white-matte", { at: [0, H - sh, 0] }));
      parts.push(...bulb([0, H - sh * 0.75, 0], 0.025, p.intensity, 4));
    } else {
      // Mushroom (Panthella-aktig)
      const m = p.shade || "white-lacquer";
      const R = H * 0.45;
      const sh = H * 0.3;
      parts.push(lathe([[0, 0], [H * 0.3, 0], [H * 0.28, 0.01], [H * 0.12, H * 0.12], [0.02, H * 0.45], [0.016, H - sh]], p.base || m, { seg: 32 }));
      parts.push(shell([[R, 0], [R * 0.95, sh * 0.25], [R * 0.6, sh * 0.8], [0, sh]], m, GLOW, { at: [0, H - sh, 0] }));
      parts.push(...bulb([0, H - sh * 0.6, 0], 0.02, p.intensity, 4));
    }
    return parts;
  },
});

type SconceStyle = "arm" | "globe" | "up-down" | "plate";

export const wallSconce = defineProp({
  id: "wall-sconce",
  name: "Vegglampe",
  category: "lighting",
  description:
    "Veggmontert lampe – bruk item.mount. Origo = nederst midt på bakplaten, bakside mot veggen i z=0, lampen stikker ut mot +z. Typisk monteringshøyde 1.6–1.8 m (lesning ved seng: 1.0 m over madrass).",
  params: {
    style: "arm" as SconceStyle,
    /** Kun arm: armlengde ut fra veggen (m). */
    reach: 0.45,
    shade: "" as MaterialRef,
    frame: "brass" as MaterialRef,
    intensity: 0.6,
  },
  docs: {
    style: "arm (svingarm med kjegleskjerm) | globe (opalkule på bakplate) | up-down (sylinder som lyser opp og ned) | plate (flat skive med glød bak)",
    reach: "Armlengde ut fra veggen (m), kun arm",
    shade: "Skjermmateriale. Tom = stilens standard",
    frame: "Bakplate/arm, f.eks. brass, black-metal",
  },
  build: (p) => {
    const parts: Part[] = [];
    if (p.style === "globe") {
      const R = 0.1;
      parts.push(cyl(0.06, 0.015, p.frame, { rot: [90, 0, 0], at: [0, 0.12, 0], seg: 24 }));
      parts.push(rod([0, 0.12, 0.012], [0, 0.12, 0.09], 0.01, 0.01, p.frame, 8));
      parts.push(sphere(R, p.shade || GLOW, { at: [0, 0.12, 0.09 + R * 0.9], seg: 24, noShadow: true }));
      parts.push(light({ at: [0, 0.12, 0.2], intensity: p.intensity, distance: 4 }));
    } else if (p.style === "up-down") {
      const h = 0.22;
      const r = 0.045;
      parts.push(box([0.05, 0.08, 0.04], p.frame, { at: [0, h / 2 - 0.04, 0.02] }));
      parts.push(cyl(r, h, p.shade || "anthracite-alu", { at: [0, 0, 0.04 + r], seg: 24 }));
      parts.push(cyl(r * 0.85, 0.003, GLOW, { at: [0, -0.002, 0.04 + r], seg: 20, noShadow: true }));
      parts.push(cyl(r * 0.85, 0.003, GLOW, { at: [0, h - 0.001, 0.04 + r], seg: 20, noShadow: true }));
      parts.push(light({ at: [0, -0.1, 0.1], intensity: p.intensity * 0.6, distance: 3 }));
      parts.push(light({ at: [0, h + 0.1, 0.1], intensity: p.intensity * 0.6, distance: 3 }));
    } else if (p.style === "plate") {
      const R = 0.16;
      parts.push(cyl(R * 0.75, 0.01, GLOW, { rot: [90, 0, 0], at: [0, R, 0.012], seg: 32, noShadow: true }));
      parts.push(cyl(R, 0.02, p.shade || "white-matte", { rot: [90, 0, 0], at: [0, R, 0.045], seg: 40 }));
      parts.push(light({ at: [0, R, 0.08], intensity: p.intensity * 0.7, distance: 3 }));
    } else {
      // Svingarm
      const reach = p.reach;
      const y = 0.08;
      parts.push(box([0.07, 0.16, 0.02], p.frame, { at: [0, 0, 0.01], r: 0.006 }));
      parts.push(rod([0, y, 0.02], [0, y + 0.05, reach * 0.5], 0.006, 0.006, p.frame, 8));
      parts.push(rod([0, y + 0.05, reach * 0.5], [0, y + 0.1, reach], 0.006, 0.006, p.frame, 8));
      const R = 0.08;
      const sh = 0.14;
      parts.push(
        shell(
          [
            [R, 0],
            [R * 0.95, 0.01],
            [0.03, sh],
          ],
          p.shade || "black-matte",
          "white-matte",
          { at: [0, y + 0.1 + 0.02 - sh, reach] },
        ),
      );
      parts.push(...bulb([0, y + 0.1 - sh * 0.5, reach], 0.022, p.intensity, 4));
    }
    return parts;
  },
});

export const ceilingSpot = defineProp({
  id: "ceiling-spot",
  name: "Takspot / downlight",
  category: "lighting",
  description:
    "Spotlys med ekte lyskjegle. Origo = takflaten (y=0) – plasser med item.elevation = takhøyden. Én item kan være et helt rutenett av downlights (cols × rows) eller en skinne (track).",
  params: {
    style: "recessed" as "surface" | "recessed" | "track" | "gimbal",
    /** Rutenett av spotter (recessed/surface/gimbal). */
    cols: 1,
    rows: 1,
    /** Avstand mellom spotter i rutenettet (m). */
    spacing: 1.2,
    /** Kun track: lengde på skinnen (m) og antall spotter. */
    length: 1.5,
    count: 3,
    /** Spredning i grader (hele kjeglen): 15 smal, 36 standard, 60 bred. */
    beam: 36,
    /** Vinkling av spottene (grader). Track: spres automatisk hvis tilt = 0. */
    tilt: 0,
    kelvin: 2700,
    material: "white-matte" as MaterialRef,
    /** 1 ≈ 800 lumen per spot. */
    intensity: 0.5,
  },
  docs: {
    style: "recessed (nedfelt downlight) | surface (utenpåliggende) | gimbal (nedfelt, vinklbar) | track (skinne)",
    cols: "Antall spotter i x-retning",
    rows: "Antall spotter i z-retning",
    spacing: "Avstand mellom spotter (m)",
    length: "Skinnelengde (track)",
    count: "Antall spotter på skinnen (track)",
    beam: "Lyskjegle i grader (15 = smal, 36 = standard, 60 = bred)",
    tilt: "Vinkling i grader (f.eks. 25 for å lyse på en vegg/kunst)",
    kelvin: "Fargetemperatur: 2200 svært varm, 2700 varm, 3000, 4000 nøytral",
    material: "Materiale på spot/skinne: white-matte, black-matte, brass …",
    intensity: "Lysstyrke per spot (1 ≈ 800 lm)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const beamLight = (y: number) => light({ at: [0, y, 0], intensity: p.intensity, kelvin: p.kelvin, spot: true, angle: p.beam, penumbra: 0.45, distance: 9 });
    const surfaceSpot = (tiltDeg: number): Part =>
      group(
        [
          cyl(0.035, 0.1, p.material, { at: [0, -0.1, 0], seg: 20 }),
          cyl(0.03, 0.003, GLOW, { at: [0, -0.102, 0], seg: 16, noShadow: true }),
          beamLight(-0.11),
        ],
        { rot: [tiltDeg, 0, 0] },
      );
    const recessed = (tiltDeg: number): Part[] => [
      cyl(0.045, 0.006, p.material, { at: [0, -0.006, 0], seg: 24 }),
      cyl(0.032, 0.004, GLOW, { at: [0, -0.009, 0], seg: 20, noShadow: true }),
      group([beamLight(-0.02)], { rot: [tiltDeg, 0, 0] }),
    ];
    if (p.style === "track") {
      parts.push(box([p.length, 0.035, 0.035], p.material, { at: [0, -0.035, 0] }));
      const n = Math.max(1, Math.round(p.count));
      for (let i = 0; i < n; i++) {
        const x = -p.length / 2 + (p.length * (i + 0.5)) / n;
        parts.push(cyl(0.008, 0.03, p.material, { at: [x, -0.06, 0], seg: 8 }));
        const spread = p.tilt === 0 ? (i - (n - 1) / 2) * 12 : 0;
        parts.push(group([group([surfaceSpot(p.tilt)], { rot: [0, 0, spread] })], { at: [x, -0.06, 0] }));
      }
      return parts;
    }
    const cols = Math.max(1, Math.round(p.cols));
    const rows = Math.max(1, Math.round(p.rows));
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const at: [number, number, number] = [(i - (cols - 1) / 2) * p.spacing, 0, (j - (rows - 1) / 2) * p.spacing];
        if (p.style === "surface") parts.push(group([surfaceSpot(p.tilt)], { at: [at[0], -0.01, at[2]] }));
        else parts.push(group(recessed(p.tilt), { at }));
      }
    return parts;
  },
});

export const stringLights = defineProp({
  id: "string-lights",
  name: "Lysslynge",
  category: "lighting",
  description:
    "Lysslynge med pærer som henger i en bue. poles = true: står på to stolper (terrasse). poles = false: endepunktene er ved y = 0 – bruk item.elevation for å henge den opp. Maks 4 ekte lyskilder.",
  params: {
    length: 4,
    bulbs: 12,
    /** Hvor mye slyngen henger ned på midten (m). */
    sag: 0.35,
    poles: true,
    /** Stolpehøyde (m) når poles = true. */
    height: 2.4,
    cord: "black-matte" as MaterialRef,
    poleMaterial: "black-metal" as MaterialRef,
    kelvin: 2400,
    intensity: 0.5,
  },
  docs: {
    length: "Lengde mellom endepunktene (m)",
    bulbs: "Antall pærer",
    sag: "Nedheng på midten (m)",
    poles: "true = egne stolper, false = henges opp med elevation",
    height: "Stolpehøyde (m)",
    kelvin: "Fargetemperatur",
    intensity: "Total lysstyrke (fordelt på inntil 4 lyskilder)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const top = p.poles ? p.height : 0;
    const L = p.length;
    const y = (x: number) => top - p.sag * (1 - Math.pow((2 * x) / L, 2));
    const path: Vec3[] = rep(17, (i) => {
      const x = -L / 2 + (L * i) / 16;
      return [x, y(x), 0] as Vec3;
    });
    parts.push(tube(path, 0.004, p.cord, { radial: 6 }));
    if (p.poles) for (const x of [-L / 2, L / 2]) parts.push(cyl(0.025, p.height + 0.05, p.poleMaterial, { at: [x, 0, 0], seg: 10 }));
    const n = Math.max(2, Math.round(p.bulbs));
    const lightEvery = Math.max(1, Math.ceil(n / 4));
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (L * (i + 0.5)) / n;
      const c: Vec3 = [x, y(x) - 0.05, 0];
      parts.push(cyl(0.006, 0.04, p.cord, { at: [x, c[1] + 0.02, 0], seg: 6 }));
      parts.push(sphere(0.028, GLOW, { at: c, seg: 10, noShadow: true }));
      if (i % lightEvery === Math.floor(lightEvery / 2)) parts.push(light({ at: c, intensity: p.intensity / 4, kelvin: p.kelvin, distance: 5 }));
    }
    return parts;
  },
});

export default [pendant, floorLamp, tableLamp, wallSconce, ceilingSpot, stringLights];
