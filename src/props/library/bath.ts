import { box, cyl, defineProp, ellipse, extrude, group, lathe, light, rep, roundedRect, type Part } from "../engine";
import type { MaterialRef, Vec2 } from "../../model/types";
import { FRONT_T, faucet, fronts, or, ringZ, rod, slab, type Front, type HandleStyle } from "./_kit";

const APPLIANCE_WHITE: MaterialRef = { color: "#f3f3f1", roughness: 0.35, clearcoat: 0.3 };

// ─── Toalett ──────────────────────────────────────────────────────────────────

export const toilet = defineProp({
  id: "toilet",
  name: "Toalett",
  category: "bath",
  description:
    "Toalett, vegghengt eller gulvstående. Vegghengt (mount: wall) er veggmontert – bruk item.mount med høyde 0: bakkant i z = 0 og y = 0 er gulvnivå. Gulvstående har origo midt i fotavtrykket.",
  params: {
    mount: "wall" as "wall" | "floor",
    seatHeight: 0.42,
    lidOpen: false,
    material: "ceramic" as MaterialRef,
    seatMaterial: "" as MaterialRef,
    flushMaterial: "chrome" as MaterialRef,
  },
  docs: {
    mount: "wall (vegghengt, skjult sisterne + trykkplate på veggen) eller floor (gulvstående med sisterne)",
    seatHeight: "Setehøyde over gulv (m)",
    lidOpen: "Lokket oppe",
    material: "Porselen",
    seatMaterial: "Sete/lokk ('' = samme som porselen)",
    flushMaterial: "Trykkplate (vegghengt)",
  },
  build: (p) => {
    const parts: Part[] = [];
    const sm = or(p.seatMaterial, p.material);
    const wall = p.mount === "wall";
    const D = wall ? 0.54 : 0.68;
    const sh = p.seatHeight;
    const bowlH = 0.2;
    const by = sh - 0.02 - bowlH;
    const sz = 1.28;
    const bz = D - 0.18 * sz - 0.005;
    const bowl: Vec2[] = [
      [0, 0],
      [0.1, 0],
      [0.14, 0.05],
      [0.172, 0.15],
      [0.18, bowlH],
      [0.15, bowlH],
      [0.1, 0.1],
      [0, 0.08],
    ];
    parts.push(lathe(bowl, p.material, { at: [0, by, bz], scale: [1, 1, sz], seg: 32 }));
    if (wall) {
      parts.push(box([0.3, bowlH, bz], p.material, { at: [0, by, bz / 2], r: 0.05 }));
      parts.push(box([0.24, 0.16, 0.012], p.flushMaterial, { at: [0, 1.0, 0.006], r: 0.004 }));
      parts.push(box([0.06, 0.08, 0.004], p.material, { at: [-0.05, 1.04, 0.012] }), box([0.1, 0.08, 0.004], p.material, { at: [0.035, 1.04, 0.012] }));
    } else {
      parts.push(box([0.38, 0.38, 0.17], p.material, { at: [0, sh + 0.0, 0.085], r: 0.02 }));
      parts.push(box([0.2, 0.08, 0.04], p.flushMaterial, { at: [0, sh + 0.38, 0.11], r: 0.01 }));
      parts.push(box([0.24, by + 0.02, 0.38], p.material, { at: [0, 0, bz - 0.05], r: 0.06 }));
      parts.push(box([0.3, bowlH, 0.25], p.material, { at: [0, by, 0.25], r: 0.05 }));
    }
    // Sete + lokk
    const seatZ = bz;
    parts.push(slab(ellipse(0.36, 0.46, 40), 0.02, sh - 0.02, sm, { holes: [ellipse(0.22, 0.29, 32)], at: [0, seatZ], bevel: 0.004 }));
    if (p.lidOpen) {
      parts.push(group([slab(ellipse(0.36, 0.44, 40), 0.016, 0, sm, { bevel: 0.004 })], { at: [0, sh + 0.01, seatZ - 0.23], rot: [100, 0, 0] }));
    } else {
      parts.push(slab(ellipse(0.36, 0.45, 40), 0.016, sh, sm, { at: [0, seatZ], bevel: 0.004 }));
    }
    if (wall) return parts;
    return [group(parts, { at: [0, 0, -D / 2] })];
  },
});

