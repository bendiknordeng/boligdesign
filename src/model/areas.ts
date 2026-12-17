import { bounds, len2, pointInPolygon, polygonArea } from "./geometry";
import type { Home, Level, Room, Vec2, Wall } from "./types";

export interface RoomMetrics {
  /** Faktisk innvendig netto gulvareal (rompolygon minus veggflater), m². */
  netArea: number;
  /** Rått polygonareal (senterlinje til senterlinje), m². */
  grossArea: number;
  /** Innvendig netto bredde (vegg til vegg langs x), m. */
  clearWidth: number;
  /** Innvendig netto lengde (vegg til vegg langs y), m. */
  clearLength: number;
  /** Innvendig avgrensningsboks (uten vegger). */
  clearBounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface HomeAreaSummary {
  /** Oppgitt BRA-i fra annonse/salgsoppgave, hvis satt. */
  reportedBraI?: number;
  /** Beregnet BRA-i etter NS 3940: innvendige rom + innvendige vegger, uten yttervegger. */
  computedBraI: number;
  /** Sum faktisk netto gulvareal i alle innerom (uten vegger). */
  netIndoorArea: number;
  /** Beregnet areal opptatt av innvendige vegger/sjakter (computedBraI - netIndoorArea). */
  interiorWallArea: number;
  /** Sum faktisk netto uteareal (balkong/terrasse uten veggoverlapp). */
  outdoorArea: number;
  /** Oppgitt TBA (terrasse-/balkongareal), hvis satt. */
  reportedTba?: number;
  /** Oppgitt BRA-e (eksternt bruksareal, f.eks. bod), hvis satt. */
  reportedBraE?: number;
  /** Samlet BRA (BRA-i + evt. BRA-e). */
  totalBra: number;
}

type Interval = [number, number];
type Edge = { ax: number; ay: number; bx: number; by: number };

function resolveWallThickness(home: Home, level: Level, w: Wall): number {
  if (w.thickness !== undefined) return w.thickness;
  const ext = isExteriorWall(level, w);
  if (ext) return home.defaults?.exteriorWallThickness ?? 0.3;
  return home.defaults?.wallThickness ?? 0.12;
}

/** Avgjøre om en vegg er yttervegg (eksplisitt flagg eller mangler innerom på minst én side). */
export function isExteriorWall(level: Level, w: Wall): boolean {
  if (w.exterior !== undefined) return w.exterior;
  const L = len2(w.from, w.to);
  if (L < 1e-6) return false;
  const dx = (w.to[0] - w.from[0]) / L;
  const dy = (w.to[1] - w.from[1]) / L;
  const lx = -dy;
  const ly = dx;
  const eps = Math.max(0.25, (w.thickness ?? 0.14) / 2 + 0.08);
  const indoor = level.rooms.filter((r) => !r.outdoor);

  // Sjekk 3 punkter langs veggen så en delt vegg mot to rom ikke feilklassifiseres
  let hasLeftIndoor = false;
  let hasRightIndoor = false;
  for (const frac of [0.25, 0.5, 0.75]) {
    const mx = w.from[0] + (w.to[0] - w.from[0]) * frac;
    const my = w.from[1] + (w.to[1] - w.from[1]) * frac;
    const pL: Vec2 = [mx + lx * eps, my + ly * eps];
    const pR: Vec2 = [mx - lx * eps, my - ly * eps];
    if (indoor.some((r) => pointInPolygon(pL, r.polygon))) hasLeftIndoor = true;
    if (indoor.some((r) => pointInPolygon(pR, r.polygon))) hasRightIndoor = true;
  }
  return !hasLeftIndoor || !hasRightIndoor;
}

/** 2D fotavtrykk-rektangel for en vegg (sentrert rundt senterlinjen). */
export function wallFootprint(w: Wall, thickness: number): Vec2[] | null {
  const L = len2(w.from, w.to);
  if (L < 1e-6 || thickness <= 1e-6) return null;
  const dx = (w.to[0] - w.from[0]) / L;
  const dy = (w.to[1] - w.from[1]) / L;
  const nx = -dy * (thickness / 2);
  const ny = dx * (thickness / 2);
  return [
    [w.from[0] + nx, w.from[1] + ny],
    [w.to[0] + nx, w.to[1] + ny],
    [w.to[0] - nx, w.to[1] - ny],
    [w.from[0] - nx, w.from[1] - ny],
  ];
}

function polyEdges(poly: Vec2[]): Edge[] {
  const out: Edge[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) continue;
    out.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1] });
  }
  return out;
}

