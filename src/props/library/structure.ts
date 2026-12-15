/**
 * Bygningsdeler som props: trapper, søyler, peis/ovn, radiatorer, bjelker, skillevegger, trinn og badstubenker.
 */
import { box, cyl, defineProp, extrude, group, leaf, light, rep, sphere, tube, type Part } from "../engine";
import type { MaterialRef, Vec2, Vec3 } from "../../model/types";
import { rod } from "./plants";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const DEG = 180 / Math.PI;

/** Flat form i ZY-planet (sideprofil) ekstrudert langs x. Punkter som [z, y]. */
function sideProfile(points: Vec2[], thickness: number, material: MaterialRef, x: number): Part {
  return extrude(
    points.map(([z, y]) => [-z, y] as Vec2),
    thickness,
    material,
    { at: [x, 0, 0], rot: [0, 90, 0] },
  );
}

/** Skrå planke mellom to punkter i ZY-planet (vange, håndlist-plate). */
function slopedBeam(x: number, z0: number, y0: number, z1: number, y1: number, width: number, height: number, material: MaterialRef, yOffset = 0): Part {
  const len = Math.hypot(z1 - z0, y1 - y0);
  const ang = Math.atan2(y1 - y0, z0 - z1) * DEG;
  return group([box([width, height, len], material, { at: [0, -height + yOffset, 0] })], { at: [x, (y0 + y1) / 2, (z0 + z1) / 2], rot: [ang, 0, 0] });
}

type Railing = "left" | "right" | "both" | "none";
type RailStyle = "bars" | "glass" | "rope";
type StringerStyle = "side" | "mono" | "closed";

interface FlightOpts {
  /** Antall inntrinn (treads) i løpet. */
  treads: number;
  rise: number;
  going: number;
  width: number;
  y0: number;
  openRisers: boolean;
  stringer: StringerStyle;
  rails: { left: boolean; right: boolean };
  railStyle: RailStyle;
  tread: MaterialRef;
  stringerMat: MaterialRef;
  railMat: MaterialRef;
}

/**
 * Ett rett trappeløp i lokalt rom: første opptrinn i z = 0, løpet går mot -z.
 * Inntrinn k (1..n) har overkant y0 + k·rise. Løpet slutter i z = -n·going (neste nivå/repos har overkant y0 + (n+1)·rise).
 */