// ─── Servant / baderomsinnredning ─────────────────────────────────────────────

export const vanity = defineProp({
  id: "vanity",
  name: "Baderomsinnredning",
  category: "bath",
  description:
    "Servantskap med benkeplate og nedfelt eller oppå-liggende vask, én eller to kummer. Vegghengt (mount: wall) er veggmontert – bruk item.mount med høyde 0: bakkant i z = 0 og y = 0 er gulvnivå.",
  params: {
    width: 1.0,
    depth: 0.48,
    height: 0.85,
    mount: "wall" as "wall" | "legs" | "plinth",
    basins: "single" as "single" | "double",
    basinStyle: "integrated" as "integrated" | "vessel" | "oval-vessel",
    drawers: 2,
    cabinetHeight: 0.5,
    countertop: "marble-white" as MaterialRef,
    frontMaterial: "oak" as MaterialRef,
    basinMaterial: "ceramic" as MaterialRef,
    faucetMaterial: "brushed-brass" as MaterialRef,
    handle: "edge" as HandleStyle,
    handleMaterial: "brushed-brass" as MaterialRef,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    height: "Høyde til topp benkeplate (m)",
    mount: "wall (vegghengt), legs (ben), plinth (sokkel)",
    basins: "single eller double (to kummer)",
    basinStyle: "integrated (nedfelt), vessel (rund bolleservant) eller oval-vessel (oval bolleservant)",
    drawers: "Antall skuffer i høyden (1–3)",
    cabinetHeight: "Skapets høyde inkl. plate (vegghengt) (m)",
    countertop: "Benkeplate",
    frontMaterial: "Fronter/korpus",
    basinMaterial: "Vask",
    faucetMaterial: "Kran",
    handle: "edge, bar, knob, none, handleless",
    handleMaterial: "Håndtak",
  },
  build: (p) => {
    const parts: Part[] = [];
    const { width: w, depth: d, height: H } = p;
    const t = 0.03;
    const top = H - t;
    let y0 = Math.max(0, H - p.cabinetHeight);
    if (p.mount !== "wall") y0 = p.mount === "legs" ? 0.15 : 0.08;
    if (p.mount === "legs") for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(box([0.035, y0, 0.035], p.frontMaterial, { at: [x * (w / 2 - 0.04), 0, z * (d / 2 - 0.05)] }));
    if (p.mount === "plinth") parts.push(box([w - 0.04, y0, d - 0.08], p.frontMaterial, { at: [0, 0, -0.04] }));
    // Korpus (lukket opp til 15 cm under platen, så kummen får plass)
    const bd = d - FRONT_T - 0.01;
    const zb = -d / 2;
    const solidTop = Math.max(y0 + 0.05, top - 0.16);
    parts.push(box([w, solidTop - y0, bd], p.frontMaterial, { at: [0, y0, zb + bd / 2] }));
    for (const s of [-1, 1]) parts.push(box([0.018, top - solidTop, bd], p.frontMaterial, { at: [s * (w / 2 - 0.009), solidTop, zb + bd / 2] }));
    parts.push(box([w, top - solidTop, 0.018], p.frontMaterial, { at: [0, solidTop, zb + 0.009] }));
    const nd = Math.max(1, Math.min(3, Math.round(p.drawers)));
    const list: Front[] = rep(nd, (i) => ({ x: 0, y: y0 + ((top - y0) * i) / nd, w, h: (top - y0) / nd, kind: "drawer" as const }));
    parts.push(...fronts(list, zb + bd, { material: p.frontMaterial, handle: p.handle, handleMaterial: p.handleMaterial }));

    // Benkeplate + kummer
    const n = p.basins === "double" ? 2 : 1;
    const xs = n === 2 ? [-w / 4, w / 4] : [0];
    const bw = Math.min(0.5, (w / n) * 0.72);
    const bdp = Math.min(0.36, d - 0.14);
    const bz = zb + d / 2 + 0.03;
    const holes: Vec2[][] = [];
    for (const x of xs) {
      if (p.basinStyle === "integrated") {
        holes.push(roundedRect(bw, bdp, 0.08, 6).map(([a, b]) => [a + x, b + bz] as Vec2));
        const r0 = 0.19;
        parts.push(
          lathe(
            [
              [r0, 0],
              [r0 * 0.85, -0.07],
              [r0 * 0.5, -0.115],
              [0, -0.125],
            ],
            p.basinMaterial,
            { at: [x, H - 0.001, bz], scale: [bw / (2 * r0), 1, bdp / (2 * r0)], seg: 32 },
          ),
        );
        parts.push(cyl(0.02, 0.003, "chrome", { at: [x, H - 0.126, bz], seg: 12, noShadow: true }));
        parts.push(faucet([x, H, bz - bdp / 2 - 0.04], p.faucetMaterial, { height: 0.2, reach: 0.13, style: "straight" }));
      } else {
        const R = Math.min(0.2, bw / 2);
        const oval = p.basinStyle === "oval-vessel";
        const rx = oval ? Math.min(0.28, (w / n) * 0.36) : R;
        const rz = oval ? Math.min(R, bdp / 2) : R;
        parts.push(
          lathe(
            [
              [0, 0],
              [R * 0.32, 0],
              [R * 0.85, R * 0.3],
              [R, R * 0.65],
              [R * 0.96, R * 0.68],
              [R * 0.8, R * 0.36],
              [R * 0.28, R * 0.06],
              [0, R * 0.06],
            ],
            p.basinMaterial,
            { at: [x, H, bz + 0.02], scale: [rx / R, 1, rz / R], seg: 40 },
          ),
        );
        parts.push(faucet([x, H, bz + 0.02 - rz - 0.05], p.faucetMaterial, { height: 0.36, reach: rz + 0.02 }));
      }
    }
    parts.push(
      slab(
        [
          [-w / 2, zb],
          [w / 2, zb],
          [w / 2, d / 2],
          [-w / 2, d / 2],
        ],
        t,
        top,
        p.countertop,
        holes.length ? { holes } : {},
      ),
    );
    if (p.mount === "wall") return [group(parts, { at: [0, 0, d / 2] })];
    return parts;
  },
});