function edgeIntersectionY(e1: Edge, e2: Edge): number | null {
  const minY1 = Math.min(e1.ay, e1.by);
  const maxY1 = Math.max(e1.ay, e1.by);
  const minY2 = Math.min(e2.ay, e2.by);
  const maxY2 = Math.max(e2.ay, e2.by);
  if (maxY1 < minY2 - 1e-9 || maxY2 < minY1 - 1e-9) return null;

  const dx1 = e1.bx - e1.ax;
  const dy1 = e1.by - e1.ay;
  const dx2 = e2.bx - e2.ax;
  const dy2 = e2.by - e2.ay;
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-11) return null;

  const rx = e2.ax - e1.ax;
  const ry = e2.ay - e1.ay;
  const t = (rx * dy2 - ry * dx2) / denom;
  const u = (rx * dy1 - ry * dx1) / denom;
  if (t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7) {
    return e1.ay + t * dy1;
  }
  return null;
}

function scanPolyIntervals(poly: Vec2[], y: number): Interval[] {
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
      const t = (y - a[1]) / (b[1] - a[1]);
      xs.push(a[0] + t * (b[0] - a[0]));
    }
  }
  if (xs.length < 2) return [];
  xs.sort((a, b) => a - b);
  const out: Interval[] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > 1e-9) out.push([xs[i], xs[i + 1]]);
  }
  return out;
}

function mergeIntervals(raw: Interval[]): Interval[] {
  if (raw.length <= 1) return raw;
  const sorted = [...raw].sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = out[out.length - 1];
    if (cur[0] <= last[1] + 1e-9) {
      if (cur[1] > last[1]) last[1] = cur[1];
    } else {
      out.push([cur[0], cur[1]]);
    }
  }
  return out;
}

function subtractIntervals(inc: Interval[], exc: Interval[]): Interval[] {
  if (!inc.length) return [];
  if (!exc.length) return inc;
  const out: Interval[] = [];
  let j = 0;
  for (const [a0, b0] of inc) {
    let a = a0;
    while (j < exc.length && exc[j][1] <= a + 1e-9) j++;
    let k = j;
    while (k < exc.length && exc[k][0] < b0 - 1e-9) {
      if (exc[k][0] > a + 1e-9) {
        out.push([a, Math.min(b0, exc[k][0])]);
      }
      a = Math.max(a, exc[k][1]);
      if (a >= b0 - 1e-9) break;
      k++;
    }
    if (a < b0 - 1e-9) out.push([a, b0]);
  }
  return out;
}

/**
 * Eksakt 2D boolsk differanse via scanline-trapesintegrasjon:
 * beregner areal og ytre bounding-box av (⋃ includePolys) \ (⋃ excludePolys).
 * Håndterer konvekse, L-formede, skrå og overlappende polygoner uten dobbelttelling i hjørner.
 */
