import { box, cyl, defineProp, rep, type Part } from "../engine";
import type { MaterialRef } from "../../model/types";
import { SATIN_STEEL, rod } from "./_kit";
import { washerParts } from "./bath";

const APPLIANCE_WHITE: MaterialRef = { color: "#f3f3f1", roughness: 0.35, clearcoat: 0.3 };

// ─── Kjøleskap ────────────────────────────────────────────────────────────────

export const fridge = defineProp({
  id: "fridge",
  name: "Kjøleskap",
  category: "appliances",
  description: "Frittstående kjøleskap: kombiskap med fryser nederst, side-by-side (amerikansk) eller retro med runde kanter.",
  params: {
    style: "bottom-freezer" as "bottom-freezer" | "side-by-side" | "retro",
    width: 0.6,
    height: 1.86,
    depth: 0.66,
    material: SATIN_STEEL,
    handleMaterial: "steel" as MaterialRef,
  },
  docs: {
    style: "bottom-freezer (kombiskap), side-by-side (to dører, typisk 0.9 bred), retro (avrundet, f.eks. pastellfarge)",
    width: "Bredde (m)",
    height: "Høyde (m)",
    depth: "Dybde (m)",
    material: "Kabinett/dører (steel, white-lacquer, black-matte, '#a8c8c0' …)",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const parts: Part[] = [];
    const { width: w, height: h, depth: d } = p;
    const retro = p.style === "retro";
    const r = retro ? Math.min(0.07, w / 6) : 0.01;
    const doorT = 0.05;
    const bd = d - doorT;
    parts.push(box([w, h - 0.01, bd], p.material, { at: [0, 0.01, -doorT / 2], r }));
    parts.push(box([w - 0.06, 0.06, 0.02], "black-matte", { at: [0, 0.0, d / 2 - doorT - 0.005] }));
    const zf = d / 2 - doorT;
    const gap = 0.006;
    const door = (x: number, y: number, dw: number, dh: number) => box([dw - gap, dh - gap, doorT], p.material, { at: [x, y + gap / 2, zf + doorT / 2], r: retro ? r * 0.9 : 0.008 });
    const hz = d / 2 + 0.035;
    const vHandle = (x: number, y0: number, y1: number) => [
      rod([x, y0, hz], [x, y1, hz], 0.011, p.handleMaterial),
      rod([x, y0 + 0.02, d / 2], [x, y0 + 0.02, hz], 0.008, p.handleMaterial),
      rod([x, y1 - 0.02, d / 2], [x, y1 - 0.02, hz], 0.008, p.handleMaterial),
    ];
    if (p.style === "side-by-side") {
      parts.push(door(-w / 4, 0.04, w / 2, h - 0.04), door(w / 4, 0.04, w / 2, h - 0.04));
      parts.push(...vHandle(-0.03, h * 0.35, h * 0.8), ...vHandle(0.03, h * 0.35, h * 0.8));
      parts.push(box([0.2, 0.3, 0.012], "anthracite-alu", { at: [-w / 4, h * 0.5, d / 2], r: 0.01 }));
    } else if (retro) {
      const split = h * 0.72;
      parts.push(door(0, 0.04, w, split - 0.04), door(0, split, w, h - split));
      parts.push(...vHandle(-w / 2 + 0.06, split - 0.45, split - 0.15), ...vHandle(-w / 2 + 0.06, split + 0.05, split + 0.25));
    } else {
      const split = h * 0.36;
      parts.push(door(0, 0.04, w, split - 0.04), door(0, split, w, h - split));
      parts.push(...vHandle(-w / 2 + 0.05, split - 0.3, split - 0.05), ...vHandle(-w / 2 + 0.05, split + 0.06, split + 0.65));
    }
    return parts;
  },
});

// ─── TV ───────────────────────────────────────────────────────────────────────

/** Skjermmål fra diagonal (tommer), 16:9. */
export function screenSize(inches: number): [number, number] {
  const diag = inches * 0.0254;
  return [diag * 0.8716, diag * 0.4903];
}

export const tv = defineProp({
  id: "tv",
  name: "TV",
  category: "appliances",
  description:
    "Flatskjerm-TV, størrelse i tommer. mount: wall er veggmontert – bruk item.mount (origo = underkant midt, bakside i z = 0). stand/easel står på møbel/gulv (origo midt i fotavtrykket). Valgfritt bilde på skjermen.",
  params: {
    inches: 65,
    mount: "wall" as "wall" | "stand" | "easel",
    /** Bilde på skjermen, f.eks. "/homes/<id>/assets/tv.jpg". "" = svart skjerm. */
    image: "",
    video: "",
    frameMaterial: "black-matte" as MaterialRef,
    standMaterial: "anthracite-alu" as MaterialRef,
  },
  docs: {
    inches: "Skjermdiagonal i tommer (43, 55, 65, 75, 85 …)",
    mount: "wall (på vegg), stand (fot, står på TV-benk – bruk elevation = benkens høyde), easel (gulvstativ med tre ben)",
    video: "Videofil i POV (valgfritt, lydløs sløyfe)",
    image: "Bilde-URL vist på skjermen ('' = avslått/svart)",
    frameMaterial: "Ramme/bakside",
    standMaterial: "Fot/stativ",
  },
  build: (p) => {
    const [sw, sh] = screenSize(p.inches);
    const bezel = 0.008;
    const W = sw + 2 * bezel;
    const H = sh + 2 * bezel;
    const T = p.mount === "wall" ? 0.03 : 0.045;
    const screen: MaterialRef = p.image || p.video
      ? { image: p.image, video: p.video, roughness: 0.2, color: "#111111" }
      : "screen-black";
    const panel = (y: number, z: number): Part[] => [
      box([W, H, T], p.frameMaterial, { at: [0, y, z], r: 0.004 }),
      box([sw, sh, 0.002], screen, { at: [0, y + bezel, z + T / 2], uv: "fit", noShadow: true }),
    ];
    if (p.mount === "wall") {
      return [box([0.3, 0.2, 0.03], p.frameMaterial, { at: [0, H / 2 - 0.1, 0.015] }), ...panel(0, 0.03 + T / 2)];
    }
    if (p.mount === "stand") {
      const lift = 0.06;
      return [
        box([Math.min(0.5, W * 0.35), 0.012, 0.24], p.standMaterial, { at: [0, 0, 0], r: 0.004 }),
        box([0.06, lift + 0.1, 0.03], p.standMaterial, { at: [0, 0.012, -0.03] }),
        ...panel(lift, 0),
      ];
    }
    // easel: tre ben (to foran, ett bak), skjermen festet på midten
    const legH = 1.55;
    const parts: Part[] = [];
    for (const s of [-1, 1]) parts.push(rod([s * 0.45, 0, 0.2], [s * 0.05, legH, 0], 0.014, p.standMaterial));
    parts.push(rod([0, 0, -0.5], [0, legH * 0.92, -0.02], 0.014, p.standMaterial));
    parts.push(...panel(0.6, 0.03));
    return parts;
  },
});