function flight(o: FlightOpts): Part[] {
  const parts: Part[] = [];
  const { treads: n, rise: h, going: g, width: W, y0 } = o;
  const T = 0.04;
  const nosing = 0.02;
  for (let k = 1; k <= n; k++) {
    parts.push(box([W, T, g + nosing], o.tread, { at: [0, y0 + k * h - T, -(k - 0.5) * g + nosing / 2], r: 0.004 }));
    if (!o.openRisers) parts.push(box([W - 0.004, h - T, 0.018], o.stringer === "closed" ? o.stringerMat : o.tread, { at: [0, y0 + (k - 1) * h, -(k - 1) * g - 0.009] }));
  }
  if (!o.openRisers) parts.push(box([W - 0.004, h - T, 0.018], o.stringer === "closed" ? o.stringerMat : o.tread, { at: [0, y0 + n * h, -n * g - 0.009] }));
  const zEnd = -n * g;
  const yEnd = y0 + (n + 1) * h;
  if (o.stringer === "closed") {
    // Lukket trapp: tette sider ned til gulvet
    for (const s of [-1, 1]) {
      const pts: Vec2[] = [[0, 0]];
      for (let k = 0; k <= n; k++) {
        pts.push([-k * g, y0 + (k + 1) * h + 0.03]);
        pts.push([-(k + 1) * g, y0 + (k + 1) * h + 0.03]);
      }
      pts[pts.length - 1] = [zEnd, yEnd + 0.03];
      pts.push([zEnd, 0]);
      parts.push(sideProfile(pts, 0.03, o.stringerMat, s * (W / 2 + 0.015)));
    }
    if (y0 > 0) parts.push(box([W, y0, 0.02], o.stringerMat, { at: [0, 0, 0.01] }));
  } else if (o.stringer === "mono") {
    parts.push(slopedBeam(0, -g * 0.9, y0 + h * 0.9 + 0.06, zEnd, yEnd - h, 0.12, 0.22, o.stringerMat, -T));
  } else {
    for (const s of [-1, 1]) parts.push(slopedBeam(s * (W / 2 + 0.025), 0, y0 + 0.18, zEnd - g * 0.2, yEnd, 0.05, 0.28, o.stringerMat, 0.06));
  }
  // Rekkverk
  const railH = 0.9;
  const yAt = (z: number) => y0 + h + (-z / g) * h;
  for (const [on, s] of [
    [o.rails.left, -1],
    [o.rails.right, 1],
  ] as [boolean, number][]) {
    if (!on) continue;
    const x = s * (W / 2 - 0.03);
    const za = -g * 0.4;
    const zb = zEnd + g * 0.4;
    if (o.railStyle === "glass") {
      const pts: Vec2[] = [
        [za, yAt(za) - 0.05],
        [zb, yAt(zb) - 0.05],
        [zb, yAt(zb) + railH - 0.05],
        [za, yAt(za) + railH - 0.05],
      ];
      parts.push(sideProfile(pts, 0.012, "glass", s * (W / 2 + 0.06)));
      parts.push(tube([[s * (W / 2 + 0.06), yAt(za) + railH, za], [s * (W / 2 + 0.06), yAt(zb) + railH, zb]], 0.02, o.railMat, { radial: 10 }));
    } else if (o.railStyle === "rope") {
      for (const z of [za, zb]) parts.push(cyl(0.025, railH, o.railMat, { at: [x, yAt(z), z], seg: 12 }));
      parts.push(tube([[x, yAt(za) + railH - 0.05, za], [x, (yAt(za) + yAt(zb)) / 2 + railH - 0.12, (za + zb) / 2], [x, yAt(zb) + railH - 0.05, zb]], 0.015, { base: "linen-beige", color: "#c9b48c" }, { radial: 8, seg: 24 }));
    } else {
      for (let k = 1; k <= n; k++) {
        for (const f of [0.25, 0.75]) {
          const z = -(k - 1) * g - f * g;
          parts.push(cyl(0.009, railH, o.railMat, { at: [x, y0 + k * h, z], seg: 8 }));
        }
      }
      parts.push(tube([[x, yAt(za) + railH, za], [x, yAt(zb) + railH, zb]], 0.02, o.railMat, { radial: 10 }));
    }
  }
  return parts;
}

type StairType = "straight" | "l-shaped" | "spiral";

