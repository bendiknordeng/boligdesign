import * as THREE from "three";
import type { Home, Item, Level, Opening, Room, Vec2 } from "../model/types";
import { homeAreaSummary, roomClearMetrics, type HomeAreaSummary } from "../model/areas";
import { deg, len2, pointInPolygon } from "../model/geometry";
import { placeItem } from "../model/placement";
import { buildProp, type PropDef } from "../props/engine";
import { levelHeight, openingDefaults, wallFrame, wallThickness } from "./architecture";

export interface PropDimensions {
  /** Faktisk lokal yttermål (bredde X, dybde Z, høyde Y) i meter. */
  w: number;
  d: number;
  h: number;
  /** Lokale grenser (skalert) i propens koordinatsystem. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Oppgitte mål fra parametre hvis de finnes. */
  nominal?: { w?: number; d?: number; h?: number; label?: string };
}

export interface Clearance {
  dir: "venstre" | "høyre" | "foran" | "bak";
  dist: number;
  from: Vec2;
  to: Vec2;
  /** Høyde i 3D-rom (y) der målelinjen tegnes. */
  y: number;
  hitLabel: string;
}

export interface ItemAudit {
  item: Item;
  levelId: string;
  name: string;
  prop: string;
  category: string;
  dims: PropDimensions | null;
  elevation: number;
  /** Faktisk underkant over gulvet i meter (tar hensyn til nedheng på taklamper). */
  bottomY: number;
  /** Faktisk overkant over gulvet i meter. */
  topY: number;
  /** Lesbar vertikal plassering ("gulv", "tak · fri 230 cm", "over gulv 102 cm"). */
  placementLabel: string;
  at: Vec2;
}

export interface RoomAudit {
  room: Room;
  levelId: string;
  /** Innvendig netto bredde (vegg til vegg). */
  width: number;
  /** Innvendig netto lengde (vegg til vegg). */
  length: number;
  /** Innvendig netto gulvareal (uten vegger). */
  modelArea: number;
  /** Rått senterlinje-areal for sammenligning. */
  grossArea: number;
  reportedArea?: number;
  ceilingHeight: number;
  items: ItemAudit[];
}

export const fmtCm = (m: number) => `${Math.round(m * 100)} cm`;
export const fmtM = (m: number) => `${m.toFixed(2).replace(".", ",")} m`;
export const fmtDimsCm = (w: number, d: number, h: number) =>
  `${Math.round(w * 100)} × ${Math.round(d * 100)} × ${Math.round(h * 100)} cm`;

function numParam(p: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const v = p[k];
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  }
  return undefined;
}

function buildNominalSpec(prop: string, merged: Record<string, unknown>, s: number): PropDimensions["nominal"] {
  const inches = numParam(merged, ["inches"]);
  if (prop === "tv" && inches !== undefined) {
    return { label: `${Math.round(inches)}"` };
  }

  const shape = typeof merged.shape === "string" ? merged.shape : "";
  const wParam = numParam(merged, ["width", "bredde"]);
  const dParam = numParam(merged, ["depth", "dybde"]);
  const lParam = numParam(merged, ["length", "lengde"]);
  const hParam = numParam(merged, ["height", "hoyde", "counterHeight"]);
  const diamParam = numParam(merged, ["diameter", "size", "span"]);

  if (shape === "round" && wParam !== undefined) {
    const d = wParam * s;
    return { w: d, d, h: hParam !== undefined ? hParam * s : undefined, label: `Ø ${Math.round(d * 100)} cm` };
  }

  // Kjøkkenbenker / benkelengder bruker `length` langs lokal X og `depth` langs lokal Z
  if (wParam === undefined && lParam !== undefined) {
    const nw = lParam * s;
    const nd = dParam !== undefined ? dParam * s : undefined;
    const nh = hParam !== undefined ? hParam * s : undefined;
    const label = nd !== undefined ? `${Math.round(nw * 100)} × ${Math.round(nd * 100)} cm` : `${Math.round(nw * 100)} cm`;
    return { w: nw, d: nd, h: nh, label };
  }

  if (prop === "pendant" && diamParam !== undefined) {
    const d = diamParam * s;
    const drop = numParam(merged, ["drop"]);
    const label = drop !== undefined ? `Ø ${Math.round(d * 100)} · ned ${Math.round(drop * 100)} cm` : `Ø ${Math.round(d * 100)} cm`;
    return { w: d, d, label };
  }

  const nw = wParam !== undefined ? wParam * s : undefined;
  const ndRaw = dParam ?? lParam;
  const nd = ndRaw !== undefined ? ndRaw * s : undefined;
  const nh = hParam !== undefined ? hParam * s : undefined;

  if (nw === undefined && nd === undefined && nh === undefined) {
    if (diamParam !== undefined) {
      const d = diamParam * s;
      return { w: d, d, label: `Ø ${Math.round(d * 100)} cm` };
    }
    return undefined;
  }

  let label: string | undefined;
  if (nw !== undefined && nd !== undefined) {
    const suffix = prop === "bed" ? " (madrass)" : "";
    label = `${Math.round(nw * 100)} × ${Math.round(nd * 100)} cm${suffix}`;
  } else if (nw !== undefined) {
    label = `B ${Math.round(nw * 100)} cm`;
  } else if (nh !== undefined) {
    label = `H ${Math.round(nh * 100)} cm`;
  }

  return { w: nw, d: nd, h: nh, label };
}