// ─── Høyttaler ────────────────────────────────────────────────────────────────

type SpeakerStyle = "bookshelf" | "floor" | "smart" | "soundbar";

const SPEAKER_DIMS: Record<SpeakerStyle, [number, number, number]> = {
  bookshelf: [0.18, 0.3, 0.24],
  floor: [0.2, 1.0, 0.3],
  smart: [0.14, 0.17, 0.14],
  soundbar: [0.9, 0.065, 0.1],
};

export const speaker = defineProp({
  id: "speaker",
  name: "Høyttaler",
  category: "appliances",
  description: "Høyttaler: stativ-/hyllehøyttaler, gulvhøyttaler, rund smart-høyttaler eller lydplanke.",
  params: {
    style: "bookshelf" as SpeakerStyle,
    /** Skaleringsfaktor på standardstørrelsen. */
    size: 1,
    material: "walnut" as MaterialRef,
    grille: false,
    grilleMaterial: "wool-charcoal" as MaterialRef,
  },
  docs: {
    style: "bookshelf (liten), floor (gulvhøyttaler), smart (rund, stoff), soundbar (lydplanke)",
    size: "Skalering av standardmålene",
    material: "Kabinett (walnut, oak, black-matte, white-matte …)",
    grille: "Stoffgrill foran elementene",
    grilleMaterial: "Grill/stoff",
  },
  build: (p) => {
    const [w0, h0, d0] = SPEAKER_DIMS[p.style];
    const k = Math.max(0.2, p.size);
    const w = w0 * k;
    const h = h0 * k;
    const d = d0 * k;
    const parts: Part[] = [];
    if (p.style === "smart") {
      parts.push(cyl(w / 2, h, p.grilleMaterial, { seg: 40 }));
      parts.push(cyl(w / 2 - 0.005, 0.004, p.material, { at: [0, h, 0], seg: 40 }));
      return parts;
    }
    if (p.style === "soundbar") {
      parts.push(box([w, h, d], p.grilleMaterial, { r: Math.min(0.02, h / 3) }));
      parts.push(box([w - 0.01, 0.004, d - 0.01], p.material, { at: [0, h, 0] }));
      return parts;
    }
    const y0 = p.style === "floor" ? 0.03 : 0;
    if (p.style === "floor") for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(cyl(0.012, y0, "black-metal", { at: [x * (w / 2 - 0.03), 0, z * (d / 2 - 0.04)], seg: 10 }));
    parts.push(box([w, h, d], p.material, { at: [0, y0, 0], r: 0.008 }));
    const zf = d / 2;
    const cone = (y: number, r: number) => [
      cyl(r, 0.006, "black-matte", { at: [0, y, zf], rot: [90, 0, 0], seg: 28 }),
      cyl(r * 0.35, 0.012, "anthracite-alu", { at: [0, y, zf], rot: [90, 0, 0], seg: 20 }),
    ];
    const woofers = p.style === "floor" ? 2 : 1;
    const wr = w * 0.36;
    parts.push(...cone(y0 + h - w * 0.3, w * 0.13));
    rep(woofers, (i) => parts.push(...cone(y0 + h - w * 0.75 - i * (wr * 2.3), wr)));
    if (p.grille) parts.push(box([w - 0.01, h - 0.01, 0.012], p.grilleMaterial, { at: [0, y0 + 0.005, zf + 0.006], r: 0.004 }));
    return parts;
  },
});

// ─── Vaskesøyle ───────────────────────────────────────────────────────────────

export const washerDryer = defineProp({
  id: "washer-dryer",
  name: "Vaskesøyle",
  category: "appliances",
  description: "Vaskemaskin med tørketrommel stablet oppå (vaskesøyle med mellomlegg).",
  params: {
    width: 0.6,
    depth: 0.62,
    unitHeight: 0.85,
    material: APPLIANCE_WHITE,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    unitHeight: "Høyde per maskin (m) – total ≈ 2 × + 2 cm",
    material: "Kabinett",
  },
  build: (p) => {
    const gap = 0.02;
    return [
      ...washerParts("washer", p.width, p.depth, p.unitHeight, p.material),
      box([p.width, gap, p.depth - 0.02], "anthracite-alu", { at: [0, p.unitHeight, -0.01] }),
      ...washerParts("dryer", p.width, p.depth, p.unitHeight, p.material, p.unitHeight + gap),
    ];
  },
});

export default [fridge, tv, speaker, washerDryer];