export const stairs = defineProp({
  id: "stairs",
  name: "Trapp",
  category: "structure",
  description:
    "Trapp mellom etasjer. Rett og L-trapp: man går opp fra fronten (+z) mot baksiden (-z); origo = midt på fotavtrykket. Spiraltrapp: inngang foran (+z). Lag et hull i dekket over (`voids`) der trappen kommer opp. Antall trinn beregnes automatisk ut fra total høyde (ca. 18 cm opptrinn).",
  params: {
    type: "straight" as StairType,
    width: 0.9,
    /** Total høyde gulv til gulv (m). */
    rise: 2.9,
    /** Antall opptrinn. 0 = auto. */
    steps: 0,
    /** Inntrinnsdybde (m). */
    going: 0.25,
    openRisers: true,
    stringer: "side" as StringerStyle,
    railing: "right" as Railing,
    railStyle: "bars" as RailStyle,
    /** L-trapp: hvilken vei andre løp svinger. */
    turn: "right" as "left" | "right",
    /** Spiral: diameter (m). */
    diameter: 1.6,
    /** Spiral: rotasjonsretning. */
    direction: "ccw" as "cw" | "ccw",
    treadMaterial: "oak" as MaterialRef,
    stringerMaterial: "white-matte" as MaterialRef,
    railMaterial: "black-metal" as MaterialRef,
  },
  docs: {
    type: "straight (rett) | l-shaped (to løp med repos) | spiral (spiraltrapp)",
    width: "Trappebredde (m), typisk 0.8–1.0",
    rise: "Total høyde fra gulv til neste gulv (m), f.eks. etasjehøyde + dekketykkelse",
    steps: "Antall opptrinn. 0 = auto (rise / 0.18)",
    going: "Inntrinnsdybde (m), typisk 0.22–0.28",
    openRisers: "Åpne opptrinn (luftig) eller tette",
    stringer: "side (vanger på begge sider) | mono (midtvange) | closed (lukket under, f.eks. bod)",
    railing: "Rekkverk: left | right | both | none (sett fra bunnen og opp)",
    railStyle: "bars (spiler) | glass | rope (tau mellom stolper)",
    turn: "L-trapp: andre løp svinger til left/right",
    diameter: "Spiraltrapp: ytre diameter (m)",
    direction: "Spiraltrapp: ccw (mot klokka) eller cw sett ovenfra",
  },
  build: (p) => {
    const n = p.steps > 0 ? Math.round(p.steps) : Math.max(2, Math.round(p.rise / 0.18));
    const h = p.rise / n;
    const g = p.going;
    const W = p.width;
    const rails = { left: p.railing === "left" || p.railing === "both", right: p.railing === "right" || p.railing === "both" };
    const base = { rise: h, going: g, width: W, openRisers: p.openRisers, stringer: p.stringer, railStyle: p.railStyle, tread: p.treadMaterial, stringerMat: p.stringerMaterial, railMat: p.railMaterial };

    if (p.type === "spiral") {
      const R = p.diameter / 2;
      const step = 26;
      const dir = p.direction === "cw" ? -1 : 1;
      const parts: Part[] = [cyl(0.06, p.rise + 0.9, p.railMaterial, { seg: 16 })];
      const wedge: Vec2[] = [];
      const hs = (step * 0.6) / DEG;
      rep(9, (i) => {
        const t = -hs + (2 * hs * i) / 8;
        wedge.push([Math.cos(t) * R, Math.sin(t) * R]);
      });
      wedge.push([0.05, Math.sin(hs) * 0.12], [0.05, -Math.sin(hs) * 0.12]);
      const rail: Vec3[] = [];
      for (let k = 1; k < n; k++) {
        const a = -90 + dir * (k - 1) * step;
        const y = k * h;
        parts.push(group([extrude(wedge, 0.04, p.treadMaterial, { at: [0, -0.02, 0], rot: [-90, 0, 0] })], { at: [0, y, 0], rot: [0, a, 0] }));
        const ar = a / DEG;
        const bx = Math.cos(ar) * (R - 0.04);
        const bz = -Math.sin(ar) * (R - 0.04);
        if (p.railing !== "none") parts.push(cyl(0.009, 0.9, p.railMaterial, { at: [bx, y, bz], seg: 6 }));
        rail.push([bx, y + 0.9, bz]);
      }
      if (p.railing !== "none" && rail.length > 1) parts.push(tube(rail, 0.02, p.railMaterial, { radial: 8, seg: rail.length * 6 }));
      return parts;
    }

    if (p.type === "l-shaped") {
      const n1 = Math.max(1, Math.floor(n / 2) - 1);
      const n2 = Math.max(1, n - n1 - 2);
      const s = p.turn === "right" ? 1 : -1;
      const L1 = n1 * g;
      const L2 = n2 * g;
      const yLanding = (n1 + 1) * h;
      const parts: Part[] = [];
      // Løp 1 (z: 0 → -L1)
      parts.push(...flight({ ...base, treads: n1, y0: 0, rails: { left: s > 0 ? rails.left || rails.right : false, right: s < 0 ? rails.left || rails.right : false } }));
      // Repos
      const lz = -L1 - W / 2;
      parts.push(box([W, 0.06, W], p.treadMaterial, { at: [0, yLanding - 0.06, lz], r: 0.004 }));
      if (p.stringer === "closed") parts.push(box([W, yLanding - 0.06, W], p.stringerMaterial, { at: [0, 0, lz] }));
      else parts.push(cyl(0.05, yLanding - 0.06, p.stringerMaterial, { at: [-s * (W / 2 - 0.08), 0, lz - W / 2 + 0.08], seg: 12 }));
      if (rails.left || rails.right) {
        const xo = -s * (W / 2 - 0.03);
        const zb = lz - W / 2 + 0.03;
        parts.push(tube([[xo, yLanding + 0.9, -L1], [xo, yLanding + 0.9, zb], [s * (W / 2), yLanding + 0.9, zb]], 0.02, p.railMaterial, { radial: 10 }));
        for (const [x, z] of [[xo, -L1 - 0.05], [xo, zb], [0, zb]] as [number, number][]) parts.push(cyl(0.012, 0.9, p.railMaterial, { at: [x, yLanding, z], seg: 8 }));
      }
      // Løp 2: starter ved reposets side og går i s·x-retning
      parts.push(group(flight({ ...base, treads: n2, y0: yLanding - h, rails: { left: s > 0 ? rails.left || rails.right : false, right: s < 0 ? rails.left || rails.right : false } }), { at: [s * (W / 2), 0, lz], rot: [0, s * 90, 0] }));
      // Sentrer fotavtrykket
      const x0 = Math.min(-W / 2, s * (W / 2 + L2));
      const x1 = Math.max(W / 2, s * (W / 2 + L2));
      const z0 = -L1 - W;
      return [group(parts, { at: [-(x0 + x1) / 2, 0, -z0 / 2] })];
    }

    const nt = n - 1;
    const L = nt * g;
    return [group(flight({ ...base, treads: nt, y0: 0, rails }), { at: [0, 0, L / 2] })];
  },
});