// ─── Badekar ──────────────────────────────────────────────────────────────────

export const bathtub = defineProp({
  id: "bathtub",
  name: "Badekar",
  category: "bath",
  description: "Badekar: frittstående ovalt eller innebygd rektangulært med kledning. Lengden ligger langs x.",
  params: {
    style: "freestanding" as "freestanding" | "built-in",
    length: 1.7,
    width: 0.8,
    height: 0.58,
    material: "ceramic" as MaterialRef,
    panelMaterial: "tiles-white" as MaterialRef,
    faucet: "floor" as "floor" | "deck" | "wall" | "none",
    faucetSide: "right" as "left" | "right",
    faucetMaterial: "chrome" as MaterialRef,
  },
  docs: {
    style: "freestanding (frittstående oval) eller built-in (innebygd med kledning)",
    length: "Lengde (m)",
    width: "Bredde (m)",
    height: "Høyde til kant (m)",
    material: "Karets materiale",
    panelMaterial: "Kledning rundt innebygd kar (fliser, tre, microcement …)",
    faucet: "floor (gulvstående kran, står ca. 12 cm utenfor enden), deck (på kanten), wall (fra bakveggen, −z), none",
    faucetSide: "Hvilken ende kranen står i",
    faucetMaterial: "Kran",
  },
  build: (p) => {
    const parts: Part[] = [];
    const L = p.length;
    const W = p.width;
    const H = p.height;
    const side = p.faucetSide === "left" ? -1 : 1;
    if (p.style === "freestanding") {
      const R = W / 2;
      const prof: Vec2[] = [
        [0, 0],
        [R * 0.72, 0],
        [R * 0.84, 0.03],
        [R * 0.95, H * 0.5],
        [R, H],
        [R - 0.028, H + 0.004],
        [R - 0.06, H * 0.55],
        [R * 0.68, 0.1],
        [0, 0.09],
      ];
      parts.push(lathe(prof, p.material, { scale: [L / W, 1, 1], seg: 56 }));
    } else {
      const t = 0.02;
      for (const z of [-1, 1]) parts.push(box([L, H - t, t], p.panelMaterial, { at: [0, 0, z * (W / 2 - t / 2)] }));
      for (const x of [-1, 1]) parts.push(box([t, H - t, W - 2 * t], p.panelMaterial, { at: [x * (L / 2 - t / 2), 0, 0] }));
      const iw = L - 0.16;
      const id = W - 0.16;
      parts.push(slab(roundedRect(L, W, 0.01, 2), t, H - t, p.material, { holes: [roundedRect(iw, id, 0.06, 6)] }));
      const yb = 0.1;
      const wallH = H - t - yb;
      parts.push(box([iw, 0.01, id], p.material, { at: [0, yb, 0] }));
      for (const z of [-1, 1]) parts.push(box([iw, wallH, 0.01], p.material, { at: [0, yb, z * (id / 2)] }));
      for (const x of [-1, 1]) parts.push(box([0.01, wallH, id], p.material, { at: [x * (iw / 2), yb, 0] }));
      parts.push(cyl(0.025, 0.003, "chrome", { at: [-side * (iw / 2 - 0.12), yb + 0.01, 0], seg: 12 }));
    }
    const rotY = side > 0 ? -90 : 90;
    if (p.faucet === "floor") {
      const fx = side * (L / 2 + 0.12);
      parts.push(
        group(
          [
            cyl(0.04, 0.01, p.faucetMaterial, { seg: 20 }),
            cyl(0.016, H + 0.2, p.faucetMaterial, { seg: 16 }),
            rod([0, H + 0.19, 0], [0, H + 0.19, 0.2], 0.013, p.faucetMaterial),
            cyl(0.014, 0.03, p.faucetMaterial, { at: [0, H + 0.16, 0.19], seg: 12 }),
            rod([0, H + 0.05, 0], [0.06, H + 0.07, 0], 0.007, p.faucetMaterial),
          ],
          { at: [fx, 0, 0], rot: [0, rotY, 0] },
        ),
      );
    } else if (p.faucet === "deck") {
      const fx = side * (L / 2 - (p.style === "built-in" ? 0.045 : 0.03));
      parts.push(group([faucet([0, 0, 0], p.faucetMaterial, { height: 0.2, reach: 0.14, style: "straight" })], { at: [fx, H, 0], rot: [0, rotY, 0] }));
    } else if (p.faucet === "wall") {
      parts.push(faucet([0, H + 0.15, -W / 2], p.faucetMaterial, { reach: 0.18, style: "wall" }));
    }
    return parts;
  },
});

