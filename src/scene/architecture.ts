/**
 * Bygger arkitektur (gulv, vegger, åpninger, tak, rekkverk) som ferdige geometrier i verdensrom.
 * Ren funksjon av datamodellen – ingen React.
 */
import * as THREE from "three";
import type { Home, Level, MaterialRef, Opening, Railing, Room, TargetRef, Vec2, Wall, WallFinish } from "../model/types";
import { ensureCCW, interiorPoint, pointInPolygon } from "../model/geometry";
import { uvParams } from "../materials/resolve";

export interface ArchPiece {
  key: string;
  geometry: THREE.BufferGeometry;
  /** Ett materiale, eller ett per gruppe (vegger: [+x, -x, topp, bunn, høyre, venstre]). */
  material: MaterialRef | MaterialRef[];
  target: TargetRef;
  role: "floor" | "wall" | "ceiling" | "roof" | "frame" | "glass" | "leaf" | "railing" | "sill";
  castShadow: boolean;
}

export interface HomeDefaultsResolved {
  wallThickness: number;
  exteriorWallThickness: number;
  wallHeight: number;
  slabThickness: number;
  wallMaterial: MaterialRef;
  facadeMaterial: MaterialRef;
  ceilingMaterial: MaterialRef;
  floorMaterial: MaterialRef;
  outdoorFloorMaterial: MaterialRef;
  windowFrame: MaterialRef;
  doorMaterial: MaterialRef;
  cutColor: string;
  wallFinish: WallFinish;
}

export function resolveDefaults(home: Home): HomeDefaultsResolved {
  const d = home.defaults ?? {};
  return {
    wallThickness: d.wallThickness ?? 0.12,
    exteriorWallThickness: d.exteriorWallThickness ?? 0.3,
    wallHeight: d.wallHeight ?? 2.6,
    slabThickness: d.slabThickness ?? 0.3,
    wallMaterial: d.wallMaterial ?? "white-paint",
    facadeMaterial: d.facadeMaterial ?? "render-white",
    ceilingMaterial: d.ceilingMaterial ?? "white-paint",
    floorMaterial: d.floorMaterial ?? "oak-planks",
    outdoorFloorMaterial: d.outdoorFloorMaterial ?? "decking",
    windowFrame: d.windowFrame ?? "anthracite-alu",
    doorMaterial: d.doorMaterial ?? "white-matte",
    cutColor: d.cutColor ?? "#2b2b2e",
    wallFinish: {
      paint: d.wallMaterial ?? "white-paint",
      skirting: { height: 0.07, material: "trim-white" },
      cornice: false,
      lower: false,
      ...d.wallFinish,
    },
  };
}

export const levelHeight = (home: Home, level: Level) => level.height ?? resolveDefaults(home).wallHeight;

/** Plan → verdens-XZ-shape-transform: shape(x,y) → world(x, 0, -y). */
const PLAN_TO_WORLD = new THREE.Matrix4().makeRotationX(-Math.PI / 2);