export const column = defineProp({
  id: "column",
  name: "Søyle",
  category: "structure",
  description: "Bærende/dekorativ søyle fra gulv til tak.",
  params: { shape: "round" as "round" | "square", diameter: 0.3, height: 2.6, material: "concrete" as MaterialRef, plinth: false },
  docs: { shape: "round | square", diameter: "Diameter/bredde (m)", height: "Høyde (m), typisk takhøyden", material: "concrete, white-matte, oak, black-metal, marble-white …", plinth: "Sokkel og kapitél (klassisk)" },
  build: (p) => {
    const r = p.diameter / 2;
    const parts: Part[] = [];
    const ph = p.plinth ? 0.08 : 0;
    if (p.shape === "square") parts.push(box([p.diameter, p.height - 2 * ph, p.diameter], p.material, { at: [0, ph, 0], r: 0.006 }));
    else parts.push(cyl(r, p.height - 2 * ph, p.material, { at: [0, ph, 0], seg: 32 }));
    if (p.plinth) {
      parts.push(box([p.diameter * 1.35, ph, p.diameter * 1.35], p.material, { r: 0.008 }));
      parts.push(box([p.diameter * 1.35, ph, p.diameter * 1.35], p.material, { at: [0, p.height - ph, 0], r: 0.008 }));
    }
    return parts;
  },
});

