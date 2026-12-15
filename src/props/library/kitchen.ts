import { box, cyl, defineProp, group, lathe, light, rep, roundedRect, seeded, sphere, type Part } from "../engine";
import type { MaterialRef, Vec2 } from "../../model/types";
import { FRONT_T, SATIN_STEEL, clamp, faucet, fronts, or, profileX, rod, slab, type Front, type HandleStyle } from "./_kit";

type BaseLayout = "mixed" | "drawers" | "doors";
type Column = "none" | "fridge" | "oven" | "pantry";
type HoodStyle = "chimney" | "box" | "slim";

/** Front-overheng: benkeplaten stikker så mye ut foran frontene. */
const COUNTER_NOSE = 0.025;
const COOKTOP_MAT: MaterialRef = { color: "#121213", roughness: 0.08, metalness: 0.2, clearcoat: 1 };
const BURNER_MAT: MaterialRef = { color: "#3a3a3d", roughness: 0.4 };

// ─── Felles: underskap-rekke med benk, vask og koketopp ───────────────────────

interface Module {
  x0: number;
  x1: number;
  kind: "sink" | "cook" | "drawers" | "door" | "filler";
}

/** Fordel x0..x1 i moduler rundt faste vask-/koketopp-moduler. */
function planModules(x0: number, x1: number, fixed: { c: number; w: number; kind: "sink" | "cook" }[], frontWidth: number, layout: BaseLayout): Module[] {
  const runW = x1 - x0;
  const sumW = fixed.reduce((a, f) => a + f.w, 0);
  const k = sumW > runW ? runW / sumW : 1;
  const fx = fixed.map((f) => ({ ...f, w: f.w * k })).sort((a, b) => a.c - b.c);
  // Klem innenfor løpet og løs overlapp fra venstre
  let cursor = x0;
  for (const f of fx) {
    f.c = clamp(f.c, Math.max(cursor, x0) + f.w / 2, x1 - f.w / 2);
    cursor = f.c + f.w / 2;
  }
  // …og fra høyre om noe havnet utenfor
  let right = x1;
  for (let i = fx.length - 1; i >= 0; i--) {
    fx[i].c = Math.min(fx[i].c, right - fx[i].w / 2);
    right = fx[i].c - fx[i].w / 2;
  }
  const mods: Module[] = [];
  let alt = 0;
  const fill = (a: number, b: number) => {
    const g = b - a;
    if (g < 0.005) return;
    if (g < 0.15) {
      mods.push({ x0: a, x1: b, kind: "filler" });
      return;
    }
    const n = Math.max(1, Math.round(g / frontWidth));
    for (let i = 0; i < n; i++) {
      let kind: Module["kind"] = "door";
      if (layout === "drawers") kind = "drawers";
      if (layout === "mixed") kind = alt % 2 === 0 ? "drawers" : "door";
      alt++;
      mods.push({ x0: a + (g * i) / n, x1: a + (g * (i + 1)) / n, kind });
    }
  };
  let c = x0;
  for (const f of fx) {
    fill(c, f.c - f.w / 2);
    mods.push({ x0: f.c - f.w / 2, x1: f.c + f.w / 2, kind: f.kind });
    c = f.c + f.w / 2;
  }
  fill(c, x1);
  return mods;
}

interface RunOpts {
  x0: number;
  x1: number;
  /** Korpusets bakkant og forkant (før fronter). */
  zBack: number;
  zFront: number;
  /** Benkeplatens utstrekning. */
  counterX0: number;
  counterX1: number;
  counterZ0: number;
  counterZ1: number;
  counterHeight: number;
  counterThickness: number;
  plinth: number;
  frontMaterial: MaterialRef;
  carcassMaterial: MaterialRef;
  countertop: MaterialRef;
  handle: HandleStyle;
  handleMaterial: MaterialRef;
  frontWidth: number;
  layout: BaseLayout;
  sinkX: number | null;
  cookX: number | null;
  ovenBelow?: boolean;
  sinkMaterial: MaterialRef;
  faucetMaterial: MaterialRef;
}