function shapeFrom(poly: Vec2[], holes: Vec2[][] = []): THREE.Shape {
  const s = new THREE.Shape(ensureCCW(poly).map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) s.holes.push(new THREE.Path([...ensureCCW(h)].reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  return s;
}

/** Verdens-UV-er per materialgruppe (meter / textureScale), ingen akse-bytte. */
export function archUVs(geo: THREE.BufferGeometry, mats: MaterialRef | MaterialRef[]): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const nrm = g.getAttribute("normal");
  const uv = new Float32Array(pos.count * 2);
  const groups = g.groups.length ? g.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
  for (const grp of groups) {
    const ref = Array.isArray(mats) ? mats[grp.materialIndex ?? 0] : mats;
    const p = uvParams(ref);
    if (p.scale <= 0) continue;
    const cos = Math.cos((p.rotation * Math.PI) / 180);
    const sin = Math.sin((p.rotation * Math.PI) / 180);
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      const nx = Math.abs(nrm.getX(i));
      const ny = Math.abs(nrm.getY(i));
      const nz = Math.abs(nrm.getZ(i));
      let a: number;
      let b: number;
      if (ny >= nx && ny >= nz) {
        a = pos.getX(i);
        b = -pos.getZ(i);
      } else if (nx >= nz) {
        a = pos.getZ(i) * Math.sign(nrm.getX(i) || 1) * -1;
        b = pos.getY(i);
      } else {
        a = pos.getX(i) * Math.sign(nrm.getZ(i) || 1);
        b = pos.getY(i);
      }
      uv[i * 2] = (a * cos - b * sin) / p.scale;
      uv[i * 2 + 1] = ((a * sin + b * cos) / p.scale) * p.aspect;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Del en ekstrudert plate i grupper: 0 = topp, 1 = sider, 2 = bunn. */
function regroupSlab(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const nrm = g.getAttribute("normal");
  const buckets: number[][][] = [[], [], []];
  for (let i = 0; i < pos.count; i += 3) {
    const ny = (nrm.getY(i) + nrm.getY(i + 1) + nrm.getY(i + 2)) / 3;
    let b = 1;
    if (ny > 0.5) b = 0;
    if (ny < -0.5) b = 2;
    const tri: number[] = [];
    for (let k = 0; k < 3; k++) tri.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k), nrm.getX(i + k), nrm.getY(i + k), nrm.getZ(i + k));
    buckets[b].push(tri);
  }
  const out = new THREE.BufferGeometry();
  const P: number[] = [];
  const N: number[] = [];
  let start = 0;
  buckets.forEach((tris, mi) => {
    for (const t of tris)
      for (let k = 0; k < 3; k++) {
        P.push(t[k * 6], t[k * 6 + 1], t[k * 6 + 2]);
        N.push(t[k * 6 + 3], t[k * 6 + 4], t[k * 6 + 5]);
      }
    if (tris.length) out.addGroup(start, tris.length * 3, mi);
    start += tris.length * 3;
  });
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  return out;
}

// ─── Rom-oppslag ───────────────────────────────────────────────────────────────

export function roomAt(level: Level, p: Vec2, indoorOnly = false): Room | undefined {
  return level.rooms.find((r) => (!indoorOnly || !r.outdoor) && pointInPolygon(p, r.polygon));
}

interface WallFrame {
  L: number;
  dir: Vec2;
  /** Venstre normal i plan. */
  left: Vec2;
  matrix: THREE.Matrix4;
}

export function wallFrame(w: Wall, elevation: number): WallFrame {
  const dx = w.to[0] - w.from[0];
  const dy = w.to[1] - w.from[1];
  const L = Math.hypot(dx, dy) || 1e-6;
  const X = new THREE.Vector3(dx / L, 0, -dy / L);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3().crossVectors(X, Y); // = høyre side i plan
  const m = new THREE.Matrix4().makeBasis(X, Y, Z);
  m.setPosition(w.from[0], elevation, -w.from[1]);
  return { L, dir: [dx / L, dy / L], left: [-dy / L, dx / L], matrix: m };
}

/** Slå sammen finish-lag (senere vinner, felt for felt). */
export function mergeFinish(...layers: (WallFinish | undefined)[]): WallFinish {
  const out: WallFinish = {};
  for (const l of layers) {
    if (!l) continue;
    for (const [k, v] of Object.entries(l)) if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Finish for én side av en vegg mot et bestemt rom. */
export function finishForRoom(home: Home, w: Wall, r: Room, side: "left" | "right", D = resolveDefaults(home)): WallFinish {
  const sideFinish = side === "left" ? w.leftFinish : w.rightFinish;
  const raw = side === "left" ? w.left : w.right;
  return mergeFinish(
    D.wallFinish,
    r.wallMaterial !== undefined ? { paint: r.wallMaterial } : undefined,
    r.walls,
    w.material !== undefined ? { paint: w.material } : undefined,
    w.finish,
    w.finishes?.[r.id],
    sideFinish,
    raw !== undefined ? { paint: raw } : undefined,
  );
}

/** Del en veggside i intervaller langs veggen etter hvilket rom den vender mot. */
export function sideIntervals(level: Level, w: Wall, sign: 1 | -1, t: number): { s0: number; s1: number; room?: Room }[] {
  const f = wallFrame(w, 0);
  const step = 0.05;
  const n = Math.max(1, Math.ceil(f.L / step));
  const out: { s0: number; s1: number; room?: Room }[] = [];
  const off = t / 2 + 0.06;
  // sign = +1 → høyre side (−venstre-normal)
  for (let i = 0; i < n; i++) {
    const s = Math.min(f.L, (i + 0.5) * (f.L / n));
    const p: Vec2 = [w.from[0] + f.dir[0] * s - f.left[0] * off * sign, w.from[1] + f.dir[1] * s - f.left[1] * off * sign];
    const room = roomAt(level, p, true);
    const last = out[out.length - 1];
    const s0 = (i * f.L) / n;
    const s1 = ((i + 1) * f.L) / n;
    if (last && last.room === room) last.s1 = s1;
    else out.push({ s0, s1, room });
  }
  return out;
}

export interface WallSides {
  left: MaterialRef;
  right: MaterialRef;
  leftFinish: WallFinish | null;
  rightFinish: WallFinish | null;
  leftExterior: boolean;
  rightExterior: boolean;
  exterior: boolean;
}

export function wallSides(home: Home, level: Level, w: Wall, D = resolveDefaults(home)): WallSides {
  const f = wallFrame(w, 0);
  const t = wallThickness(w, home, level, D);
  const mid: Vec2 = [(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2];
  const off = t / 2 + 0.06;
  const lp: Vec2 = [mid[0] + f.left[0] * off, mid[1] + f.left[1] * off];
  const rp: Vec2 = [mid[0] - f.left[0] * off, mid[1] - f.left[1] * off];
  const lr = roomAt(level, lp, true);
  const rr = roomAt(level, rp, true);
  const leftExterior = !lr;
  const rightExterior = !rr;
  const finishFor = (r: Room | undefined, side: WallFinish | undefined, raw: MaterialRef | undefined): WallFinish =>
    mergeFinish(
      D.wallFinish,
      r?.wallMaterial !== undefined ? { paint: r.wallMaterial } : undefined,
      r?.walls,
      w.material !== undefined ? { paint: w.material } : undefined,
      w.finish,
      r ? w.finishes?.[r.id] : undefined,
      side,
      raw !== undefined ? { paint: raw } : undefined,
    );
  const lf = leftExterior ? null : finishFor(lr, w.leftFinish, w.left);
  const rf = rightExterior ? null : finishFor(rr, w.rightFinish, w.right);
  return {
    left: w.left ?? lf?.paint ?? D.facadeMaterial,
    right: w.right ?? rf?.paint ?? D.facadeMaterial,
    leftFinish: lf,
    rightFinish: rf,
    leftExterior,
    rightExterior,
    exterior: w.exterior ?? leftExterior !== rightExterior,
  };
}

export function wallThickness(w: Wall, home: Home, level: Level, D = resolveDefaults(home)): number {
  if (w.thickness !== undefined) return w.thickness;
  // Autodetekter yttervegg for tykkelse
  const f = wallFrame(w, 0);
  const mid: Vec2 = [(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2];
  const off = 0.2;
  const l = roomAt(level, [mid[0] + f.left[0] * off, mid[1] + f.left[1] * off], true);
  const r = roomAt(level, [mid[0] - f.left[0] * off, mid[1] - f.left[1] * off], true);
  return !l !== !r ? D.exteriorWallThickness : D.wallThickness;
}

/** Forlengelse ved hjørner slik at vegger møtes pent. */
function endExtensions(w: Wall, walls: Wall[], thick: Map<string, number>): [number, number] {
  const eps = 0.02;
  const ext = (p: Vec2) => {
    let e = 0;
    let neighbors = 0;
    let corner = 0;
    for (const o of walls) {
      if (o === w) continue;
      const from = Math.hypot(o.from[0] - p[0], o.from[1] - p[1]);
      const to = Math.hypot(o.to[0] - p[0], o.to[1] - p[1]);
      const gap = Math.min(from, to);
      if (gap >= eps) continue;
      neighbors++;
      const a = wallFrame(w, 0).dir;
      const b = wallFrame(o, 0).dir;
      const sin = Math.abs(a[0] * b[1] - a[1] * b[0]);
      if (sin <= 0.1) continue;
      const half = (thick.get(o.id) ?? 0.12) / 2;
      e = Math.max(e, half);
      // For like tykke vegger i en stump vinkel møtes yttersidene før en halv veggtykkelse.
      const sign = (p === w.from) === (from < to) ? 1 : -1;
      const cos = sign * (a[0] * b[0] + a[1] * b[1]);
      if (cos < 0 && gap < 1e-6 && thick.get(w.id) === thick.get(o.id)) {
        corner = half * sin / (1 - cos);
      }
    }
    return neighbors === 1 && corner > 0 ? corner : e;
  };
  return [ext(w.from), ext(w.to)];
}

export function openingDefaults(o: Opening, wallH: number) {
  const isWindow = o.type === "window";
  const isGlassWall = o.type === "glassWall";
  const sill = o.sill ?? (isWindow ? 0.8 : 0);
  let defaultHeight = 2.1;
  if (isWindow) defaultHeight = 1.4;
  else if (isGlassWall) defaultHeight = wallH;
  else if (o.type === "slidingDoor") defaultHeight = 2.3;
  const height = Math.min(o.height ?? defaultHeight, wallH - sill);
  return { sill, height, top: sill + height };
}

// ─── Hovedbygger ──────────────────────────────────────────────────────────────

export interface BuildOpts {
  /** Kutt vegger i denne høyden (plan-snitt). */
  cutHeight?: number;
  includeCeilings: boolean;
  includeRoof: boolean;
  includeWalls: boolean;
  includeOpenings: boolean;
  hideInteriorDoors?: boolean;
}

export function buildLevel(home: Home, level: Level, levelsAbove: Level[], opts: BuildOpts): ArchPiece[] {
  const D = resolveDefaults(home);
  const pieces: ArchPiece[] = [];
  const H = levelHeight(home, level);
  const E = level.elevation;
  const walls = level.walls ?? [];
  const thick = new Map(walls.map((w) => [w.id, wallThickness(w, home, level, D)]));

  // Gulv
  for (const room of level.rooms) {
    const holes = (level.voids ?? []).filter((v) => v.every((p) => pointInPolygon(p, room.polygon)));
    const shape = shapeFrom(room.polygon, holes);
    const depth = D.slabThickness;
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 });
    g.applyMatrix4(PLAN_TO_WORLD);
    g.translate(0, E - depth, 0);
    const top = room.floor ?? (room.outdoor ? D.outdoorFloorMaterial : D.floorMaterial);
    const mats: MaterialRef[] = [top, D.facadeMaterial, D.ceilingMaterial];
    pieces.push({
      key: `floor-${level.id}-${room.id}`,
      geometry: archUVs(regroupSlab(g), mats),
      material: mats,
      target: { kind: "room", level: level.id, id: room.id },
      role: "floor",
      castShadow: true,
    });
  }

  // Tak / himling
  if (opts.includeCeilings || opts.includeRoof) {
    const voidsAbove = levelsAbove[0]?.voids ?? [];
    for (const room of level.rooms) {
      if (room.outdoor || room.ceiling === false || level.roof === false) continue;
      const ch = room.ceilingHeight ?? H;
      const holes = voidsAbove.filter((v) => v.every((p) => pointInPolygon(p, room.polygon)));
      if (opts.includeCeilings) {
        const g = new THREE.ShapeGeometry(shapeFrom(room.polygon, holes), 16);
        // Samme plassering som gulvet, med forsiden vendt ned mot rommet.
        g.applyMatrix4(PLAN_TO_WORLD);
        const index = g.getIndex()!;
        for (let i = 0; i < index.count; i += 3) {
          const first = index.getX(i);
          index.setX(i, index.getX(i + 2));
          index.setX(i + 2, first);
        }
        g.translate(0, E + ch - 0.004, 0);
        g.computeVertexNormals();
        const mat = (room.ceiling as MaterialRef | undefined) ?? D.ceilingMaterial;
        pieces.push({
          key: `ceil-${level.id}-${room.id}`,
          geometry: archUVs(g, mat),
          material: mat,
          target: { kind: "room", level: level.id, id: room.id },
          role: "ceiling",
          castShadow: true,
        });
      }
      if (opts.includeRoof) {
        const ip = interiorPoint(room.polygon);
        const covered = levelsAbove.some((l) => l.rooms.some((r) => pointInPolygon(ip, r.polygon)));
        if (!covered) {
          const g = new THREE.ExtrudeGeometry(shapeFrom(room.polygon, holes), { depth: D.slabThickness, bevelEnabled: false });
          g.applyMatrix4(PLAN_TO_WORLD);
          g.translate(0, E + ch, 0);
          const roofMats: MaterialRef[] = ["roof-dark", D.facadeMaterial, D.ceilingMaterial];
          pieces.push({
            key: `roof-${level.id}-${room.id}`,
            geometry: archUVs(regroupSlab(g), roofMats),
            material: roofMats,
            target: { kind: "room", level: level.id, id: room.id },
            role: "roof",
            castShadow: true,
          });
        }
      }
    }
  }

  // Vegger
  if (opts.includeWalls) {
    for (const w of walls) {
      const t = thick.get(w.id)!;
      const sides = wallSides(home, level, w, D);
      const hasCover = level.roof !== false;
      const fullH = w.height ?? (sides.exterior && hasCover ? H + D.slabThickness : H);
      const cut = opts.cutHeight !== undefined ? Math.min(opts.cutHeight, fullH) : fullH;
      const f = wallFrame(w, E);
      const [e0, e1] = endExtensions(w, walls, thick);
      const reveal: MaterialRef = sides.leftExterior ? sides.right : sides.left;
      let capTop: MaterialRef = sides.exterior ? D.facadeMaterial : reveal;
      if (opts.cutHeight !== undefined && cut < fullH) capTop = D.cutColor;
      const endCap: MaterialRef = sides.exterior ? D.facadeMaterial : reveal;
      // grupper: 0/1 = åpningssider, 2 = topp, 3 = bunn, 4 = høyre, 5 = venstre, 6 = veggender (hjørner)
      const mats: MaterialRef[] = w.glass ? Array(7).fill("glass") : [reveal, reveal, capTop, reveal, sides.right, sides.left, endCap];

      // Intervaller langs veggen (s) med vertikale hull
      const ops = (w.openings ?? [])
        .map((o) => ({ o, ...openingDefaults(o, H), a: o.at - o.width / 2, b: o.at + o.width / 2 }))
        .sort((x, y) => x.a - y.a);
      const rects: [number, number, number, number][] = []; // s0, s1, y0, y1
      let s = -e0;
      for (const op of ops) {
        if (op.a > s) rects.push([s, op.a, 0, cut]);
        if (op.sill > 0) rects.push([op.a, op.b, 0, Math.min(op.sill, cut)]);
        if (op.top < cut) rects.push([op.a, op.b, op.top, cut]);
        s = Math.max(s, op.b);
      }
      if (f.L + e1 > s) rects.push([s, f.L + e1, 0, cut]);

      const geos: THREE.BufferGeometry[] = [];
      for (const [s0, s1, y0, y1] of rects) {
        if (s1 - s0 < 0.001 || y1 - y0 < 0.001) continue;
        const g = new THREE.BoxGeometry(s1 - s0, y1 - y0, t);
        g.translate((s0 + s1) / 2, (y0 + y1) / 2, 0);
        for (const grp of g.groups) {
          if (grp.materialIndex === 1 && s0 <= -e0 + 1e-6) grp.materialIndex = 6;
          if (grp.materialIndex === 0 && s1 >= f.L + e1 - 1e-6) grp.materialIndex = 6;
        }
        geos.push(g);
      }
      if (!geos.length) continue;
      const merged = mergeWithGroups(geos);
      merged.applyMatrix4(f.matrix);
      pieces.push({
        key: `wall-${level.id}-${w.id}`,
        geometry: archUVs(merged, mats),
        material: mats,
        target: { kind: "wall", level: level.id, id: w.id },
        role: "wall",
        castShadow: !w.glass,
      });

      // Finish per rom langs hver side (en vegg kan grense mot flere rom)
      if (!w.glass) {
        for (const sign of [1, -1] as const) {
          const intervals = sideIntervals(level, w, sign, t);
          intervals.forEach((iv, idx) => {
            const a = idx === 0 ? -e0 : iv.s0;
            const b = idx === intervals.length - 1 ? f.L + e1 : iv.s1;
            const clipped = rects
              .map(([r0, r1, y0, y1]) => [Math.max(r0, a), Math.min(r1, b), y0, y1] as [number, number, number, number])
              .filter(([r0, r1]) => r1 - r0 > 0.001);
            const side = sign > 0 ? "right" : "left";
            const finish: WallFinish = iv.room ? finishForRoom(home, w, iv.room, side, D) : { paint: (side === "left" ? w.left : w.right) ?? D.facadeMaterial };
            pieces.push(...buildFinish(level, w, finish, sign, t, H, cut, clipped, f.matrix, `${idx}`));
          });
        }
      }

      if (opts.includeOpenings) {
        for (const op of ops) pieces.push(...buildOpening(home, level, w, op.o, t, H, cut, f, D, sides, opts.hideInteriorDoors));
      }
    }
  }

  for (const r of level.railings ?? []) pieces.push(...buildRailing(level, r));
  return pieces;
}

/** Slå sammen box-geometrier og behold materialgrupper (0–6). */
function mergeWithGroups(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => g.index ? g.toNonIndexed() : g);
  const total = parts.reduce((n, g) => n + g.getAttribute("position").count, 0);
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const byGroup: { pos: number[]; nrm: number[] }[] = Array.from({ length: 7 }, () => ({ pos: [], nrm: [] }));
  for (const g of parts) {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    for (const grp of g.groups) {
      const bucket = byGroup[grp.materialIndex ?? 0];
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        bucket.pos.push(p.getX(i), p.getY(i), p.getZ(i));
        bucket.nrm.push(n.getX(i), n.getY(i), n.getZ(i));
      }
    }
  }
  const out = new THREE.BufferGeometry();
  let offset = 0;
  byGroup.forEach((b, mi) => {
    pos.set(b.pos, offset * 3);
    nrm.set(b.nrm, offset * 3);
    const count = b.pos.length / 3;
    if (count) out.addGroup(offset, count, mi);
    offset += count;
  });
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  return out;
}

// ─── Veggfinish: nedre sone, lister ────────────────────────────────────────────

function buildFinish(
  level: Level,
  w: Wall,
  finish: WallFinish,
  sign: 1 | -1,
  t: number,
  H: number,
  cut: number,
  rects: [number, number, number, number][],
  matrix: THREE.Matrix4,
  part = "0",
): ArchPiece[] {
  const out: ArchPiece[] = [];
  const target: TargetRef = { kind: "wall", level: level.id, id: w.id };
  const face = t / 2;
  const sideKey = `${sign > 0 ? "r" : "l"}${part}`;
  const push = (key: string, geos: THREE.BufferGeometry[], material: MaterialRef) => {
    if (!geos.length) return;
    const g = mergeWithGroups(geos);
    g.clearGroups();
    g.applyMatrix4(matrix);
    out.push({ key: `fin-${level.id}-${w.id}-${sideKey}-${key}`, geometry: archUVs(g, material), material, target, role: "wall", castShadow: false });
  };
  const slab = (s0: number, s1: number, y0: number, y1: number, depth: number, gap = 0) =>
    boxAt(s1 - s0, y1 - y0, depth, (s0 + s1) / 2, (y0 + y1) / 2, sign * (face + gap + depth / 2));

  // Hovedflate (maling/tapet) som tynt lag – gjør at hvert rom får sin egen veggflate
  if (finish.paint !== undefined) {
    push("paint", rects.map(([s0, s1, y0, y1]) => slab(s0, s1, y0, y1, 0.0015)), finish.paint);
  }

  const lower = finish.lower;
  if (lower && lower.height > 0) {
    const top = Math.min(lower.height, cut);
    const flat: THREE.BufferGeometry[] = [];
    const trim: THREE.BufferGeometry[] = [];
    for (const [s0, s1, y0, y1] of rects) {
      const a = Math.max(y0, 0);
      const b = Math.min(y1, top);
      if (b - a < 0.005 || s1 - s0 < 0.005) continue;
      flat.push(slab(s0, s1, a, b, 0.004));
      if (lower.style === "panel") {
        const bays = Math.max(1, Math.round((s1 - s0) / 0.6));
        const bw = (s1 - s0) / bays;
        for (let i = 0; i <= bays; i++) trim.push(slab(s0 + i * bw - 0.025, s0 + i * bw + 0.025, a, b, 0.012, 0.004));
        trim.push(slab(s0, s1, a + 0.1, a + 0.15, 0.012, 0.004));
        if (b - a > 0.3) trim.push(slab(s0, s1, b - 0.09, b - 0.04, 0.012, 0.004));
      }
      if (lower.rail !== false && b === top && top < cut && top < H - 0.05) trim.push(slab(s0, s1, top - 0.01, top + 0.035, 0.022));
    }
    push("lower", flat, lower.material);
    const railMat = typeof lower.rail === "string" || (lower.rail && typeof lower.rail === "object") ? (lower.rail as MaterialRef) : lower.material;
    push("trim", trim, railMat);
  }

  const sk = finish.skirting;
  if (sk) {
    const h = Math.min(sk.height ?? 0.07, cut);
    const geos = rects.filter(([, , y0]) => y0 <= 0.001).map(([s0, s1]) => slab(s0, s1, 0, h, 0.014));
    push("skirt", geos, sk.material ?? "trim-white");
  }

  const co = finish.cornice;
  if (co && cut >= H - 0.001) {
    const h = co.height ?? 0.08;
    const geos = rects.filter(([, , , y1]) => y1 >= H - 0.001).map(([s0, s1]) => slab(s0, s1, H - h, H, 0.035));
    push("cornice", geos, co.material ?? "trim-white");
  }
  return out;
}

// ─── Vinduer og dører ─────────────────────────────────────────────────────────

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001));
  g.translate(x, y, z);
  return g;
}