// ─── Dusj ─────────────────────────────────────────────────────────────────────

export const shower = defineProp({
  id: "shower",
  name: "Dusj",
  category: "bath",
  description:
    "Dusjsone med fast glassvegg, kabinett eller glassdør i en murt nisje. Bakvegg ved −z (armatur monteres der).",
  params: {
    style: "walk-in" as "walk-in" | "enclosure" | "alcove",
    width: 0.9,
    depth: 0.9,
    height: 2.0,
    glassWidth: 0.8,
    sideGlass: "none" as "none" | "left" | "right",
    tray: "flush" as "flush" | "low",
    glassMaterial: "glass" as MaterialRef,
    frameMaterial: "black-metal" as MaterialRef,
    fixtureMaterial: "black-metal" as MaterialRef,
    trayMaterial: "white-matte" as MaterialRef,
    rainHead: true,
  },
  docs: {
    style: "walk-in (én fast glassvegg foran, åpning på høyre side) | enclosure (glassfront med dør) | alcove (rammeløs glassdør mellom to vegger)",
    width: "Bredde (m)",
    depth: "Dybde (m)",
    height: "Glasshøyde (m)",
    glassWidth: "Bredde på fast glassvegg ved walk-in (m)",
    sideGlass: "Ekstra glassvegg på venstre/høyre side (enclosure)",
    tray: "flush (gulv med sluk) eller low (lav dusjbunn)",
    glassMaterial: "Glass (glass, glass-frosted, glass-smoked)",
    frameMaterial: "Profiler",
    fixtureMaterial: "Armatur (chrome, black-metal, brushed-brass)",
    trayMaterial: "Dusjbunn",
    rainHead: "Takdusj",
  },
  build: (p) => {
    const parts: Part[] = [];
    const W = p.width;
    const D = p.depth;
    const y0 = p.tray === "low" ? 0.04 : 0;
    if (p.tray === "low") parts.push(box([W, 0.04, D], p.trayMaterial, { r: 0.005 }));
    parts.push(box([W - 0.2, 0.004, 0.06], "steel", { at: [0, y0, -D / 2 + 0.08], noShadow: true }));
    const gt = 0.008;
    const gh = p.height;
    const zf = D / 2 - 0.02;
    const glassPanel = (x0: number, x1: number, z: number): Part[] => [
      box([x1 - x0, gh, gt], p.glassMaterial, { at: [(x0 + x1) / 2, y0, z], noShadow: true }),
      box([x1 - x0, 0.02, 0.02], p.frameMaterial, { at: [(x0 + x1) / 2, y0, z] }),
    ];
    if (p.style === "alcove") {
      // Én glassdør uten skinner, med hengsler på venstre nisjevegg.
      const edge = W / 2;
      parts.push(box([W - 0.012, gh - 0.012, gt], p.glassMaterial, { at: [0, y0 + 0.012, zf], noShadow: true }));
      for (const y of [0.2, gh - 0.28]) {
        parts.push(box([0.05, 0.075, 0.026], p.frameMaterial, { at: [-edge + 0.025, y0 + y, zf], r: 0.003 }));
      }
      const grip = edge - 0.075;
      parts.push(rod([grip, y0 + 1, zf - 0.035], [grip, y0 + 1, zf + 0.035], 0.012, p.frameMaterial));
      for (const z of [zf - 0.035, zf + 0.035]) {
        parts.push(rod([grip, y0 + 1, z - 0.005], [grip, y0 + 1, z + 0.005], 0.025, p.frameMaterial));
      }
    } else if (p.style === "walk-in") {
      const gw = Math.min(W, p.glassWidth);
      const x0 = -W / 2;
      parts.push(...glassPanel(x0, x0 + gw, zf));
      parts.push(box([0.02, gh, 0.02], p.frameMaterial, { at: [x0 + 0.01, y0, zf] }));
      parts.push(rod([x0 + gw - 0.02, y0 + gh - 0.02, zf], [x0 + gw - 0.02, y0 + gh - 0.02, -D / 2], 0.008, p.frameMaterial));
    } else {
      const half = W / 2;
      parts.push(...glassPanel(-half, 0.02, zf));
      parts.push(...glassPanel(-0.02, half, zf + 0.025));
      parts.push(box([W, 0.02, 0.05], p.frameMaterial, { at: [0, y0 + gh - 0.02, zf + 0.012] }));
      parts.push(rod([0.06, y0 + 0.9, zf + 0.03], [0.06, y0 + 1.25, zf + 0.03], 0.009, p.frameMaterial), rod([0.06, y0 + 1.0, zf + 0.025], [0.06, y0 + 1.0, zf + 0.05], 0.006, p.frameMaterial));
      if (p.sideGlass !== "none") {
        const sx = p.sideGlass === "left" ? -W / 2 + 0.01 : W / 2 - 0.01;
        parts.push(box([gt, gh, D - 0.03], p.glassMaterial, { at: [sx, y0, -0.015], noShadow: true }), box([0.02, 0.02, D - 0.03], p.frameMaterial, { at: [sx, y0, -0.015] }));
      }
    }
    // Armatur på bakveggen
    const fm = p.fixtureMaterial;
    const zw = -D / 2;
    parts.push(box([0.16, 0.16, 0.012], fm, { at: [0, 1.0, zw + 0.006], r: 0.004 }));
    parts.push(cyl(0.022, 0.04, fm, { at: [0.04, 1.08, zw + 0.012], rot: [90, 0, 0], seg: 16 }), cyl(0.022, 0.04, fm, { at: [-0.04, 1.08, zw + 0.012], rot: [90, 0, 0], seg: 16 }));
    if (p.rainHead) {
      const top = Math.max(gh, 2.0) + 0.1;
      parts.push(rod([0, 1.08, zw + 0.03], [0, top, zw + 0.03], 0.011, fm));
      parts.push(rod([0, top, zw + 0.03], [0, top, zw + 0.34], 0.011, fm));
      parts.push(cyl(0.15, 0.012, fm, { at: [0, top - 0.02, zw + 0.34], seg: 40 }));
      parts.push(cyl(0.012, 0.12, fm, { at: [0.12, 1.1, zw + 0.04], rTop: 0.02, rot: [-20, 0, 0], seg: 12 }));
    }
    return parts;
  },
});