function ovenFront(x: number, ay: number, zFront: number, w: number, ah: number, finish: MaterialRef): Part[] {
  const parts: Part[] = [];
  parts.push(box([w - 0.006, ah - 0.006, 0.022], finish, { at: [x, ay + 0.003, zFront + 0.011], r: 0.002 }));
  parts.push(box([w - 0.06, ah - 0.13, 0.004], "glass-smoked", { at: [x, ay + 0.03, zFront + 0.022], noShadow: true }));
  parts.push(box([w - 0.06, 0.04, 0.004], "black-lacquer", { at: [x, ay + ah - 0.07, zFront + 0.022] }));
  parts.push(rod([x - w / 2 + 0.06, ay + ah - 0.1, zFront + 0.05], [x + w / 2 - 0.06, ay + ah - 0.1, zFront + 0.05], 0.007, "steel"));
  for (const s of [-1, 1]) parts.push(rod([x + s * (w / 2 - 0.08), ay + ah - 0.1, zFront + 0.022], [x + s * (w / 2 - 0.08), ay + ah - 0.1, zFront + 0.05], 0.005, "steel"));
  return parts;
}

function baseRun(o: RunOpts): Part[] {
  const parts: Part[] = [];
  const runW = o.x1 - o.x0;
  if (runW <= 0.05) return parts;
  const cx = (o.x0 + o.x1) / 2;
  const bd = o.zFront - o.zBack;
  const t = o.counterThickness;
  const bodyTop = o.counterHeight - t;
  // Sokkel (tilbaketrukket) + korpus
  parts.push(box([runW, o.plinth, bd - 0.06], o.carcassMaterial, { at: [cx, 0, o.zBack + (bd - 0.06) / 2] }));

  // Moduler
  const fixed: { c: number; w: number; kind: "sink" | "cook" }[] = [];
  if (o.sinkX !== null) fixed.push({ c: o.sinkX, w: 0.8, kind: "sink" });
  if (o.cookX !== null) fixed.push({ c: o.cookX, w: o.ovenBelow ? 0.6 : 0.8, kind: "cook" });
  const mods = planModules(o.x0, o.x1, fixed, o.frontWidth, o.layout);
  const fh = bodyTop - o.plinth;
  const list: Front[] = [];
  let doorIdx = 0;
  for (const m of mods) {
    const w = m.x1 - m.x0;
    const mx = (m.x0 + m.x1) / 2;
    if (m.kind === "filler") {
      list.push({ x: mx, y: o.plinth, w, h: fh, kind: "panel" });
    } else if (m.kind === "cook" && o.ovenBelow && w >= 0.5 && fh >= 0.6) {
      const ovenHeight = 0.595;
      list.push({ x: mx, y: o.plinth, w, h: fh - ovenHeight, kind: "drawer" });
      parts.push(...ovenFront(mx, bodyTop - ovenHeight, o.zFront, w, ovenHeight, "black-lacquer"));
    } else if (m.kind === "drawers" || m.kind === "cook") {
      const ws = m.kind === "cook" ? [0.4, 0.4, 0.2] : [0.36, 0.36, 0.28];
      let y = o.plinth;
      for (const k of ws) {
        list.push({ x: mx, y, w, h: fh * k, kind: "drawer" });
        y += fh * k;
      }
    } else if (w >= 0.7) {
      list.push({ x: mx - w / 4, y: o.plinth, w: w / 2, h: fh, kind: "door", hinge: "left" });
      list.push({ x: mx + w / 4, y: o.plinth, w: w / 2, h: fh, kind: "door", hinge: "right" });
    } else {
      list.push({ x: mx, y: o.plinth, w, h: fh, kind: "door", hinge: doorIdx % 2 === 0 ? "left" : "right" });
      doorIdx++;
    }
  }
  parts.push(...fronts(list, o.zFront, { material: o.frontMaterial, handle: o.handle, handleMaterial: o.handleMaterial }));

  // Benkeplate (med utsparing for vask)
  const sinkMod = mods.find((m) => m.kind === "sink");
  const cookMod = mods.find((m) => m.kind === "cook");
  const sw = sinkMod ? Math.min(0.5, sinkMod.x1 - sinkMod.x0 - 0.12) : 0;
  const sd = Math.min(0.4, bd - 0.16);
  const sz = o.zBack + bd / 2 + 0.03;
  const counterShape: Vec2[] = [
    [o.counterX0, o.counterZ0],
    [o.counterX1, o.counterZ0],
    [o.counterX1, o.counterZ1],
    [o.counterX0, o.counterZ1],
  ];
  const holes: Vec2[][] = [];
  if (sinkMod && sw > 0.2) {
    const sx = (sinkMod.x0 + sinkMod.x1) / 2;
    holes.push(roundedRect(sw, sd, 0.03, 4).map(([x, z]) => [x + sx, z + sz] as Vec2));
    // Skjær også ut korpuset, ellers dekker skapets topp den underlimte kummen.
    const cut = roundedRect(sw + 0.012, sd + 0.012, 0.006, 2).map(([x, z]): Vec2 => [sx + x, sz + z]);
    parts.push(slab([[o.x0, o.zBack], [o.x1, o.zBack], [o.x1, o.zFront], [o.x0, o.zFront]],
      bodyTop - o.plinth, o.plinth, o.carcassMaterial, { holes: [cut] }));
    const depth = 0.19;
    const yb = bodyTop - depth;
    parts.push(box([sw, 0.006, sd], o.sinkMaterial, { at: [sx, yb, sz] }));
    parts.push(box([sw, depth, 0.006], o.sinkMaterial, { at: [sx, yb, sz - sd / 2] }), box([sw, depth, 0.006], o.sinkMaterial, { at: [sx, yb, sz + sd / 2] }));
    parts.push(box([0.006, depth, sd], o.sinkMaterial, { at: [sx - sw / 2, yb, sz] }), box([0.006, depth, sd], o.sinkMaterial, { at: [sx + sw / 2, yb, sz] }));
    parts.push(cyl(0.035, 0.004, "steel", { at: [sx, yb + 0.006, sz], seg: 16 }));
    parts.push(faucet([sx, o.counterHeight, sz - sd / 2 - 0.045], o.faucetMaterial, { height: 0.34, reach: 0.22 }));
  } else {
    parts.push(box([runW, bodyTop - o.plinth, bd], o.carcassMaterial, { at: [cx, o.plinth, o.zBack + bd / 2] }));
  }
  parts.push(slab(counterShape, t, bodyTop, o.countertop, holes.length ? { holes } : {}));
  if (cookMod) {
    const cw = Math.min(0.6, cookMod.x1 - cookMod.x0 - 0.1);
    const ccx = (cookMod.x0 + cookMod.x1) / 2;
    const cz = o.zBack + bd / 2 + 0.01;
    parts.push(box([cw, 0.006, 0.51], COOKTOP_MAT, { at: [ccx, o.counterHeight, cz], r: 0.002 }));
    for (const [dx, dz, r] of [
      [-0.15, -0.11, 0.09],
      [0.15, -0.11, 0.07],
      [-0.15, 0.12, 0.07],
      [0.15, 0.12, 0.1],
    ])
      parts.push(cyl(r * (cw / 0.6), 0.001, BURNER_MAT, { at: [ccx + dx * (cw / 0.6), o.counterHeight + 0.006, cz + dz], seg: 32, noShadow: true }));
  }
  return parts;
}