function formatPlacementLabel(elevation: number, dims: PropDimensions | null): { bottomY: number; topY: number; label: string } {
  if (!dims) {
    return {
      bottomY: elevation,
      topY: elevation,
      label: elevation > 0.02 ? `over gulv ${fmtCm(elevation)}` : "gulv",
    };
  }
  const bottomY = elevation + dims.minY;
  const topY = elevation + dims.maxY;
  // Takfestet armatur (henger nedover fra elevation)
  if (dims.minY < -0.04 && elevation >= 1.8) {
    return { bottomY, topY, label: `tak · fri ${fmtCm(Math.max(0, bottomY))}` };
  }
  if (bottomY <= 0.025) {
    return { bottomY: Math.max(0, bottomY), topY, label: "gulv" };
  }
  return { bottomY, topY, label: `over gulv ${fmtCm(bottomY)}` };
}

/** Beregn eksakte lokale mål (uavhengig av rotasjon) for en prop-instans. */
export function itemDimensions(def: PropDef | undefined, item: Item, gen = 0): PropDimensions | null {
  const s = item.scale ?? 1;
  const merged = { ...(def?.params ?? {}), ...(item.params ?? {}) };
  const nominal = buildNominalSpec(item.prop, merged, s);

  if (!def || item.prop === "model") {
    if (!nominal || (nominal.w === undefined && nominal.d === undefined && nominal.h === undefined)) return null;
    const w = nominal.w ?? 0;
    const d = nominal.d ?? 0;
    const h = nominal.h ?? 0;
    return { w, d, h, minX: -w / 2, maxX: w / 2, minY: 0, maxY: h, minZ: -d / 2, maxZ: d / 2, nominal };
  }

  const b = buildProp(def, item.params, gen).box;
  if (b.isEmpty()) return null;
  const size = b.getSize(new THREE.Vector3());
  return {
    w: size.x * s,
    d: size.z * s,
    h: size.y * s,
    minX: b.min.x * s,
    maxX: b.max.x * s,
    minY: b.min.y * s,
    maxY: b.max.y * s,
    minZ: b.min.z * s,
    maxZ: b.max.z * s,
    nominal,
  };
}

/** Konverter lokalt punkt (lx, lz) i propens rom til 2D plankoordinat. */
function localToPlan(at: Vec2, ry: number, lx: number, lz: number): Vec2 {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return [at[0] + lx * c + lz * s, at[1] + lx * s - lz * c];
}

/** Beregn faktisk plassering i 2D inkludert veggmontering-offset (speiler resolveItem). */
export function resolvedItemPlan(home: Home, level: Level, item: Item, def: PropDef | undefined, gen = 0) {
  const pl = placeItem(home, level, item);
  let elevation = pl.elevation;
  const at: Vec2 = [pl.at[0], pl.at[1]];
  const ry = deg(pl.facing);
  const dims = itemDimensions(def, item, gen);
  if (item.mount && dims) {
    if (pl.center !== undefined) elevation = pl.center - (dims.maxY + dims.minY) / 2;
    const back = -dims.minZ;
    at[0] += Math.sin(ry) * back;
    at[1] += -Math.cos(ry) * back;
  }
  return { at, elevation, ry, dims };
}

interface Seg2 {
  a: Vec2;
  b: Vec2;
  label: string;
}