// ─── Speil ────────────────────────────────────────────────────────────────────

function mirrorShape(shape: "rect" | "round" | "arched", w: number, h: number): Vec2[] {
  if (shape === "round") return ellipse(w, h, 64).map(([x, y]) => [x, y + h / 2] as Vec2);
  if (shape === "arched") {
    const r = w / 2;
    const ys = Math.max(0.01, h - r);
    const pts: Vec2[] = [
      [-r, 0],
      [r, 0],
    ];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI;
      pts.push([Math.cos(a) * r, ys + Math.sin(a) * r]);
    }
    return pts;
  }
  return roundedRect(w, h, Math.min(0.02, w / 4), 4).map(([x, y]) => [x, y + h / 2] as Vec2);
}

export const mirror = defineProp({
  id: "mirror",
  name: "Speil",
  category: "bath",
  description:
    "Veggmontert – bruk item.mount. Speil: rektangulært, rundt eller buet (arched), med valgfri ramme, speilskap og lys. Origo = underkant midt, bakkant i z = 0.",
  params: {
    shape: "rect" as "rect" | "round" | "arched",
    width: 0.6,
    height: 0.8,
    frame: 0.02,
    frameMaterial: "brushed-brass" as MaterialRef,
    cabinet: false,
    cabinetDepth: 0.14,
    reflect: false,
    cabinetMaterial: "white-matte" as MaterialRef,
    light: false,
  },
  docs: {
    shape: "rect, round (ellipse ved ulik bredde/høyde), arched (rund bue på toppen)",
    width: "Bredde (m)",
    height: "Høyde (m)",
    frame: "Rammebredde (m), 0 = rammeløst",
    frameMaterial: "Ramme",
    cabinet: "Speilskap (alltid rektangulært) med to speildører",
    cabinetDepth: "Dybde på speilskap (m)",
    cabinetMaterial: "Speilskapets korpus",
    reflect: "Vis rommet i speilet i Inne-modus",
    light: "Lyslist over speilet",
  },
  build: (p) => {
    const parts: Part[] = [];
    const { width: w, height: h } = p;
    if (p.cabinet) {
      const d = p.cabinetDepth;
      parts.push(box([w, h, d - FRONT_T], p.cabinetMaterial, { at: [0, 0, (d - FRONT_T) / 2] }));
      const list: Front[] = [
        { x: -w / 4, y: 0, w: w / 2, h, kind: "mirror", hinge: "left" },
        { x: w / 4, y: 0, w: w / 2, h, kind: "mirror", hinge: "right" },
      ];
      parts.push(...fronts(list, d - FRONT_T, { material: p.cabinetMaterial, handle: "none", handleMaterial: p.cabinetMaterial }));
    } else {
      const f = Math.max(0, p.frame);
      const inner = mirrorShape(p.shape, w - 2 * f, h - 2 * f).map(([x, y]) => [x, y + f] as Vec2);
      parts.push(extrude(inner, 0.006, "mirror", { at: [0, 0, 0.012 + (f > 0 ? 0.004 : 0)], noShadow: true }));
      parts.push(extrude(mirrorShape(p.shape, w - 2 * f - 0.02, h - 2 * f - 0.02).map(([x, y]) => [x, y + f + 0.01] as Vec2), 0.012, "black-matte", { at: [0, 0, 0.006] }));
      if (f > 0) parts.push(extrude(mirrorShape(p.shape, w, h), 0.025, p.frameMaterial, { at: [0, 0, 0.0125], holes: [inner] }));
    }
    if (p.light) {
      const lw = p.cabinet || p.shape === "rect" ? w * 0.9 : w * 0.5;
      parts.push(box([lw, 0.025, 0.05], "lamp-glow", { at: [0, h + 0.02, 0.025], r: 0.006 }));
      parts.push(light({ at: [0, h + 0.0, 0.15], intensity: 0.6, distance: 2.5 }));
    }
    return parts;
  },
});