// ─── Høyskap (kjøleskap / ovn / skap) ────────────────────────────────────────

function tallColumn(kind: Column, x: number, w: number, zBack: number, zFront: number, height: number, plinth: number, side: "left" | "right", o: { frontMaterial: MaterialRef; carcassMaterial: MaterialRef; handle: HandleStyle; handleMaterial: MaterialRef }): Part[] {
  if (kind === "none") return [];
  const parts: Part[] = [];
  const bd = zFront - zBack;
  parts.push(box([w, plinth, bd - 0.06], o.carcassMaterial, { at: [x, 0, zBack + (bd - 0.06) / 2] }));
  parts.push(box([w, height - plinth, bd], o.carcassMaterial, { at: [x, plinth, zBack + bd / 2] }));
  const H = height - plinth;
  const hinge = side;
  const list: Front[] = [];
  const topH = H > 1.9 ? Math.min(0.4, H - 1.75) : 0;
  const mainH = H - topH;
  if (kind === "fridge") {
    list.push({ x, y: plinth, w, h: mainH * 0.38, kind: "door", hinge, handleY: plinth + mainH * 0.38 - 0.2 });
    list.push({ x, y: plinth + mainH * 0.38, w, h: mainH * 0.62, kind: "door", hinge, handleY: plinth + mainH * 0.38 + 0.22 });
  } else if (kind === "pantry") {
    list.push({ x, y: plinth, w, h: mainH, kind: "door", hinge });
  } else {
    // Ovn i arbeidshøyde, kombi-/mikroovn over, skuffer under
    const ovenY = Math.max(plinth + 0.3, 0.75);
    const ovenH = 0.595;
    const microH = 0.455;
    list.push({ x, y: plinth, w, h: (ovenY - plinth) / 2, kind: "drawer" }, { x, y: plinth + (ovenY - plinth) / 2, w, h: (ovenY - plinth) / 2, kind: "drawer" });
    for (const [ay, ah] of [
      [ovenY, ovenH],
      [ovenY + ovenH, microH],
    ]) {
      if (ay + ah > plinth + mainH + 0.001) continue;
      parts.push(...ovenFront(x, ay, zFront, w, ah, SATIN_STEEL));
    }
    const restY = ovenY + ovenH + microH;
    if (plinth + mainH - restY > 0.05) list.push({ x, y: restY, w, h: plinth + mainH - restY, kind: "door", hinge });
  }
  if (topH > 0) list.push({ x, y: plinth + mainH, w, h: topH, kind: "door", hinge, handleY: plinth + mainH + 0.08 });
  parts.push(...fronts(list, zFront, { material: o.frontMaterial, handle: o.handle, handleMaterial: o.handleMaterial }));
  return parts;
}