/** Stråle-segment-snitt: p + t*dir (t > 0) mot segment [a, b]. */
function raySegmentHit(p: Vec2, dir: Vec2, a: Vec2, b: Vec2): number | null {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const det = dir[0] * (-vy) - dir[1] * (-vx);
  if (Math.abs(det) < 1e-8) return null;
  const rx = a[0] - p[0];
  const ry = a[1] - p[1];
  const t = (rx * (-vy) - ry * (-vx)) / det;
  const u = (dir[0] * ry - dir[1] * rx) / det;
  if (t >= -1e-4 && u >= -1e-4 && u <= 1 + 1e-4) return Math.max(0, t);
  return null;
}

/** Del et veggsegment rundt gulvgående åpninger/passasjer så stråler kan gå gjennom døråpninger. */
function solidWallSpans(L: number, openings: Opening[] | undefined, levelH: number, itemY0: number, itemY1: number): [number, number][] {
  const gaps: [number, number][] = [];
  for (const op of openings ?? []) {
    if (op.type === "window" || op.type === "glassWall") continue;
    // Kun åpne passasjer og åpne dører slipper stråler gjennom (lukkede ytter-/innerdører stopper ved døra)
    const passable = op.type === "opening" || (op.openAngle !== undefined && op.openAngle >= 45);
    if (!passable) continue;
    const def = openingDefaults(op, levelH);
    const opBottom = def.sill;
    const opTop = def.sill + def.height;
    if (opBottom > itemY0 + 0.08 || opTop < itemY1 - 0.08) continue;
    const s0 = Math.max(0, op.at - op.width / 2);
    const s1 = Math.min(L, op.at + op.width / 2);
    if (s1 - s0 > 0.02) gaps.push([s0, s1]);
  }
  if (!gaps.length) return [[0, L]];
  gaps.sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  let cursor = 0;
  for (const [g0, g1] of gaps) {
    if (g0 > cursor + 0.01) spans.push([cursor, g0]);
    if (g1 > cursor) cursor = g1;
  }
  if (cursor < L - 0.01) spans.push([cursor, L]);
  return spans;
}

function itemOBBSegments(home: Home, level: Level, other: Item, def: PropDef | undefined, gen: number): { segs: Seg2[]; y0: number; y1: number } | null {
  if (!def || def.category === "lighting" || def.category === "textiles") return null;
  const r = resolvedItemPlan(home, level, other, def, gen);
  if (!r.dims) return null;
  // Hopp over flate tepper og små vegg-/borddekorasjoner
  if (r.dims.h < 0.08 || (r.dims.w < 0.12 && r.dims.d < 0.12)) return null;
  const y0 = level.elevation + r.elevation + r.dims.minY;
  const y1 = level.elevation + r.elevation + r.dims.maxY;
  const { minX, maxX, minZ, maxZ } = r.dims;
  const c0 = localToPlan(r.at, r.ry, minX, minZ);
  const c1 = localToPlan(r.at, r.ry, maxX, minZ);
  const c2 = localToPlan(r.at, r.ry, maxX, maxZ);
  const c3 = localToPlan(r.at, r.ry, minX, maxZ);
  const label = def.name || other.id;
  return {
    y0,
    y1,
    segs: [
      { a: c0, b: c1, label },
      { a: c1, b: c2, label },
      { a: c2, b: c3, label },
      { a: c3, b: c0, label },
    ],
  };
}