// ─── Håndklestativ ────────────────────────────────────────────────────────────

export const towelRail = defineProp({
  id: "towel-rail",
  name: "Håndklestativ",
  category: "bath",
  description: "Veggmontert – bruk item.mount. Håndkletørker (ladder) eller enkel håndklestang (bar), med valgfritt håndkle. Origo = underkant midt, bakkant i z = 0.",
  params: {
    style: "ladder" as "ladder" | "bar",
    width: 0.5,
    height: 0.8,
    bars: 6,
    material: "black-metal" as MaterialRef,
    towel: true,
    towelMaterial: "linen-white" as MaterialRef,
  },
  docs: {
    style: "ladder (varmestige) eller bar (enkel stang)",
    width: "Bredde (m)",
    height: "Høyde for ladder (m)",
    bars: "Antall tverrstenger (ladder)",
    material: "Metall (chrome, black-metal, brushed-brass)",
    towel: "Håndkle hengende over",
    towelMaterial: "Håndkle",
  },
  build: (p) => {
    const parts: Part[] = [];
    const m = p.material;
    const z = 0.06;
    let towelY = 0;
    if (p.style === "bar") {
      parts.push(rod([-p.width / 2, 0.02, z], [p.width / 2, 0.02, z], 0.01, m));
      for (const s of [-1, 1]) parts.push(rod([s * (p.width / 2 - 0.02), 0.02, 0], [s * (p.width / 2 - 0.02), 0.02, z], 0.008, m), cyl(0.022, 0.008, m, { at: [s * (p.width / 2 - 0.02), 0.02, 0], rot: [90, 0, 0], seg: 16 }));
      towelY = 0.03;
    } else {
      for (const s of [-1, 1]) {
        const x = s * (p.width / 2 - 0.015);
        parts.push(cyl(0.013, p.height, m, { at: [x, 0, z], seg: 12 }));
        for (const y of [0.1, p.height - 0.1]) parts.push(rod([x, y, 0], [x, y, z], 0.008, m, { seg: 8 }));
      }
      const n = Math.max(2, Math.round(p.bars));
      rep(n, (i) => {
        const y = 0.06 + ((p.height - 0.12) * i) / (n - 1);
        parts.push(rod([-p.width / 2 + 0.015, y, z], [p.width / 2 - 0.015, y, z], 0.009, m, { seg: 10 }));
      });
      towelY = 0.06 + ((p.height - 0.12) * (n - 2)) / (n - 1) + 0.01;
    }
    if (p.towel) {
      const tw = Math.min(0.5, p.width - 0.08);
      parts.push(box([tw, 0.02, 0.035], p.towelMaterial, { at: [0, towelY, z], r: 0.008 }));
      parts.push(box([tw, 0.45, 0.012], p.towelMaterial, { at: [0, towelY - 0.44, z + 0.02], r: 0.005 }));
      parts.push(box([tw, 0.35, 0.012], p.towelMaterial, { at: [0, towelY - 0.34, z - 0.02], r: 0.005 }));
    }
    return parts;
  },
});