// ─── Kjøkkenvifte ─────────────────────────────────────────────────────────────

/** Ventilator. Origo = underkant midt, bakkant i z = 0 (veggmontert). */
function hoodParts(style: HoodStyle, w: number, d: number, chimney: number, m: MaterialRef): Part[] {
  const parts: Part[] = [];
  if (style === "slim") {
    parts.push(box([w, 0.05, d], m, { at: [0, 0, d / 2], r: 0.004 }));
  } else if (style === "box") {
    parts.push(box([w, 0.3, d], m, { at: [0, 0, d / 2], r: 0.006 }));
    if (chimney > 0) parts.push(box([0.3, chimney, 0.26], m, { at: [0, 0.3, 0.13] }));
  } else {
    const prof: Vec2[] = [
      [0, 0],
      [d, 0],
      [d, 0.07],
      [0.27, 0.38],
      [0, 0.38],
    ];
    parts.push(profileX(prof, w, m));
    if (chimney > 0) parts.push(box([0.27, chimney, 0.25], m, { at: [0, 0.38, 0.125] }));
  }
  parts.push(box([w - 0.06, 0.004, d - 0.06], "anthracite-alu", { at: [0, -0.002, d / 2], noShadow: true }));
  for (const s of [-1, 1]) parts.push(cyl(0.025, 0.003, "lamp-glow", { at: [s * w * 0.3, -0.004, d * 0.7], seg: 16, noShadow: true }));
  parts.push(light({ at: [0, -0.05, d * 0.6], intensity: 0.4, distance: 1.5 }));
  return parts;
}

export const rangeHood = defineProp({
  id: "range-hood",
  name: "Kjøkkenvifte",
  category: "kitchen",
  description: "Veggmontert – bruk item.mount. Kjøkkenvifte: skrå kappe med pipe (chimney), boks, eller slank under-skap. Origo = underkant midt, bakkant i z = 0. Monteres typisk 0.65 m over benken (underkant ca. 1.55 m).",
  params: {
    style: "chimney" as HoodStyle,
    width: 0.8,
    depth: 0.5,
    chimneyHeight: 0.7,
    material: SATIN_STEEL,
  },
  docs: {
    style: "chimney (skrå kappe + pipe), box (rektangulær), slim (flat, under skap)",
    width: "Bredde (m)",
    depth: "Dybde ut fra veggen (m)",
    chimneyHeight: "Høyde på pipe over kappen (m), 0 = ingen",
    material: "Materiale (steel, white-matte, black-matte, …)",
  },
  build: (p) => hoodParts(p.style, p.width, p.depth, p.chimneyHeight, p.material),
});

// ─── Kjøkkeninnredning (rekke) ────────────────────────────────────────────────

/** Pynt på åpne hyller: kopper, tallerkenstabler, krukker og boller. */
function shelfDecor(x0: number, x1: number, y: number, z: number, rnd: ReturnType<typeof seeded>): Part[] {
  const parts: Part[] = [];
  const mats: MaterialRef[] = ["ceramic", "ceramic-sand", "ceramic-black", "ceramic-green", "ceramic-terracotta"];
  let x = x0 + rnd.range(0.05, 0.2);
  while (x + 0.3 < x1) {
    const m = rnd.pick(mats);
    const k = rnd.next();
    if (k < 0.3) {
      // tallerkenstabel
      const n = 3 + Math.floor(rnd.next() * 5);
      parts.push(cyl(0.12, n * 0.012, m, { at: [x + 0.12, y, z], rTop: 0.13, seg: 28 }));
      x += 0.3;
    } else if (k < 0.55) {
      rep(2 + Math.floor(rnd.next() * 2), (i) => parts.push(cyl(0.04, 0.09, m, { at: [x + 0.05 + i * 0.1, y, z + 0.02], rTop: 0.045, seg: 18 })));
      x += 0.32;
    } else if (k < 0.8) {
      parts.push(cyl(0.06, 0.18, "glass", { at: [x + 0.06, y, z], seg: 20 }), cyl(0.062, 0.02, "oak", { at: [x + 0.06, y + 0.18, z], seg: 20 }));
      x += 0.18;
    } else {
      parts.push(
        lathe(
          [
            [0, 0],
            [0.05, 0],
            [0.1, 0.05],
            [0.12, 0.08],
            [0.115, 0.082],
            [0.09, 0.05],
            [0.04, 0.008],
            [0, 0.008],
          ],
          m,
          { at: [x + 0.12, y, z], seg: 28 },
        ),
      );
      x += 0.3;
    }
    x += rnd.range(0.04, 0.18);
  }
  return parts;
}