/** Ved og flammer. Origo = midt på bunnen av brennkammeret. */
export function fire(w: number, lit: boolean, intensity: number): Part[] {
  const parts: Part[] = [];
  const logR = 0.04;
  const wood: MaterialRef = { base: "bark", color: "#4a3626" };
  parts.push(rod([-w * 0.35, logR, 0.04], [w * 0.35, logR, -0.02], logR, logR, wood, 10));
  parts.push(rod([-w * 0.3, logR, -0.06], [w * 0.32, logR, 0.05], logR * 0.9, logR * 0.9, wood, 10));
  parts.push(rod([-w * 0.15, logR * 2.6, 0], [w * 0.2, logR * 2.2, -0.01], logR * 0.85, logR * 0.85, wood, 10));
  if (!lit) return parts;
  const ember: MaterialRef = { color: "#ff7a2a", emissive: "#ff5a10", emissiveIntensity: 1.8 };
  const flame: MaterialRef = { color: "#ffb347", emissive: "#ff8a1f", emissiveIntensity: 2.6, doubleSided: true };
  parts.push(box([w * 0.7, 0.01, 0.16], ember, { at: [0, 0, 0], noShadow: true }));
  const n = 7;
  for (let i = 0; i < n; i++) {
    const x = -w * 0.3 + (w * 0.6 * i) / (n - 1);
    const hh = 0.14 + 0.1 * Math.sin(i * 2.1 + 1) ** 2;
    for (const rot of [0, 90]) parts.push(leaf(hh, 0.07, flame, { shape: "lance", bend: 0.1, at: [x, logR * 1.5, 0], rot: [0, rot + i * 20, (i - 3) * 4], noShadow: true }));
  }
  parts.push(light({ at: [0, 0.25, 0.25], color: "#ff9a4a", intensity, distance: 6 }));
  return parts;
}