// ─── Vaskemaskin ──────────────────────────────────────────────────────────────

/** Vaskemaskin/tørketrommel-kropp. Origo = midt i fotavtrykket, front mot +z, bunn i y = `y`. */
export function washerParts(kind: "washer" | "dryer", w: number, d: number, h: number, material: MaterialRef, y = 0): Part[] {
  const parts: Part[] = [];
  parts.push(box([w, h, d], material, { at: [0, y, 0], r: 0.012 }));
  const zf = d / 2;
  const panelH = Math.min(0.12, h * 0.15);
  parts.push(box([w - 0.03, panelH - 0.02, 0.004], { color: "#e3e3e0", roughness: 0.4 }, { at: [0, y + h - panelH, zf] }));
  parts.push(box([0.12, 0.035, 0.004], "screen-black", { at: [0.02, y + h - panelH / 2 - 0.025, zf + 0.004] }));
  parts.push(cyl(0.025, 0.02, "steel", { at: [w * 0.3, y + h - panelH / 2, zf], rot: [90, 0, 0], seg: 20 }));
  parts.push(box([0.16, panelH - 0.04, 0.006], material, { at: [-w / 2 + 0.11, y + h - panelH + 0.01, zf + 0.002], r: 0.003 }));
  const cy = y + (h - panelH) * 0.5;
  const R = Math.min(w, h - panelH) * 0.32;
  parts.push(ringZ(R, R * 0.74, 0.035, kind === "washer" ? "steel" : "white-matte", [0, cy, zf]));
  parts.push(cyl(R * 0.76, 0.02, kind === "washer" ? "glass-smoked" : "glass-frosted", { at: [0, cy, zf], rot: [90, 0, 0], seg: 40, noShadow: true }));
  parts.push(box([0.04, 0.07, 0.03], "anthracite-alu", { at: [R + 0.005, cy - 0.035, zf], r: 0.006 }));
  return parts;
}

export const washingMachine = defineProp({
  id: "washing-machine",
  name: "Vaskemaskin",
  category: "bath",
  description: "Frontmatet vaskemaskin (eller tørketrommel via kind).",
  params: {
    kind: "washer" as "washer" | "dryer",
    width: 0.6,
    depth: 0.6,
    height: 0.85,
    material: APPLIANCE_WHITE,
  },
  docs: {
    kind: "washer (vaskemaskin) eller dryer (tørketrommel)",
    width: "Bredde (m)",
    depth: "Dybde (m)",
    height: "Høyde (m)",
    material: "Kabinett (hvit, steel, anthracite-alu …)",
  },
  build: (p) => washerParts(p.kind, p.width, p.depth, p.height, p.material),
});

export default [toilet, vanity, bathtub, shower, mirror, towelRail, washingMachine];