export const kitchenRun = defineProp({
  id: "kitchen-run",
  name: "Kjøkkenrekke",
  category: "kitchen",
  description:
    "Rett kjøkkenrekke: underskap med fronter, benkeplate, vask med kran, koketopp, valgfrie overskap eller åpne hyller, ventilator og høyskap (kjøleskap/ovn) i endene. Bakkant mot vegg (−z). Posisjoner måles i meter fra venstre ende (sett forfra).",
  params: {
    length: 3.6,
    depth: 0.62,
    counterHeight: 0.9,
    counterThickness: 0.03,
    countertop: "oak" as MaterialRef,
    frontMaterial: "white-matte" as MaterialRef,
    carcassMaterial: "" as MaterialRef,
    handle: "bar" as HandleStyle,
    handleMaterial: "steel" as MaterialRef,
    frontWidth: 0.6,
    baseLayout: "mixed" as BaseLayout,
    plinth: 0.1,
    sink: true,
    sinkAt: 1.2,
    sinkMaterial: "steel" as MaterialRef,
    faucetMaterial: "steel" as MaterialRef,
    cooktop: true,
    cooktopAt: 2.4,
    ovenBelow: false,
    uppers: "cabinets" as "cabinets" | "shelf" | "none",
    upperHeight: 0.7,
    upperBottom: 1.45,
    upperDepth: 0.35,
    upperLeftGap: 0,
    shelfCount: 2,
    shelfMaterial: "" as MaterialRef,
    shelfDecor: true,
    hood: "chimney" as "none" | "chimney" | "integrated",
    hoodMaterial: "" as MaterialRef,
    leftColumn: "none" as Column,
    rightColumn: "fridge" as Column,
    columnWidth: 0.6,
    columnHeight: 2.2,
    backsplash: "" as MaterialRef,
    seed: 1,
  },
  docs: {
    length: "Total lengde inkl. høyskap (m)",
    depth: "Benkedybde (m), standard 0.62",
    counterHeight: "Benkehøyde (m), standard 0.9",
    counterThickness: "Benkeplatetykkelse (m)",
    countertop: "Benkeplate (oak, marble-white, terrazzo, microcement, black-lacquer, …)",
    frontMaterial: "Fronter (white-matte, sage-lacquer, oak, navy-lacquer, …)",
    carcassMaterial: "Korpus/sokkel ('' = samme som fronter)",
    handle: "bar, knob, edge (profil-list), none, handleless (grepslist)",
    handleMaterial: "Håndtak",
    frontWidth: "Ønsket modulbredde for fronter (m)",
    baseLayout: "mixed (skuffer og dører om hverandre), drawers, doors",
    plinth: "Sokkelhøyde (m)",
    sink: "Vask med kran",
    sinkAt: "Vaskens senter, meter fra venstre ende",
    sinkMaterial: "Kum (steel, ceramic, black-matte)",
    faucetMaterial: "Kran (steel, brushed-brass, black-matte)",
    cooktop: "Koketopp",
    ovenBelow: "Integrert stekeovn under koketoppen",
    cooktopAt: "Koketoppens senter, meter fra venstre ende",
    uppers: "cabinets (overskap), shelf (åpne hyller), none",
    upperHeight: "Høyde på overskap (m)",
    upperBottom: "Underkant overskap/nederste hylle over gulv (m)",
    upperDepth: "Dybde overskap (m)",
    upperLeftGap: "Fri bredde til venstre for overskapene (m)",
    shelfCount: "Antall åpne hyller",
    shelfMaterial: "Hyllemateriale ('' = benkeplate)",
    shelfDecor: "Kopper/tallerkener/krukker på hyllene",
    hood: "none, chimney (frittstående vifte med pipe – lager åpning i overskapene), integrated (slank vifte under overskap)",
    hoodMaterial: "Vifte ('' = satinert stål)",
    leftColumn: "Høyskap i venstre ende: none, fridge (integrert kjøl/frys), oven (ovn + mikro), pantry",
    rightColumn: "Høyskap i høyre ende",
    columnWidth: "Bredde på høyskap (m)",
    columnHeight: "Høyde på høyskap (m)",
    backsplash: "Materiale på vegg over benk ('' = ingen), f.eks. tiles-white-zellige",
    seed: "Variasjon i hyllepynt",
  },
  build: (p) => {
    const parts: Part[] = [];
    const L = p.length;
    const d = p.depth;
    const cm = or(p.carcassMaterial, p.frontMaterial);
    const zBack = -d / 2;
    const zFront = d / 2 - COUNTER_NOSE - FRONT_T;
    const cw = p.columnWidth;
    const xL = -L / 2 + (p.leftColumn !== "none" ? cw : 0);
    const xR = L / 2 - (p.rightColumn !== "none" ? cw : 0);
    const toX = (m: number) => -L / 2 + m;
    const cookX = p.cooktop ? clamp(toX(p.cooktopAt), xL + 0.4, xR - 0.4) : null;
    const style = { frontMaterial: p.frontMaterial, carcassMaterial: cm, handle: p.handle, handleMaterial: p.handleMaterial };

    parts.push(
      ...baseRun({
        x0: xL,
        x1: xR,
        zBack,
        zFront,
        counterX0: xL,
        counterX1: xR,
        counterZ0: zBack,
        counterZ1: d / 2,
        counterHeight: p.counterHeight,
        counterThickness: p.counterThickness,
        plinth: p.plinth,
        ...style,
        countertop: p.countertop,
        frontWidth: p.frontWidth,
        layout: p.baseLayout,
        sinkX: p.sink ? toX(p.sinkAt) : null,
        cookX,
        ovenBelow: p.ovenBelow,
        sinkMaterial: p.sinkMaterial,
        faucetMaterial: p.faucetMaterial,
      }),
    );
    if (p.leftColumn !== "none") parts.push(...tallColumn(p.leftColumn, -L / 2 + cw / 2, cw, zBack, zFront, p.columnHeight, p.plinth, "left", style));
    if (p.rightColumn !== "none") parts.push(...tallColumn(p.rightColumn, L / 2 - cw / 2, cw, zBack, zFront, p.columnHeight, p.plinth, "right", style));

    // Overskap / hyller, med åpning for frittstående vifte
    const hoodMat = or(p.hoodMaterial, SATIN_STEEL);
    const hoodW = 0.8;
    const chimney = p.hood === "chimney" && cookX !== null;
    const segs: [number, number][] = [];
    if (chimney && cookX !== null) {
      segs.push([xL, Math.max(xL, cookX - hoodW / 2 - 0.02)], [Math.min(xR, cookX + hoodW / 2 + 0.02), xR]);
    } else segs.push([xL, xR]);
    const upTop = p.upperBottom + p.upperHeight;
    if (p.uppers === "cabinets") {
      const ud = p.upperDepth;
      for (const [start, b] of segs) {
        const a = Math.max(start, xL + p.upperLeftGap);
        const sw = b - a;
        if (sw < 0.15) continue;
        parts.push(box([sw, p.upperHeight, ud - FRONT_T], cm, { at: [(a + b) / 2, p.upperBottom, zBack + (ud - FRONT_T) / 2] }));
        const n = Math.max(1, Math.round(sw / p.frontWidth));
        const list: Front[] = rep(n, (i) => ({ x: a + (sw / n) * (i + 0.5), y: p.upperBottom, w: sw / n, h: p.upperHeight, kind: "door", hinge: i % 2 === 0 ? "left" : "right" }));
        const uh: HandleStyle = p.handle === "handleless" ? "none" : p.handle;
        parts.push(...fronts(list, zBack + ud - FRONT_T, { material: p.frontMaterial, handle: uh, handleMaterial: p.handleMaterial }));
      }
      if (p.hood === "integrated" && cookX !== null) parts.push(...hoodParts("slim", 0.6, ud - 0.02, 0, hoodMat).map((x) => group([x], { at: [cookX, p.upperBottom - 0.05, zBack] })));
    } else if (p.uppers === "shelf") {
      const sm = or(p.shelfMaterial, p.countertop);
      const rnd = seeded(`kitchen-${p.seed}`);
      const n = Math.max(1, Math.round(p.shelfCount));
      for (let i = 0; i < n; i++) {
        const y = p.upperBottom + i * 0.38;
        for (const [a, b] of segs) {
          if (b - a < 0.2) continue;
          parts.push(box([b - a, 0.035, 0.26], sm, { at: [(a + b) / 2, y, zBack + 0.13], r: 0.003 }));
          if (p.shelfDecor) parts.push(...shelfDecor(a, b, y + 0.035, zBack + 0.13, rnd));
        }
      }
    }
    if (chimney && cookX !== null) {
      const hb = p.counterHeight + 0.65;
      const top = p.uppers === "cabinets" ? upTop : Math.max(upTop, Math.min(hb + 1.0, 2.4));
      parts.push(group(hoodParts("chimney", hoodW, 0.5, Math.max(0, top - hb - 0.38), hoodMat), { at: [cookX, hb, zBack] }));
    }
    if (p.backsplash !== "") {
      const top = p.uppers === "cabinets" ? p.upperBottom : p.counterHeight + 0.6;
      parts.push(box([xR - xL, top - p.counterHeight, 0.01], p.backsplash, { at: [(xL + xR) / 2, p.counterHeight, zBack + 0.005] }));
    }
    return parts;
  },
});