export const fireplace = defineProp({
  id: "fireplace",
  name: "Peis / vedovn",
  category: "structure",
  description:
    "Peis eller vedovn med levende flammer (lyser i mørket). built-in = moderne innebygd peis med benk (baksiden mot vegg i z = -depth/2). stove/round-stove = frittstående vedovn med røykrør opp til `flueHeight` (sett til takhøyden).",
  params: {
    style: "built-in" as "built-in" | "stove" | "round-stove",
    width: 1.6,
    height: 1.2,
    depth: 0.5,
    material: "microcement" as MaterialRef,
    /** Innebygd: lengde på sittebenk/hylle ved siden av (m), 0 = ingen. */
    bench: 1.2,
    benchMaterial: "oak" as MaterialRef,
    stoveMaterial: "black-matte" as MaterialRef,
    flueHeight: 2.5,
    lit: true,
    intensity: 1.6,
  },
  docs: {
    style: "built-in (innebygd, mur/puss) | stove (rektangulær vedovn) | round-stove (rund vedovn)",
    width: "Bredde på peismuren (built-in)",
    height: "Høyde på peismuren (built-in). Sett til takhøyden for en peis som går helt opp",
    depth: "Dybde (m)",
    material: "Mur/puss: microcement, concrete, white-brick, render-white, marble-white …",
    bench: "Built-in: lengde på lav benk som stikker ut til høyre (m), 0 = ingen",
    benchMaterial: "Materiale på benk/hylle",
    stoveMaterial: "Ovnens materiale",
    flueHeight: "Ovn: høyde til der røykrøret går inn i tak/vegg (m)",
    lit: "Fyr i peisen",
    intensity: "Lysstyrke fra flammene",
  },
  build: (p) => {
    const parts: Part[] = [];
    const dark: MaterialRef = { color: "#1c1a19", roughness: 0.9 };
    if (p.style === "built-in") {
      const W = p.width;
      const H = p.height;
      const D = p.depth;
      const ow = Math.min(W - 0.3, 0.85);
      const oh = Math.min(H - 0.45, 0.5);
      const oy = 0.35;
      const zb = -D / 2;
      parts.push(box([(W - ow) / 2, H, D], p.material, { at: [-(W + ow) / 4, 0, 0], r: 0.006 }));
      parts.push(box([(W - ow) / 2, H, D], p.material, { at: [(W + ow) / 4, 0, 0], r: 0.006 }));
      parts.push(box([ow, oy, D], p.material, { at: [0, 0, 0] }));
      parts.push(box([ow, H - oy - oh, D], p.material, { at: [0, oy + oh, 0] }));
      parts.push(box([ow, oh, 0.04], dark, { at: [0, oy, zb + 0.02] }));
      for (const s of [-1, 1]) parts.push(box([0.02, oh, D - 0.1], dark, { at: [s * (ow / 2 - 0.01), oy, 0.0 - 0.05] }));
      parts.push(box([ow, 0.02, D - 0.1], dark, { at: [0, oy + oh - 0.02, -0.05] }));
      parts.push(box([ow, 0.005, D - 0.08], dark, { at: [0, oy, -0.04] }));
      parts.push(group(fire(ow, p.lit, p.intensity), { at: [0, oy + 0.005, -0.02] }));
      parts.push(box([ow - 0.02, oh - 0.02, 0.008], "glass-smoked", { at: [0, oy + 0.01, D / 2 - 0.02], noShadow: true }));
      parts.push(box([W + 0.1, 0.05, 0.2], p.material, { at: [0, oy - 0.05, D / 2 + 0.1], r: 0.008 }));
      if (p.bench > 0) parts.push(box([p.bench, 0.42, D], p.benchMaterial, { at: [W / 2 + p.bench / 2, 0, 0], r: 0.01 }));
      return parts;
    }
    const sm = p.stoveMaterial;
    const fireH = 0.32;
    let topY: number;
    if (p.style === "round-stove") {
      const R = 0.24;
      const H = 1.05;
      parts.push(cyl(R * 0.75, 0.08, sm, { seg: 24 }));
      parts.push(cyl(R, H - 0.08, sm, { at: [0, 0.08, 0], seg: 36 }));
      parts.push(cyl(R + 0.01, 0.02, sm, { at: [0, H, 0], seg: 36 }));
      parts.push(box([0.3, fireH, 0.02], "glass-smoked", { at: [0, 0.32, R - 0.005], noShadow: true }));
      parts.push(group(fire(0.28, p.lit, p.intensity), { at: [0, 0.33, 0.08] }));
      parts.push(box([0.025, 0.12, 0.03], "steel", { at: [0.18, 0.45, R + 0.02] }));
      topY = H + 0.02;
    } else {
      const W = 0.5;
      const D = 0.42;
      const H = 0.95;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([0.04, 0.16, 0.04], sm, { at: [sx * (W / 2 - 0.04), 0, sz * (D / 2 - 0.04)] }));
      parts.push(box([W, H - 0.16, D], sm, { at: [0, 0.16, 0], r: 0.012 }));
      parts.push(box([W + 0.02, 0.025, D + 0.02], sm, { at: [0, H, 0], r: 0.006 }));
      parts.push(box([W - 0.1, 0.42, 0.012], { base: "black-matte", roughness: 0.6 }, { at: [0, 0.3, D / 2], r: 0.004 }));
      parts.push(box([W - 0.16, fireH, 0.01], "glass-smoked", { at: [0, 0.34, D / 2 + 0.004], noShadow: true }));
      parts.push(group(fire(W - 0.15, p.lit, p.intensity), { at: [0, 0.35, 0.02] }));
      parts.push(box([0.02, 0.12, 0.03], "steel", { at: [W / 2 - 0.08, 0.45, D / 2 + 0.02] }));
      topY = H + 0.025;
    }
    if (p.flueHeight > topY) parts.push(cyl(0.075, p.flueHeight - topY, sm, { at: [0, topY, -0.04], seg: 20 }));
    parts.push(box([1.0, 0.01, 0.8], "stone-grey", { at: [0, 0, 0.15], noShadow: true }));
    return parts;
  },
});