/** Beregn fri passasje (klaring) i 4 retninger fra valgt møbel til nærmeste vegg eller annet møbel. */
export function itemClearances(home: Home, level: Level, item: Item, props: Map<string, PropDef>, gen = 0): Clearance[] {
  const def = props.get(item.prop);
  const r = resolvedItemPlan(home, level, item, def, gen);
  if (!r.dims) return [];
  const { minX, maxX, minZ, maxZ, minY, maxY } = r.dims;
  const itemY0 = level.elevation + r.elevation + minY;
  const itemY1 = level.elevation + r.elevation + maxY;
  const lvlH = levelHeight(home, level);

  const segs: Seg2[] = [];
  for (const w of level.walls ?? []) {
    const wallTop = level.elevation + (w.height ?? lvlH);
    if (wallTop < itemY0 + 0.05) continue;
    const f = wallFrame(w, 0);
    const halfT = wallThickness(w, home, level) / 2;
    const pt = (s: number, side: number): Vec2 => [
      w.from[0] + f.dir[0] * s + f.left[0] * side,
      w.from[1] + f.dir[1] * s + f.left[1] * side,
    ];
    const spans = solidWallSpans(f.L, w.openings, w.height ?? lvlH, r.elevation + minY, r.elevation + maxY);
    for (const [s0, s1] of spans) {
      for (const side of [halfT, -halfT]) {
        segs.push({ a: pt(s0, side), b: pt(s1, side), label: "vegg" });
      }
      // Karmender ved åpninger
      if (s0 > 0.01) segs.push({ a: pt(s0, -halfT), b: pt(s0, halfT), label: "åpning" });
      if (s1 < f.L - 0.01) segs.push({ a: pt(s1, -halfT), b: pt(s1, halfT), label: "åpning" });
    }
  }
  for (const rail of level.railings ?? []) {
    for (let i = 0; i < rail.path.length - 1; i++) {
      segs.push({ a: rail.path[i], b: rail.path[i + 1], label: "rekkverk" });
    }
  }
  for (const other of level.items ?? []) {
    if (other.id === item.id) continue;
    const obb = itemOBBSegments(home, level, other, props.get(other.prop), gen);
    if (!obb) continue;
    if (obb.y1 < itemY0 + 0.05 || obb.y0 > itemY1 - 0.05) continue;
    segs.push(...obb.segs);
  }

  const c = Math.cos(r.ry);
  const s = Math.sin(r.ry);
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const spanW = maxX - minX;
  const spanD = maxZ - minZ;
  const samples = [-0.45, -0.22, 0, 0.22, 0.45];

  const probes: { dir: Clearance["dir"]; unit: Vec2; origins: Vec2[] }[] = [
    {
      dir: "høyre",
      unit: [c, s],
      origins: samples.map((k) => localToPlan(r.at, r.ry, maxX, midZ + k * spanD)),
    },
    {
      dir: "venstre",
      unit: [-c, -s],
      origins: samples.map((k) => localToPlan(r.at, r.ry, minX, midZ + k * spanD)),
    },
    {
      dir: "foran",
      unit: [s, -c],
      origins: samples.map((k) => localToPlan(r.at, r.ry, midX + k * spanW, maxZ)),
    },
    {
      dir: "bak",
      unit: [-s, c],
      origins: samples.map((k) => localToPlan(r.at, r.ry, midX + k * spanW, minZ)),
    },
  ];

  const yDraw = level.elevation + Math.max(0.06, Math.min(r.elevation + r.dims.h * 0.25, 0.35));
  const out: Clearance[] = [];

  for (const probe of probes) {
    let bestT = Infinity;
    let bestFrom: Vec2 | null = null;
    let bestLabel = "vegg";
    for (const orig of probe.origins) {
      for (const seg of segs) {
        const t = raySegmentHit(orig, probe.unit, seg.a, seg.b);
        if (t !== null && t < bestT) {
          bestT = t;
          bestFrom = orig;
          bestLabel = seg.label;
        }
      }
    }
    if (!bestFrom || !Number.isFinite(bestT) || bestT > 5.5) continue;
    const to: Vec2 = [bestFrom[0] + probe.unit[0] * bestT, bestFrom[1] + probe.unit[1] * bestT];
    out.push({ dir: probe.dir, dist: bestT, from: bestFrom, to, y: yDraw, hitLabel: bestLabel });
  }

  return out;
}

/** Samle alle rom, arealsammendrag (NS 3940) og møbler med realistiske netto- og yttermål. */
export function buildDimensionsAudit(
  home: Home,
  props: Map<string, PropDef>,
  gen = 0,
): { rooms: RoomAudit[]; unassigned: ItemAudit[]; areas: HomeAreaSummary } {
  const rooms: RoomAudit[] = [];
  const unassigned: ItemAudit[] = [];

  for (const level of home.levels) {
    const levelRooms: RoomAudit[] = level.rooms.map((room) => {
      const m = roomClearMetrics(home, level, room);
      return {
        room,
        levelId: level.id,
        width: m.clearWidth,
        length: m.clearLength,
        modelArea: m.netArea,
        grossArea: m.grossArea,
        reportedArea: room.reportedArea,
        ceilingHeight: room.ceilingHeight ?? levelHeight(home, level),
        items: [],
      };
    });

    for (const it of level.items ?? []) {
      const def = props.get(it.prop);
      const r = resolvedItemPlan(home, level, it, def, gen);
      const v = formatPlacementLabel(r.elevation, r.dims);
      const audit: ItemAudit = {
        item: it,
        levelId: level.id,
        name: def?.name ?? it.prop,
        prop: it.prop,
        category: def?.category ?? "custom",
        dims: r.dims,
        elevation: r.elevation,
        bottomY: v.bottomY,
        topY: v.topY,
        placementLabel: v.label,
        at: r.at,
      };
      const host = levelRooms.find((rm) => pointInPolygon(r.at, rm.room.polygon));
      if (host) host.items.push(audit);
      else unassigned.push(audit);
    }

    for (const rm of levelRooms) {
      rm.items.sort((a, b) => {
        const sa = a.dims ? a.dims.w * a.dims.d : 0;
        const sb = b.dims ? b.dims.w * b.dims.d : 0;
        return sb - sa;
      });
    }
    rooms.push(...levelRooms);
  }

  return { rooms, unassigned, areas: homeAreaSummary(home) };
}