// ─── Kjøkkenøy ────────────────────────────────────────────────────────────────

export const kitchenIsland = defineProp({
  id: "kitchen-island",
  name: "Kjøkkenøy",
  category: "kitchen",
  description:
    "Frittstående kjøkkenøy: skuffer/dører mot arbeidssiden (+z), benkeplate med overheng for sitteplasser på baksiden (−z), valgfri vask/koketopp og 'waterfall'-ender.",
  params: {
    length: 2.4,
    depth: 1.0,
    counterHeight: 0.9,
    counterThickness: 0.03,
    support: "cabinets" as "cabinets" | "end-leg",
    legMaterial: "black-matte" as MaterialRef,
    overhang: 0.3,
    waterfall: false,
    countertop: "marble-white" as MaterialRef,
    frontMaterial: "oak" as MaterialRef,
    carcassMaterial: "" as MaterialRef,
    handle: "handleless" as HandleStyle,
    handleMaterial: "steel" as MaterialRef,
    frontWidth: 0.6,
    baseLayout: "drawers" as BaseLayout,
    plinth: 0.1,
    /** Meter fra venstre ende, -1 = ingen. */
    sinkAt: -1,
    cooktopAt: -1,
    sinkMaterial: "steel" as MaterialRef,
    faucetMaterial: "steel" as MaterialRef,
  },
  docs: {
    length: "Lengde (m)",
    depth: "Total dybde inkl. overheng (m)",
    counterHeight: "Benkehøyde (m)",
    counterThickness: "Platetykkelse (m)",
    support: "cabinets (underskap) eller end-leg (åpen halvøy med ett ben ved +x, festet til benk ved −x)",
    legMaterial: "Materiale på støttebenet for åpen halvøy",
    overhang: "Overheng for knær/sitteplasser på baksiden (m)",
    waterfall: "Benkeplaten fortsetter ned til gulvet i begge ender",
    countertop: "Benkeplate",
    frontMaterial: "Fronter",
    carcassMaterial: "Korpus ('' = samme som fronter)",
    handle: "bar, knob, edge, none, handleless",
    handleMaterial: "Håndtak",
    frontWidth: "Ønsket modulbredde (m)",
    baseLayout: "drawers, doors eller mixed",
    plinth: "Sokkelhøyde (m)",
    sinkAt: "Vask: senter i meter fra venstre ende (-1 = ingen)",
    cooktopAt: "Koketopp: senter i meter fra venstre ende (-1 = ingen)",
    sinkMaterial: "Kum",
    faucetMaterial: "Kran",
  },
  build: (p) => {
    const parts: Part[] = [];
    const L = p.length;
    const d = p.depth;
    const t = p.counterThickness;
    const cm = or(p.carcassMaterial, p.frontMaterial);
    if (p.support === "end-leg") {
      const h = p.counterHeight - t;
      const x = L / 2 - 0.08;
      return [
        box([L, t, d], p.countertop, { at: [0, h, 0] }),
        cyl(0.022, h, p.legMaterial, { at: [x, 0, 0], seg: 24 }),
        cyl(0.055, 0.008, p.legMaterial, { at: [x, h - 0.008, 0], seg: 24 }),
      ];
    }
    const wf = p.waterfall ? t : 0;
    const x0 = -L / 2 + wf + (p.waterfall ? 0.005 : 0.02);
    const x1 = L / 2 - wf - (p.waterfall ? 0.005 : 0.02);
    const zBack = -d / 2 + p.overhang;
    const zFront = d / 2 - COUNTER_NOSE - FRONT_T;
    parts.push(
      ...baseRun({
        x0,
        x1,
        zBack,
        zFront,
        counterX0: -L / 2,
        counterX1: L / 2,
        counterZ0: -d / 2,
        counterZ1: d / 2,
        counterHeight: p.counterHeight,
        counterThickness: t,
        plinth: p.plinth,
        frontMaterial: p.frontMaterial,
        carcassMaterial: cm,
        countertop: p.countertop,
        handle: p.handle,
        handleMaterial: p.handleMaterial,
        frontWidth: p.frontWidth,
        layout: p.baseLayout,
        sinkX: p.sinkAt >= 0 ? -L / 2 + p.sinkAt : null,
        cookX: p.cooktopAt >= 0 ? -L / 2 + p.cooktopAt : null,
        sinkMaterial: p.sinkMaterial,
        faucetMaterial: p.faucetMaterial,
      }),
    );
    // Bakpanel på sittesiden
    parts.push(box([x1 - x0, p.counterHeight - t - p.plinth, FRONT_T], p.frontMaterial, { at: [(x0 + x1) / 2, p.plinth, zBack - FRONT_T / 2] }));
    if (p.waterfall) for (const s of [-1, 1]) parts.push(box([t, p.counterHeight - t, d], p.countertop, { at: [s * (L / 2 - t / 2), 0, 0] }));
    return parts;
  },
});