export const radiator = defineProp({
  id: "radiator",
  name: "Radiator",
  category: "structure",
  description: "Radiator eller håndklevarmer. Veggmontert – bruk item.mount (origo nederst midt, bakside i z=0). Under vindu: mount.height ≈ 0.12.",
  params: { style: "column" as "column" | "panel" | "towel", width: 0.8, height: 0.6, material: "white-matte" as MaterialRef },
  docs: { style: "column (klassisk søyleradiator) | panel (flat panelovn) | towel (håndklevarmer/stige til bad)", width: "Bredde (m)", height: "Høyde (m). Håndklevarmer typisk 1.2", material: "white-matte, black-matte, chrome, brass, anthracite-alu …" },
  build: (p) => {
    const W = p.width;
    const H = p.height;
    const m = p.material;
    const parts: Part[] = [];
    if (p.style === "towel") {
      for (const s of [-1, 1]) parts.push(cyl(0.015, H, m, { at: [s * (W / 2 - 0.015), 0, 0.06], seg: 12 }));
      const n = Math.max(3, Math.round(H / 0.09));
      rep(n, (i) => parts.push(cyl(0.01, W - 0.03, m, { at: [-W / 2 + 0.015, 0.05 + ((H - 0.1) * i) / (n - 1), 0.06], rot: [0, 0, -90], seg: 10 })));
      for (const s of [-1, 1]) parts.push(cyl(0.012, 0.05, m, { at: [s * (W / 2 - 0.015), H * 0.8, 0], rot: [90, 0, 0], seg: 8 }));
      return parts;
    }
    if (p.style === "panel") {
      parts.push(box([W, H, 0.03], m, { at: [0, 0, 0.065], r: 0.004 }));
      parts.push(box([W - 0.01, H - 0.04, 0.03], m, { at: [0, 0.02, 0.03] }));
      parts.push(box([W, 0.012, 0.08], m, { at: [0, H - 0.012, 0.04] }));
      rep(Math.round(W / 0.03), (i) => parts.push(box([0.008, H - 0.08, 0.004], m, { at: [-W / 2 + 0.015 + i * 0.03, 0.04, 0.081] })));
    } else {
      const n = Math.max(3, Math.round(W / 0.046));
      const cw = W / n;
      rep(n, (i) => parts.push(box([cw * 0.78, H, 0.075], m, { at: [-W / 2 + cw * (i + 0.5), 0, 0.075], r: 0.012 })));
      parts.push(box([W, 0.025, 0.04], m, { at: [0, 0.04, 0.075] }));
      parts.push(box([W, 0.025, 0.04], m, { at: [0, H - 0.065, 0.075] }));
    }
    parts.push(cyl(0.012, 0.06, "chrome", { at: [W / 2 + 0.02, 0.0, 0.075], seg: 10 }));
    parts.push(cyl(0.018, 0.04, "chrome", { at: [W / 2 + 0.02, 0.06, 0.075], seg: 12 }));
    return parts;
  },
});

export const beam = defineProp({
  id: "beam",
  name: "Bjelke",
  category: "structure",
  description: "Synlig takbjelke/limtre langs x. Origo = midt på undersiden – plasser med item.elevation = takhøyde − høyde.",
  params: { length: 4, width: 0.14, height: 0.3, material: "oak" as MaterialRef, chamfer: 0.008 },
  docs: { length: "Lengde (m), langs x", width: "Bredde (m)", height: "Høyde (m)", material: "oak, pine, black-wood, concrete, black-metal …", chamfer: "Avfasing på kantene (m)" },
  build: (p) => [box([p.length, p.height, p.width], p.material, { r: p.chamfer })],
});

export const partition = defineProp({
  id: "partition",
  name: "Spileskillevegg",
  category: "structure",
  description: "Luftig skillevegg av vertikale trespiler (romdeler), typisk fra gulv til tak. Spilene står langs x.",
  params: { width: 2.4, height: 2.6, slatWidth: 0.045, slatDepth: 0.07, gap: 0.045, material: "oak" as MaterialRef, rails: true },
  docs: { width: "Bredde (m)", height: "Høyde (m), typisk takhøyden", slatWidth: "Spilebredde (m)", slatDepth: "Spiledybde (m)", gap: "Åpning mellom spilene (m)", material: "Tre: oak, walnut, black-wood, pine …", rails: "Lister oppe og nede" },
  build: (p) => {
    const parts: Part[] = [];
    const pitch = p.slatWidth + p.gap;
    const n = Math.max(1, Math.floor((p.width + p.gap) / pitch));
    const used = n * pitch - p.gap;
    const rh = p.rails ? 0.04 : 0;
    for (let i = 0; i < n; i++) parts.push(box([p.slatWidth, p.height - 2 * rh, p.slatDepth], p.material, { at: [-used / 2 + p.slatWidth / 2 + i * pitch, rh, 0], r: 0.002 }));
    if (p.rails) {
      parts.push(box([p.width, rh, p.slatDepth], p.material, { r: 0.002 }));
      parts.push(box([p.width, rh, p.slatDepth], p.material, { at: [0, p.height - rh, 0], r: 0.002 }));
    }
    return parts;
  },
});