function booleanAreaAndBounds(
  includePolys: Vec2[][],
  excludePolys: Vec2[][],
): { area: number; minX: number; maxX: number; minY: number; maxY: number } {
  if (!includePolys.length) {
    return { area: 0, minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }

  // Filtrer ut excludePolys som ikke overlapper samlet bbox for includePolys
  let incMinX = Infinity;
  let incMaxX = -Infinity;
  let incMinY = Infinity;
  let incMaxY = -Infinity;
  for (const p of includePolys) {
    for (const [x, y] of p) {
      if (x < incMinX) incMinX = x;
      if (x > incMaxX) incMaxX = x;
      if (y < incMinY) incMinY = y;
      if (y > incMaxY) incMaxY = y;
    }
  }

  const activeExclude = excludePolys.filter((p) => {
    const b = bounds(p);
    return b.maxX >= incMinX - 1e-6 && b.minX <= incMaxX + 1e-6 && b.maxY >= incMinY - 1e-6 && b.minY <= incMaxY + 1e-6;
  });

  const ysRaw: number[] = [];
  const allEdges: Edge[] = [];
  for (const p of includePolys) {
    for (const [, y] of p) ysRaw.push(y);
    allEdges.push(...polyEdges(p));
  }
  for (const p of activeExclude) {
    for (const [, y] of p) ysRaw.push(y);
    allEdges.push(...polyEdges(p));
  }

  for (let i = 0; i < allEdges.length; i++) {
    for (let j = i + 1; j < allEdges.length; j++) {
      const y = edgeIntersectionY(allEdges[i], allEdges[j]);
      if (y !== null) ysRaw.push(y);
    }
  }

  ysRaw.sort((a, b) => a - b);
  const ys: number[] = [];
  for (const y of ysRaw) {
    if (!ys.length || y - ys[ys.length - 1] > 1e-6) ys.push(y);
  }

  let area = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const evalRem = (y: number): Interval[] => {
    const incRaw: Interval[] = [];
    for (const p of includePolys) incRaw.push(...scanPolyIntervals(p, y));
    if (!incRaw.length) return [];
    const inc = mergeIntervals(incRaw);
    if (!activeExclude.length) return inc;
    const excRaw: Interval[] = [];
    for (const p of activeExclude) excRaw.push(...scanPolyIntervals(p, y));
    if (!excRaw.length) return inc;
    return subtractIntervals(inc, mergeIntervals(excRaw));
  };

  for (let i = 0; i + 1 < ys.length; i++) {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    const dy = y1 - y0;
    if (dy <= 1e-6) continue;
    const ym = (y0 + y1) / 2;
    const remMid = evalRem(ym);
    if (!remMid.length) continue;

    let w = 0;
    for (const [a, b] of remMid) w += b - a;
    area += dy * w;
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;

    // Sjekk nær topp/bunn av båndet for eksakt bredde også på skrå vegger
    const eps = Math.min(1e-4, dy * 0.05);
    for (const sampleY of [y0 + eps, y1 - eps]) {
      for (const [a, b] of evalRem(sampleY)) {
        if (a < minX) minX = a;
        if (b > maxX) maxX = b;
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { area: 0, minX: incMinX, maxX: incMaxX, minY: incMinY, maxY: incMaxY };
  }
  return { area, minX, maxX, minY, maxY };
}

interface HomeCache {
  rooms: Map<string, RoomMetrics>;
  summary: HomeAreaSummary;
}

const cache = new WeakMap<Home, HomeCache>();

function computeHomeCache(home: Home): HomeCache {
  const rooms = new Map<string, RoomMetrics>();
  let netIndoorArea = 0;
  let computedBraI = 0;
  let outdoorArea = 0;

  for (const level of home.levels) {
    const walls = (level.walls ?? []).filter((w) => w.height === undefined || w.height >= 0.5);
    const allWallPolys: Vec2[][] = [];
    const extWallPolys: Vec2[][] = [];
    const intWallPolys: Vec2[][] = [];

    for (const w of walls) {
      const t = resolveWallThickness(home, level, w);
      const fp = wallFootprint(w, t);
      if (!fp) continue;
      allWallPolys.push(fp);
      if (isExteriorWall(level, w)) {
        extWallPolys.push(fp);
      } else {
        intWallPolys.push(fp);
      }
    }

    const indoorPolys: Vec2[][] = [];
    for (const room of level.rooms) {
      const grossArea = Math.abs(polygonArea(room.polygon));
      const res = booleanAreaAndBounds([room.polygon], allWallPolys);
      const fallbackBounds = bounds(room.polygon);
      const clearBounds =
        res.area > 0.01
          ? { minX: res.minX, maxX: res.maxX, minY: res.minY, maxY: res.maxY }
          : { minX: fallbackBounds.minX, maxX: fallbackBounds.maxX, minY: fallbackBounds.minY, maxY: fallbackBounds.maxY };
      const metrics: RoomMetrics = {
        netArea: res.area > 0.01 ? res.area : grossArea,
        grossArea,
        clearWidth: clearBounds.maxX - clearBounds.minX,
        clearLength: clearBounds.maxY - clearBounds.minY,
        clearBounds,
      };
      rooms.set(`${level.id}:${room.id}`, metrics);
      if (room.outdoor) {
        outdoorArea += metrics.netArea;
      } else {
        netIndoorArea += metrics.netArea;
        indoorPolys.push(room.polygon);
      }
    }

    if (indoorPolys.length) {
      // NS 3940 BRA-i: union av innerom og innervegger, minus yttervegger
      const braRes = booleanAreaAndBounds([...indoorPolys, ...intWallPolys], extWallPolys);
      computedBraI += braRes.area;
    }
  }

  const interiorWallArea = Math.max(0, computedBraI - netIndoorArea);
  const braIBase = home.braI ?? computedBraI;
  const totalBra = braIBase + (home.braE ?? 0);

  const summary: HomeAreaSummary = {
    reportedBraI: home.braI,
    computedBraI,
    netIndoorArea,
    interiorWallArea,
    outdoorArea,
    reportedTba: home.tba,
    reportedBraE: home.braE,
    totalBra,
  };

  return { rooms, summary };
}

function getCache(home: Home): HomeCache {
  let hit = cache.get(home);
  if (!hit) {
    hit = computeHomeCache(home);
    cache.set(home, hit);
  }
  return hit;
}

/** Eksakte netto innvendige mål (uten vegger) for ett rom. */
export function roomClearMetrics(home: Home, level: Level, room: Room): RoomMetrics {
  const hit = getCache(home).rooms.get(`${level.id}:${room.id}`);
  if (hit) return hit;
  const b = bounds(room.polygon);
  const gross = Math.abs(polygonArea(room.polygon));
  return {
    netArea: gross,
    grossArea: gross,
    clearWidth: b.w,
    clearLength: b.h,
    clearBounds: { minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY },
  };
}

/** Samlet NS 3940 arealoversikt for hele boligen (BRA-i, netto gulv, innervegger, TBA, BRA-e). */
export function homeAreaSummary(home: Home): HomeAreaSummary {
  return getCache(home).summary;
}