// ─── Kjøkkenhylle ─────────────────────────────────────────────────────────────

export const kitchenShelf = defineProp({
  id: "kitchen-shelf",
  name: "Kjøkkenhylle",
  category: "kitchen",
  description:
    "Veggmontert – bruk item.mount. Åpen kjøkkenhylle med konsoller, valgfri stang med kroker og pynt (kopper, tallerkener, krukker). Origo = underkant nederste hylle, bakkant i z = 0.",
  params: {
    width: 1.2,
    depth: 0.25,
    shelves: 1,
    spacing: 0.35,
    material: "oak" as MaterialRef,
    bracketMaterial: "brushed-brass" as MaterialRef,
    rail: true,
    decor: true,
    seed: 1,
  },
  docs: {
    width: "Bredde (m)",
    depth: "Dybde (m)",
    shelves: "Antall hylleplater",
    spacing: "Avstand mellom hyllene (m)",
    material: "Hyllemateriale",
    bracketMaterial: "Konsoller og stang",
    rail: "Stang med S-kroker og hengende kopper under nederste hylle",
    decor: "Pynt på hyllene",
    seed: "Variasjon i pynt",
  },
  build: (p) => {
    const parts: Part[] = [];
    const rnd = seeded(`kitchen-shelf-${p.seed}`);
    const n = Math.max(1, Math.round(p.shelves));
    const t = 0.03;
    for (let i = 0; i < n; i++) {
      const y = i * p.spacing;
      parts.push(box([p.width, t, p.depth], p.material, { at: [0, y, p.depth / 2], r: 0.003 }));
      for (const s of [-1, 1]) {
        const x = s * (p.width / 2 - 0.12);
        parts.push(box([0.012, 0.14, 0.006], p.bracketMaterial, { at: [x, y - 0.14, 0.003] }));
        parts.push(rod([x, y - 0.13, 0.006], [x, y - 0.005, p.depth * 0.8], 0.005, p.bracketMaterial, { seg: 8 }));
      }
      if (p.decor) parts.push(...shelfDecor(-p.width / 2, p.width / 2, y + t, p.depth / 2, rnd));
    }
    if (p.rail) {
      const ry = -0.08;
      const rz = p.depth * 0.55;
      for (const s of [-1, 1]) parts.push(rod([s * (p.width / 2 - 0.05), 0, rz], [s * (p.width / 2 - 0.05), ry, rz], 0.004, p.bracketMaterial, { seg: 8 }));
      parts.push(rod([-p.width / 2 + 0.05, ry, rz], [p.width / 2 - 0.05, ry, rz], 0.007, p.bracketMaterial));
      const hooks = Math.max(2, Math.floor((p.width - 0.2) / 0.14));
      rep(hooks, (i) => {
        const x = -p.width / 2 + 0.12 + i * ((p.width - 0.24) / Math.max(1, hooks - 1));
        parts.push(rod([x, ry, rz], [x, ry - 0.05, rz], 0.0025, p.bracketMaterial, { seg: 6 }));
        if (rnd.next() < 0.7) {
          const m = rnd.pick(["ceramic", "ceramic-sand", "ceramic-black", "ceramic-green"] as MaterialRef[]);
          parts.push(cyl(0.04, 0.085, m, { at: [x, ry - 0.14, rz], rTop: 0.045, seg: 16 }), sphere(0.006, p.bracketMaterial, { at: [x, ry - 0.05, rz], seg: 6 }));
        }
      });
    }
    return parts;
  },
});

export default [kitchenRun, kitchenIsland, rangeHood, kitchenShelf];