export const steps = defineProp({
  id: "steps",
  name: "Utetrapp (trinn)",
  category: "structure",
  description: "Massive utvendige trinn (betong/stein/tre), f.eks. fra hage til terrasse. Man går opp fra fronten (+z) mot baksiden (-z).",
  params: { width: 1.5, count: 3, stepHeight: 0.16, going: 0.35, material: "concrete" as MaterialRef, nosing: 0.02 },
  docs: { width: "Bredde (m)", count: "Antall trinn", stepHeight: "Opptrinnshøyde (m)", going: "Inntrinnsdybde (m)", material: "concrete, stone-tiles, travertine, decking …", nosing: "Utstikk på hvert trinn (m)" },
  build: (p) => {
    const n = Math.max(1, Math.round(p.count));
    const L = n * p.going;
    return rep(n, (i) => {
      const k = i + 1;
      return box([p.width, k * p.stepHeight, p.going + p.nosing], p.material, { at: [0, 0, L / 2 - (k - 0.5) * p.going + p.nosing / 2], r: 0.008 });
    });
  },
});

export const saunaBench = defineProp({
  id: "sauna-bench",
  name: "Badstubenk",
  category: "structure",
  description: "Badstubenker i to nivåer (lav foran, høy bak) med spiler, ovn i hjørnet valgfritt. Baksiden mot veggen (-z).",
  params: { width: 2, depth: 1.2, material: { base: "ash", color: "#e3cfa8" } as MaterialRef, heater: true },
  docs: { width: "Bredde (m)", depth: "Total dybde for begge nivåer (m)", material: "Tre (osp/abachi): ash, pine, { base: 'ash', color: '#e3cfa8' }", heater: "Badstuovn med stein (til venstre)" },
  build: (p) => {
    const parts: Part[] = [];
    const W = p.heater ? p.width - 0.55 : p.width;
    const x0 = p.heater ? 0.275 : 0;
    const tier = (y: number, z: number, d: number) => {
      const n = Math.max(3, Math.floor(d / 0.1));
      rep(n, (i) => parts.push(box([W, 0.028, 0.085], p.material, { at: [x0, y - 0.028, z - d / 2 + 0.05 + (i * (d - 0.1)) / (n - 1)], r: 0.006 })));
      for (const s of [-1, 1]) parts.push(box([0.05, y - 0.028, 0.05], p.material, { at: [x0 + s * (W / 2 - 0.08), 0, z + d / 2 - 0.06] }));
      parts.push(box([W, 0.1, 0.022], p.material, { at: [x0, y - 0.14, z + d / 2 - 0.02] }));
    };
    const d1 = p.depth * 0.45;
    const d2 = p.depth * 0.55;
    tier(0.45, p.depth / 2 - d1 / 2, d1);
    tier(0.9, -p.depth / 2 + d2 / 2, d2);
    if (p.heater) {
      const hx = -p.width / 2 + 0.25;
      parts.push(box([0.4, 0.7, 0.35], "black-matte", { at: [hx, 0, 0.1], r: 0.01 }));
      rep(16, (i) => parts.push(sphere(0.045, "stone-grey", { at: [hx - 0.13 + (i % 4) * 0.085, 0.72 + Math.floor(i / 4) * 0.012, 0.1 - 0.12 + Math.floor(i / 4) * 0.08], seg: 7, scale: [1, 0.75, 1] })));
    }
    return parts;
  },
});

export default [stairs, column, fireplace, radiator, beam, partition, steps, saunaBench];