function mergeSimple(geos: THREE.BufferGeometry[], m: THREE.Matrix4): THREE.BufferGeometry {
  const g = mergeWithGroups(geos);
  g.clearGroups();
  g.applyMatrix4(m);
  return g;
}

function buildOpening(
  home: Home,
  level: Level,
  w: Wall,
  o: Opening,
  t: number,
  H: number,
  cut: number,
  f: WallFrame,
  D: HomeDefaultsResolved,
  sides: WallSides,
  hideInteriorDoors = false,
): ArchPiece[] {
  const out: ArchPiece[] = [];
  const { sill, height, top } = openingDefaults(o, H);
  const frameMat = o.frame ?? D.windowFrame;
  const target: TargetRef = { kind: "opening", level: level.id, id: o.id, parent: w.id };
  const a = o.at - o.width / 2;
  const b = o.at + o.width / 2;
  const hideLeaf = hideInteriorDoors && (o.doorUse ?? "interior") === "interior";
  const hinged = o.type === "door" || o.type === "doubleDoor";
  const fw = hinged ? 0.035 : 0.05;
  const fd = hinged ? t : Math.min(0.09, t * 0.6);
  // plassering i veggdybden: vinduer litt mot utsiden
  let extSign = 0;
  if (sides.rightExterior) extSign = 1;
  else if (sides.leftExterior) extSign = -1;
  let zc = 0;
  if (o.depthOffset !== undefined) zc = -o.depthOffset;
  else if (o.type === "window") zc = extSign * (t / 2 - fd / 2 - 0.03);
  const visibleTop = Math.min(top, cut);
  if (o.type === "opening" || visibleTop <= sill) return out;

  const frame: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const leaf: THREE.BufferGeometry[] = [];
  const W = o.width;
  const mid = o.at;
  const clipTop = top > cut;

  // Karm
  frame.push(boxAt(fw, visibleTop - sill, fd, a + fw / 2, (sill + visibleTop) / 2, zc));
  frame.push(boxAt(fw, visibleTop - sill, fd, b - fw / 2, (sill + visibleTop) / 2, zc));
  if (!clipTop) frame.push(boxAt(W - 2 * fw, fw, fd, mid, top - fw / 2, zc));
  if (hinged) {
    // Gerikt på begge veggflater og en lav terskel gjennom hele smyget.
    const trim = Math.min(0.055, W * 0.09);
    const h = visibleTop - sill;
    for (const sign of [-1, 1]) {
      const z = sign * (t / 2 + 0.008);
      frame.push(boxAt(trim, h, 0.016, a, sill + h / 2, z), boxAt(trim, h, 0.016, b, sill + h / 2, z));
      if (!clipTop) frame.push(boxAt(W + trim, trim, 0.016, mid, top + trim / 2, z));
    }
    out.push({
      key: `threshold-${level.id}-${o.id}`, target, role: "sill", castShadow: false,
      geometry: archUVs(mergeSimple([boxAt(W - 2 * fw, 0.012, t + 0.016, mid, sill + 0.006, 0)], f.matrix), "oak-light"),
      material: "oak-light",
    });
  }
  if (o.type === "window" || o.type === "glassWall") frame.push(boxAt(W, fw, fd, mid, sill + fw / 2, zc));

  const glassH0 = sill + (o.type === "window" || o.type === "glassWall" ? fw : 0.02);
  const glassH1 = Math.min(top - fw, cut);

  if (o.type === "window" || o.type === "glassWall") {
    let autoCols = W > 1.4 ? 2 : 1;
    if (o.type === "glassWall") autoCols = Math.max(1, Math.round(W / 1.2));
    const [cols, rows] = o.divisions ?? [autoCols, 1];
    for (let i = 1; i < cols; i++) frame.push(boxAt(0.04, glassH1 - glassH0, fd * 0.9, a + (W * i) / cols, (glassH0 + glassH1) / 2, zc));
    for (let j = 1; j < rows; j++) {
      const y = sill + (height * j) / rows;
      if (y < cut) frame.push(boxAt(W - 2 * fw, 0.04, fd * 0.9, mid, y, zc));
    }
    glass.push(boxAt(W - 2 * fw, glassH1 - glassH0, 0.012, mid, (glassH0 + glassH1) / 2, zc));
    // vinduskarm/-brett innvendig
    if (o.type === "window" && sill > 0.05 && sill < cut && extSign !== 0) {
      const inner = -extSign;
      const depth = t / 2 - (extSign * zc * -1 > 0 ? 0 : 0) + 0.04;
      out.push({
        key: `sill-${level.id}-${o.id}`,
        geometry: mergeSimple([boxAt(W + 0.06, 0.025, depth, mid, sill + 0.0125, inner * (t / 2 - depth / 2 + 0.04))], f.matrix),
        material: "white-matte",
        target,
        role: "sill",
        castShadow: true,
      });
    }
  } else if (!hideLeaf && o.type === "slidingDoor") {
    const half = (W - 2 * fw) / 2;
    for (const k of [0, 1]) {
      const cx = a + fw + half * (k + 0.5);
      const z = zc + (k === 0 ? -0.025 : 0.025);
      frame.push(boxAt(half, 0.06, 0.04, cx, glassH0 + 0.03, z));
      if (glassH1 < cut + 1e-6 && !clipTop) frame.push(boxAt(half, 0.06, 0.04, cx, glassH1 - 0.03, z));
      frame.push(boxAt(0.06, glassH1 - glassH0, 0.04, cx - half / 2 + 0.03, (glassH0 + glassH1) / 2, z));
      frame.push(boxAt(0.06, glassH1 - glassH0, 0.04, cx + half / 2 - 0.03, (glassH0 + glassH1) / 2, z));
      glass.push(boxAt(half - 0.1, glassH1 - glassH0 - 0.1, 0.01, cx, (glassH0 + glassH1) / 2, z));
    }
  } else if (!hideLeaf && hinged) {
    // Slagdører og dobbeltdører
    const leaves = o.type === "doubleDoor" ? 2 : 1;
    const lw = (W - 2 * fw) / leaves;
    const lh = Math.min(top - fw, cut) - sill - 0.019;
    const open = ((o.openAngle ?? 0) * Math.PI) / 180;
    // Lokal +Z er høyre side. Positiv Y-rotasjon sender +X mot −Z.
    const swingSign = o.swing === "right" ? -1 : 1;
    for (let k = 0; k < leaves; k++) {
      const hingeLeft = leaves === 2 ? k === 0 : (o.hinge ?? "left") === "left";
      const hx = hingeLeft ? a + fw + k * lw : a + fw + (k + 1) * lw;
      const style = o.doorStyle ?? "flush";
      const parts: THREE.BufferGeometry[] = [];
      const lx = hingeLeft ? lw / 2 : -lw / 2;
      const rot = new THREE.Matrix4().makeRotationY(swingSign * open * (hingeLeft ? 1 : -1));
      const pivotZ = hinged ? zc - swingSign * (t / 2 - 0.02) : zc;
      const place = new THREE.Matrix4().makeTranslation(hx, sill + 0.015, pivotZ).multiply(rot);
      if (style === "glass") {
        parts.push(boxAt(lw, 0.1, 0.04, lx, 0.05, 0), boxAt(lw, 0.1, 0.04, lx, lh - 0.05, 0));
        parts.push(boxAt(0.1, lh, 0.04, lx - lw / 2 + 0.05, lh / 2, 0), boxAt(0.1, lh, 0.04, lx + lw / 2 - 0.05, lh / 2, 0));
        const gg = boxAt(lw - 0.2, lh - 0.2, 0.01, lx, lh / 2, 0);
        gg.applyMatrix4(place);
        glass.push(gg);
      } else {
        parts.push(boxAt(lw, lh, 0.04, lx, lh / 2, 0));
        if (style === "panel") {
          for (const yy of [lh * 0.27, lh * 0.7]) parts.push(boxAt(lw * 0.62, lh * 0.34, 0.012, lx, yy, 0.024), boxAt(lw * 0.62, lh * 0.34, 0.012, lx, yy, -0.024));
        }
        if (style === "ribbed") {
          const n = Math.round(lw / 0.05);
          for (let r = 0; r < n; r++) parts.push(boxAt(0.02, lh - 0.04, 0.01, lx - lw / 2 + (r + 0.5) * (lw / n), lh / 2, 0.024));
        }
      }
      // håndtak
      const hxLocal = hingeLeft ? lw - 0.08 : -lw + 0.08;
      const handle = [boxAt(0.018, 0.018, 0.12, hxLocal, 1, 0)];
      for (const side of [-1, 1]) {
        handle.push(boxAt(0.045, 0.045, 0.008, hxLocal, 1, side * 0.024));
        handle.push(boxAt(0.12, 0.018, 0.018, hxLocal + (hingeLeft ? -0.05 : 0.05), 1, side * 0.06));
      }
      if (1.0 < cut) {
        const hg = mergeSimple(handle, f.matrix.clone().multiply(place));
        out.push({ key: `handle-${level.id}-${o.id}-${k}`, geometry: hg, material: "brushed-brass", target, role: "frame", castShadow: true });
      }
      for (const part of parts) leaf.push(part.applyMatrix4(place));
    }
  }

  if (frame.length) out.push({ key: `frame-${level.id}-${o.id}`, geometry: mergeSimple(frame, f.matrix), material: frameMat, target, role: "frame", castShadow: true });
  if (glass.length) {
    const gg = mergeWithGroups(glass);
    gg.clearGroups();
    gg.applyMatrix4(f.matrix);
    out.push({ key: `glass-${level.id}-${o.id}`, geometry: gg, material: "glass", target, role: "glass", castShadow: false });
  }
  if (leaf.length) {
    const lg = mergeSimple(leaf, f.matrix);
    const leafMat = o.leaf ?? D.doorMaterial;
    out.push({ key: `leaf-${level.id}-${o.id}`, geometry: archUVs(lg, leafMat), material: leafMat, target, role: "leaf", castShadow: true });
  }
  return out;
}