/** Eksporter alle rom-, areal- og møbelmål som Markdown-tabell til utklippstavlen. */
export function formatDimensionsMarkdown(homeName: string, versionId: string, home: Home, props: Map<string, PropDef>, gen = 0): string {
  const { rooms, unassigned, areas } = buildDimensionsAudit(home, props, gen);
  const lines: string[] = [`# Måloversikt – ${homeName} (${versionId})`, ""];

  lines.push("## Areal (NS 3940)");
  if (areas.reportedBraI !== undefined) {
    lines.push(`- **BRA-i (oppgitt):** ${areas.reportedBraI.toFixed(1)} m² (modell: ${areas.computedBraI.toFixed(1)} m²)`);
  } else {
    lines.push(`- **BRA-i (modell):** ${areas.computedBraI.toFixed(1)} m²`);
  }
  lines.push(`- **Netto gulvareal (innerom):** ${areas.netIndoorArea.toFixed(2)} m²`);
  lines.push(`- **Innvendige vegger / sjakter:** ${areas.interiorWallArea.toFixed(2)} m²`);
  if (areas.outdoorArea > 0.05 || areas.reportedTba !== undefined) {
    const tbaStr = areas.reportedTba !== undefined ? `${areas.reportedTba.toFixed(1)} m² (modell: ${areas.outdoorArea.toFixed(1)} m²)` : `${areas.outdoorArea.toFixed(1)} m²`;
    lines.push(`- **TBA (balkong/terrasse):** ${tbaStr}`);
  }
  if (areas.reportedBraE !== undefined) {
    lines.push(`- **BRA-e (eksternt):** ${areas.reportedBraE.toFixed(1)} m²`);
    lines.push(`- **BRA totalt:** ${areas.totalBra.toFixed(1)} m²`);
  }
  lines.push("");

  lines.push("## Rom (innvendig netto vegg-til-vegg)");
  lines.push("| Rom | Bredde × Lengde | Netto gulv | Oppgitt | Takhøyde |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const r of rooms) {
    const dim = `${Math.round(r.width * 100)} × ${Math.round(r.length * 100)} cm`;
    const rep = r.reportedArea !== undefined ? `${r.reportedArea.toFixed(2)} m²` : "—";
    const ceil = r.room.outdoor ? "ute" : `${r.ceilingHeight.toFixed(2)} m`;
    lines.push(`| ${r.room.name} | ${dim} | ${r.modelArea.toFixed(2)} m² | ${rep} | ${ceil} |`);
  }
  lines.push("");

  for (const r of rooms) {
    if (!r.items.length) continue;
    lines.push(`## ${r.room.name}`);
    lines.push("| Møbel | ID | Yttermål (B × D × H) | Spesifisert | Plassering |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const it of r.items) {
      const dim = it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—";
      const spec = it.dims?.nominal?.label ?? "—";
      lines.push(`| ${it.name} | \`${it.item.id}\` | ${dim} | ${spec} | ${it.placementLabel} |`);
    }
    lines.push("");
  }

  if (unassigned.length) {
    lines.push("## Øvrig");
    lines.push("| Møbel | ID | Yttermål (B × D × H) | Plassering |");
    lines.push("| --- | --- | --- | --- |");
    for (const it of unassigned) {
      const dim = it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—";
      lines.push(`| ${it.name} | \`${it.item.id}\` | ${dim} | ${it.placementLabel} |`);
    }
  }

  lines.push("", "## Vegger");
  lines.push("| Vegg | Lengde | Tykkelse |");
  lines.push("| --- | --- | --- |");
  for (const level of home.levels) {
    for (const w of level.walls ?? []) {
      lines.push(`| \`${w.id}\` | ${fmtM(len2(w.from, w.to))} | ${fmtCm(wallThickness(w, home, level))} |`);
    }
  }
  return lines.join("\n");
}
