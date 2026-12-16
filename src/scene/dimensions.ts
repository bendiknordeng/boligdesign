import * as THREE from "three";
import type { Home, Item, Level, Room, Vec2 } from "../model/types";
import { bounds, deg, len2, pointInPolygon, polygonArea } from "../model/geometry";
import { placeItem } from "../model/placement";
import { buildProp, type PropDef } from "../props/engine";
import { levelHeight, wallFrame, wallThickness } from "./architecture";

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
  nominal?: { w?: number; d?: number; h?: number };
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
  at: Vec2;
}

export interface RoomAudit {
  room: Room;
  levelId: string;
  width: number;
  length: number;
  modelArea: number;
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

/** Beregn eksakte lokale mål (uavhengig av rotasjon) for en prop-instans. */
export function itemDimensions(def: PropDef | undefined, item: Item, gen = 0): PropDimensions | null {
  const s = item.scale ?? 1;
  const merged = { ...(def?.params ?? {}), ...(item.params ?? {}) };
  const nw = numParam(merged, ["width", "bredde"]);
  const nd = numParam(merged, ["depth", "length", "dybde", "lengde"]);
  const nh = numParam(merged, ["height", "hoyde"]);
  const nominal =
    nw !== undefined || nd !== undefined || nh !== undefined
      ? {
          w: nw !== undefined ? nw * s : undefined,
          d: nd !== undefined ? nd * s : undefined,
          h: nh !== undefined ? nh * s : undefined,
        }
      : undefined;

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

  const segs: Seg2[] = [];
  for (const w of level.walls ?? []) {
    const f = wallFrame(w, 0);
    const halfT = wallThickness(w, home, level) / 2;
    const pt = (s: number, side: number): Vec2 => [
      w.from[0] + f.dir[0] * s + f.left[0] * side,
      w.from[1] + f.dir[1] * s + f.left[1] * side,
    ];
    for (const side of [halfT, -halfT]) {
      segs.push({ a: pt(0, side), b: pt(f.L, side), label: "vegg" });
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
    // Kun hindringer som faktisk overlapper i høyden (f.eks. ikke taklampe over seng)
    if (obb.y1 < itemY0 + 0.05 || obb.y0 > itemY1 - 0.05) continue;
    segs.push(...obb.segs);
  }

  const c = Math.cos(r.ry);
  const s = Math.sin(r.ry);
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const halfW = (maxX - minX) * 0.35;
  const halfD = (maxZ - minZ) * 0.35;

  const probes: { dir: Clearance["dir"]; unit: Vec2; origins: Vec2[] }[] = [
    {
      dir: "høyre",
      unit: [c, s],
      origins: [0, -halfD, halfD].map((dz) => localToPlan(r.at, r.ry, maxX, midZ + dz)),
    },
    {
      dir: "venstre",
      unit: [-c, -s],
      origins: [0, -halfD, halfD].map((dz) => localToPlan(r.at, r.ry, minX, midZ + dz)),
    },
    {
      dir: "foran",
      unit: [s, -c],
      origins: [0, -halfW, halfW].map((dx) => localToPlan(r.at, r.ry, midX + dx, maxZ)),
    },
    {
      dir: "bak",
      unit: [-s, c],
      origins: [0, -halfW, halfW].map((dx) => localToPlan(r.at, r.ry, midX + dx, minZ)),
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
    // Bruk midt-aksen for linjen hvis den har omtrent samme avstand, ellers strålen som traff nærmest
    const to: Vec2 = [bestFrom[0] + probe.unit[0] * bestT, bestFrom[1] + probe.unit[1] * bestT];
    out.push({ dir: probe.dir, dist: bestT, from: bestFrom, to, y: yDraw, hitLabel: bestLabel });
  }

  return out;
}

/** Samle alle rom og møbler med eksakte mål for én eller alle etasjer. */
export function buildDimensionsAudit(home: Home, props: Map<string, PropDef>, gen = 0): { rooms: RoomAudit[]; unassigned: ItemAudit[] } {
  const rooms: RoomAudit[] = [];
  const unassigned: ItemAudit[] = [];

  for (const level of home.levels) {
    const levelRooms: RoomAudit[] = level.rooms.map((room) => {
      const b = bounds(room.polygon);
      return {
        room,
        levelId: level.id,
        width: b.w,
        length: b.h,
        modelArea: Math.abs(polygonArea(room.polygon)),
        reportedArea: room.reportedArea,
        ceilingHeight: room.ceilingHeight ?? levelHeight(home, level),
        items: [],
      };
    });

    for (const it of level.items ?? []) {
      const def = props.get(it.prop);
      const r = resolvedItemPlan(home, level, it, def, gen);
      const audit: ItemAudit = {
        item: it,
        levelId: level.id,
        name: def?.name ?? it.prop,
        prop: it.prop,
        category: def?.category ?? "custom",
        dims: r.dims,
        elevation: r.elevation,
        at: r.at,
      };
      const host = levelRooms.find((rm) => pointInPolygon(r.at, rm.room.polygon));
      if (host) host.items.push(audit);
      else unassigned.push(audit);
    }

    // Sorter møbler størst først (bredde × dybde) så store møbler kommer øverst
    for (const rm of levelRooms) {
      rm.items.sort((a, b) => {
        const sa = a.dims ? a.dims.w * a.dims.d : 0;
        const sb = b.dims ? b.dims.w * b.dims.d : 0;
        return sb - sa;
      });
    }
    rooms.push(...levelRooms);
  }

  return { rooms, unassigned };
}

/** Eksporter alle rom- og møbelmål som Markdown-tabell til utklippstavlen. */
export function formatDimensionsMarkdown(homeName: string, versionId: string, home: Home, props: Map<string, PropDef>, gen = 0): string {
  const { rooms, unassigned } = buildDimensionsAudit(home, props, gen);
  const lines: string[] = [`# Måloversikt – ${homeName} (${versionId})`, ""];
  lines.push("## Rom");
  lines.push("| Rom | Bredde × Lengde | Modell | Oppgitt | Takhøyde |");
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
    lines.push("| Møbel | ID | B × D × H | Over gulv |");
    lines.push("| --- | --- | --- | --- |");
    for (const it of r.items) {
      const dim = it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—";
      const elev = it.elevation > 0.01 ? fmtCm(it.elevation) : "gulv";
      lines.push(`| ${it.name} | \`${it.item.id}\` | ${dim} | ${elev} |`);
    }
    lines.push("");
  }

  if (unassigned.length) {
    lines.push("## Øvrig");
    lines.push("| Møbel | ID | B × D × H | Over gulv |");
    lines.push("| --- | --- | --- | --- |");
    for (const it of unassigned) {
      const dim = it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—";
      const elev = it.elevation > 0.01 ? fmtCm(it.elevation) : "gulv";
      lines.push(`| ${it.name} | \`${it.item.id}\` | ${dim} | ${elev} |`);
    }
  }

  // Vegglengder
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