// ─── Rekkverk ────────────────────────────────────────────────────────────────

function buildRailing(level: Level, r: Railing): ArchPiece[] {
  const h = r.height ?? 1.1;
  const style = r.style ?? "glass";
  const E = level.elevation;
  const metal: MaterialRef = r.material ?? "black-metal";
  const solid: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const target: TargetRef = { kind: "railing", level: level.id, id: r.id };
  for (let i = 0; i < r.path.length - 1; i++) {
    const w: Wall = { id: "", from: r.path[i], to: r.path[i + 1] };
    const f = wallFrame(w, E);
    const L = f.L;
    const local: THREE.BufferGeometry[] = [];
    const localGlass: THREE.BufferGeometry[] = [];
    if (style === "solid") {
      local.push(boxAt(L, h, 0.12, L / 2, h / 2, 0));
    } else if (style === "planter") {
      local.push(boxAt(L, 0.6, 0.5, L / 2, 0.3, 0));
      localGlass.push(boxAt(L, h - 0.6, 0.012, L / 2, 0.6 + (h - 0.6) / 2, 0));
    } else {
      local.push(boxAt(L + 0.04, 0.04, 0.05, L / 2, h - 0.02, 0)); // håndløper
      const posts = Math.max(1, Math.ceil(L / 1.5));
      for (let k = 0; k <= posts; k++) local.push(boxAt(0.04, h, 0.04, (L * k) / posts, h / 2, 0));
      if (style === "glass") localGlass.push(boxAt(L, h - 0.1, 0.012, L / 2, (h - 0.1) / 2 + 0.03, 0));
      if (style === "bars") {
        const n = Math.floor(L / 0.11);
        for (let k = 1; k < n; k++) local.push(boxAt(0.015, h - 0.1, 0.015, (L * k) / n, (h - 0.1) / 2 + 0.05, 0));
        local.push(boxAt(L, 0.03, 0.03, L / 2, 0.06, 0));
      }
      if (style === "cable") for (let k = 1; k < 9; k++) local.push(boxAt(L, 0.006, 0.006, L / 2, (h * k) / 10, 0));
    }
    for (const g of local) solid.push(g.applyMatrix4(f.matrix));
    for (const g of localGlass) glass.push(g.applyMatrix4(f.matrix));
  }
  const out: ArchPiece[] = [];
  if (solid.length) {
    const g = mergeWithGroups(solid);
    g.clearGroups();
    const mat = style === "solid" || style === "planter" ? (r.material ?? "render-white") : metal;
    out.push({ key: `rail-${level.id}-${r.id}`, geometry: archUVs(g, mat), material: mat, target, role: "railing", castShadow: true });
  }
  if (glass.length) {
    const g = mergeWithGroups(glass);
    g.clearGroups();
    out.push({ key: `railg-${level.id}-${r.id}`, geometry: g, material: "glass", target, role: "glass", castShadow: false });
  }
  return out;
}

/** Bounding box for hele boligen (plan). */
export function homeBounds(home: Home) {
  const pts: Vec2[] = [];
  for (const l of home.levels) for (const r of l.rooms) pts.push(...r.polygon);
  if (!pts.length) pts.push([0, 0], [10, 10]);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const top = Math.max(...home.levels.map((l) => l.elevation + levelHeight(home, l)));
  const bottom = Math.min(...home.levels.map((l) => l.elevation));
  return { minX, minY, maxX, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY, top, bottom };
}
