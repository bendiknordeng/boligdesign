/**
 * Validerer alle boliger (eller én): `pnpm check` / `pnpm check _demo` / `pnpm check _demo v2`.
 * Sjekker id-er, åpninger i vegger, ukjente props/materialer, plassering i rom,
 * og lister ÅPNE annotasjoner fra appen (det brukeren har bedt om).
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import type { Annotation, HomeVersion, Level, MaterialRef, Vec2, WallFinish } from "../src/model/types";
import type { Part, PropDef } from "../src/props/engine";
import { MATERIALS } from "../src/materials/library";
import { PAINTS } from "../src/materials/paints";
import { deg, pointInPolygon, polygonArea, len2 } from "../src/model/geometry";
import { placeItem } from "../src/model/placement";
import { levelHeight, openingDefaults, resolveDefaults, wallFrame, wallThickness } from "../src/scene/architecture";

const ROOT = path.resolve(import.meta.dirname, "..");
const [onlyHome, onlyVersion] = process.argv.slice(2);

const props = new Map<string, PropDef>();
for (const f of fs.readdirSync(path.join(ROOT, "src/props/library")).filter((f) => f.endsWith(".ts"))) {
  const m = await import(pathToFileURL(path.join(ROOT, "src/props/library", f)).href);
  for (const d of (m.default ?? []) as PropDef[]) props.set(d.id, d);
}

let errors = 0;
let warnings = 0;
const err = (where: string, msg: string) => {
  errors++;
  console.log(`  ✗ ${where}: ${msg}`);
};
const warn = (where: string, msg: string) => {
  warnings++;
  console.log(`  ⚠ ${where}: ${msg}`);
};

const knownMat = (m: MaterialRef | undefined) => {
  if (m === undefined || typeof m !== "string") return true;
  if (m.startsWith("#") || m.startsWith("rgb")) return true;
  return m in MATERIALS || m in PAINTS;
};
const assetExists = (url: string) => {
  if (/^https?:\/\//.test(url)) return true;
  const rel = url.replace(/^\/+/, "");
  return fs.existsSync(path.join(ROOT, rel)) || fs.existsSync(path.join(ROOT, "public", rel));
};

const checkMat = (where: string, m: MaterialRef | undefined) => {
  if (!knownMat(m)) err(where, `ukjent materiale "${m}"`);
  if (m && typeof m === "object") {
    if (m.base && !knownMat(m.base)) err(where, `ukjent base-materiale "${m.base}"`);
    if (m.video && !assetExists(m.video)) err(where, `fant ikke videofil "${m.video}"`);
    if (m.image && !assetExists(m.image)) err(where, `fant ikke bildefil "${m.image}"`);
  }
};

const SKIP_COLLISION_CATS = new Set(["textiles", "lighting", "decor", "structure"]);
const isTuckSeat = (id: string) => /chair|stool|bench|ottoman|pouf|stol|krakk|puff/i.test(id);
const isTuckSurface = (id: string) => /table|desk|island|vanity|kitchen|counter|bar|bord|halvoy|kjokken|pult/i.test(id);

function partMatrix(p: Part): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3(...(p.at ?? [0, 0, 0]));
  const r = p.rot ?? [0, 0, 0];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(r[0]), deg(r[1]), deg(r[2])));
  const sc = p.scale === undefined ? [1, 1, 1] : typeof p.scale === "number" ? [p.scale, p.scale, p.scale] : p.scale;
  return m.compose(pos, q, new THREE.Vector3(sc[0], sc[1], sc[2]));
}

function localPartBox(p: Part): THREE.Box3 | null {
  if (p.t === "box") {
    const [w, h, d] = p.size;
    return new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2));
  }
  if (p.t === "cyl") {
    const r = Math.max(p.rTop, p.rBottom);
    return new THREE.Box3(new THREE.Vector3(-r, 0, -r), new THREE.Vector3(r, p.h, r));
  }
  if (p.t === "sphere") {
    return new THREE.Box3(new THREE.Vector3(-p.r, -p.r, -p.r), new THREE.Vector3(p.r, p.r, p.r));
  }
  if (p.t === "extrude" && p.shape.length) {
    const xs = p.shape.map((v) => v[0]);
    const ys = p.shape.map((v) => v[1]);
    return new THREE.Box3(
      new THREE.Vector3(Math.min(...xs), Math.min(...ys), -p.depth / 2),
      new THREE.Vector3(Math.max(...xs), Math.max(...ys), p.depth / 2),
    );
  }
  if (p.t === "lathe" && p.profile.length) {
    const r = Math.max(...p.profile.map((v) => Math.abs(v[0])));
    const ys = p.profile.map((v) => v[1]);
    return new THREE.Box3(new THREE.Vector3(-r, Math.min(...ys), -r), new THREE.Vector3(r, Math.max(...ys), r));
  }
  return null;
}

/** Samle eksakte del-bokser (unngår falske treff i hulrommet på L-sofa / L-kjøkken). */
function collectPartBoxes(parts: Part[], parent = new THREE.Matrix4(), out: { box: THREE.Box3; mat: THREE.Matrix4 }[] = []) {
  for (const p of parts) {
    if (!p) continue;
    const m = parent.clone().multiply(partMatrix(p));
    if (p.t === "group") {
      collectPartBoxes(p.children, m, out);
      continue;
    }
    const lb = localPartBox(p);
    if (lb) out.push({ box: lb, mat: m });
  }
  return out;
}

/** Eksakt snitt-areal mellom to konvekse 2D-polygoner (Sutherland-Hodgman). */
function clipConvex(subject: Vec2[], clip: Vec2[]): Vec2[] {
  let out = subject;
  const ccw = polygonArea(clip) >= 0;
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const inside = (p: Vec2) => {
      const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      return ccw ? c >= -1e-9 : c <= 1e-9;
    };
    const intersect = (p: Vec2, q: Vec2): Vec2 => {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const denom = dx * ey - dy * ex;
      if (Math.abs(denom) < 1e-12) return p;
      const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / denom;
      return [p[0] + t * dx, p[1] + t * dy];
    };
    const next: Vec2[] = [];
    for (let j = 0; j < out.length; j++) {
      const prev = out[(j + out.length - 1) % out.length];
      const cur = out[j];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) next.push(intersect(prev, cur));
        next.push(cur);
      } else if (prevIn) {
        next.push(intersect(prev, cur));
      }
    }
    out = next;
  }
  return out;
}

/** Netto gulvareal (innvendige rom minus veggflater som stikker inn i rommene). */
function netIndoorArea(home: HomeVersion["home"], level: Level): number {
  const indoorRooms = level.rooms.filter((r) => !r.outdoor);
  const gross = indoorRooms.reduce((a, r) => a + Math.abs(polygonArea(r.polygon)), 0);
  let wallOverlap = 0;
  for (const w of level.walls ?? []) {
    const f = wallFrame(w, 0);
    if (f.L < 0.01) continue;
    const t = wallThickness(w, home, level);
    const stepsL = Math.max(4, Math.ceil(f.L / 0.25));
    const offsets = [-0.375, -0.125, 0.125, 0.375];
    let hits = 0;
    for (let i = 0; i < stepsL; i++) {
      const s = ((i + 0.5) / stepsL) * f.L;
      const bx = w.from[0] + f.dir[0] * s;
      const by = w.from[1] + f.dir[1] * s;
      for (const k of offsets) {
        const pt: Vec2 = [bx + f.left[0] * (k * t), by + f.left[1] * (k * t)];
        if (indoorRooms.some((r) => pointInPolygon(pt, r.polygon))) hits++;
      }
    }
    wallOverlap += (hits / (stepsL * offsets.length)) * f.L * t;
  }
  return Math.max(0, gross - wallOverlap);
}

interface PartPoly {
  poly: Vec2[];
  area: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  zMin: number;
  zMax: number;
}

interface Footprint {
  id: string;
  prop: string;
  parts: PartPoly[];
  totalArea: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  zMin: number;
  zMax: number;
}
const checkFinish = (where: string, f: WallFinish | undefined) => {
  if (!f) return;
  checkMat(`${where}.paint`, f.paint);
  if (f.lower) checkMat(`${where}.lower`, f.lower.material);
  if (f.skirting) checkMat(`${where}.skirting`, f.skirting.material);
  if (f.cornice) checkMat(`${where}.cornice`, f.cornice.material);
};

function checkLevel(home: HomeVersion["home"], l: Level, homeProps: Map<string, PropDef>) {
  const L = `etasje ${l.id}`;
  const ids = new Set<string>();
  const uniq = (kind: string, id: string) => {
    if (ids.has(id)) err(L, `duplisert id "${id}" (${kind})`);
    ids.add(id);
  };
  for (const r of l.rooms) {
    uniq("rom", r.id);
    if (r.polygon.length < 3 || Math.abs(polygonArea(r.polygon)) < 0.1) err(`${L}/rom ${r.id}`, "ugyldig polygon");
    checkMat(`${L}/rom ${r.id}.floor`, r.floor);
    if (r.ceiling !== false) checkMat(`${L}/rom ${r.id}.ceiling`, r.ceiling);
    checkMat(`${L}/rom ${r.id}.wallMaterial`, r.wallMaterial);
    checkFinish(`${L}/rom ${r.id}.walls`, r.walls);
  }
  const H = levelHeight(home, l);
  for (const w of l.walls ?? []) {
    uniq("vegg", w.id);
    const W = `${L}/vegg ${w.id}`;
    const len = len2(w.from, w.to);
    if (len < 0.05) err(W, "veggen har null lengde");
    for (const m of [w.material, w.left, w.right]) checkMat(W, m);
    checkFinish(`${W}.finish`, w.finish);
    checkFinish(`${W}.leftFinish`, w.leftFinish);
    checkFinish(`${W}.rightFinish`, w.rightFinish);
    for (const [room, f] of Object.entries(w.finishes ?? {})) {
      if (!l.rooms.some((r) => r.id === room)) err(W, `finishes refererer ukjent rom "${room}"`);
      checkFinish(`${W}.finishes.${room}`, f);
    }
    const ops = [...(w.openings ?? [])].sort((a, b) => a.at - b.at);
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i];
      uniq("åpning", o.id);
      const O = `${W}/åpning ${o.id}`;
      if (o.at - o.width / 2 < -0.001 || o.at + o.width / 2 > len + 0.001) err(O, `går utenfor veggen (vegg ${len.toFixed(2)} m, åpning ${(o.at - o.width / 2).toFixed(2)}–${(o.at + o.width / 2).toFixed(2)})`);
      const d = openingDefaults(o, H);
      if ((o.sill ?? 0) + (o.height ?? 0) > H + 0.001) warn(O, `høyere enn takhøyden (${H} m) – kuttes`);
      if (d.height <= 0) err(O, "ingen høyde");
      if (i > 0) {
        const p = ops[i - 1];
        if (p.at + p.width / 2 > o.at - o.width / 2 + 0.001) err(O, `overlapper med ${p.id}`);
      }
      checkMat(`${O}.frame`, o.frame);
      checkMat(`${O}.leaf`, o.leaf);
    }
  }
  const footprints: Footprint[] = [];
  for (const it of l.items ?? []) {
    uniq("item", it.id);
    const I = `${L}/item ${it.id}`;
    const def = homeProps.get(it.prop) ?? props.get(it.prop);
    if (!def) {
      err(I, `ukjent prop "${it.prop}"`);
      continue;
    }
    for (const k of Object.keys(it.params ?? {})) if (!(k in def.params)) warn(I, `parameter "${k}" finnes ikke på "${it.prop}" (gyldige: ${Object.keys(def.params).join(", ")})`);
    if (it.prop === "model") {
      const src = typeof it.params?.src === "string" ? it.params.src.trim() : "";
      if (!src) err(I, 'model-prop mangler `params.src` (sti til .glb/.gltf)');
      else if (!assetExists(src)) err(I, `fant ikke 3D-modell "${src}"`);
    }
    if (it.mount) {
      const wall = (l.walls ?? []).find((w) => w.id === it.mount!.wall);
      if (!wall) err(I, `mount: ukjent vegg "${it.mount.wall}"`);
      else {
        const wLen = len2(wall.from, wall.to);
        if (it.mount.at < -0.001 || it.mount.at > wLen + 0.001) {
          err(I, `mount: at=${it.mount.at} er utenfor vegg "${wall.id}" (lengde ${wLen.toFixed(2)} m)`);
        }
        if (it.mount.room && !l.rooms.some((r) => r.id === it.mount!.room)) {
          err(I, `mount: ukjent rom "${it.mount.room}"`);
        }
        if (!/curtain|blind/i.test(it.prop)) {
          for (const o of wall.openings ?? []) {
            if (it.mount.at >= o.at - o.width / 2 && it.mount.at <= o.at + o.width / 2) {
              const d = openingDefaults(o, H);
              const h = it.mount.center ?? it.mount.height ?? 0.5;
              if (h >= d.sill - 0.05 && h <= d.sill + d.height + 0.05) {
                warn(I, `mount: står midt i åpning "${o.id}" (${o.type}) på vegg "${wall.id}"`);
              }
            }
          }
        }
        const pl = placeItem(home, l, it);
        if (!l.rooms.some((r) => pointInPolygon(pl.at, r.polygon))) {
          warn(I, `mount: havner utenfor alle rom (sjekk mount.room / side)`);
        }
      }
    } else if (!it.at) err(I, "mangler `at` (eller `mount`)");
    else if (!l.rooms.some((r) => pointInPolygon(it.at!, r.polygon))) warn(I, `står utenfor alle rom (${it.at.join(", ")})`);
    if ("rise" in def.params) {
      const slab = resolveDefaults(home).slabThickness;
      const upper = home.levels.find((u) => u.id !== l.id && Math.abs(u.elevation - (l.elevation + H + slab)) < 0.35);
      if (upper && !(upper.voids ?? []).length) {
        warn(I, `trapp uten trappeåpning (voids) i etasje "${upper.id}" over`);
      }
    }
    if (!SKIP_COLLISION_CATS.has(def.category) && it.prop !== "model") {
      const pl = placeItem(home, l, it);
      let rawParts: { box: THREE.Box3; mat: THREE.Matrix4 }[] = [];
      try {
        const merged = { ...def.params, ...(it.params ?? {}) };
        rawParts = collectPartBoxes(def.build(merged as never));
      } catch {
        rawParts = [];
      }
      if (rawParts.length) {
        const overall = new THREE.Box3();
        for (const rp of rawParts) overall.union(rp.box.clone().applyMatrix4(rp.mat));
        const s = it.scale ?? 1;
        let elev = pl.elevation;
        const at: Vec2 = [pl.at[0], pl.at[1]];
        const rad = deg(pl.facing);
        if (it.mount) {
          if (pl.center !== undefined) elev = pl.center - ((overall.max.y + overall.min.y) / 2) * s;
          const back = -overall.min.z * s;
          at[0] += Math.sin(rad) * back;
          at[1] += -Math.cos(rad) * back;
        }
        const itemMat = new THREE.Matrix4().compose(
          new THREE.Vector3(at[0], elev, -at[1]),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad),
          new THREE.Vector3(s, s, s),
        );
        const polys: PartPoly[] = [];
        for (const rp of rawParts) {
          const worldMat = itemMat.clone().multiply(rp.mat);
          const { min, max } = rp.box;
          const corners3 = [
            new THREE.Vector3(min.x, min.y, min.z),
            new THREE.Vector3(max.x, min.y, min.z),
            new THREE.Vector3(max.x, min.y, max.z),
            new THREE.Vector3(min.x, min.y, max.z),
            new THREE.Vector3(min.x, max.y, min.z),
            new THREE.Vector3(max.x, max.y, min.z),
            new THREE.Vector3(max.x, max.y, max.z),
            new THREE.Vector3(min.x, max.y, max.z),
          ].map((v) => v.applyMatrix4(worldMat));
          const ys = corners3.map((v) => v.y);
          const zMin = Math.min(...ys);
          const zMax = Math.max(...ys);
          if (zMax - zMin < 0.08 || zMin > 1.2) continue;
          // 4 bunnhjørner projisert til plan (x, -z)
          const poly: Vec2[] = corners3.slice(0, 4).map((v) => [v.x, -v.z]);
          const area = Math.abs(polygonArea(poly));
          if (area < 0.04) continue;
          const pxs = poly.map((p) => p[0]);
          const pys = poly.map((p) => p[1]);
          polys.push({
            poly,
            area,
            minX: Math.min(...pxs),
            maxX: Math.max(...pxs),
            minY: Math.min(...pys),
            maxY: Math.max(...pys),
            zMin,
            zMax,
          });
        }
        const zMin = elev + overall.min.y * s;
        const zMax = elev + overall.max.y * s;
        if (polys.length && zMin <= 0.35 && zMax - zMin >= 0.08) {
          const totalArea = polys.reduce((acc, p) => Math.max(acc, p.area), 0);
          footprints.push({
            id: it.id,
            prop: it.prop,
            parts: polys,
            totalArea,
            minX: Math.min(...polys.map((p) => p.minX)),
            maxX: Math.max(...polys.map((p) => p.maxX)),
            minY: Math.min(...polys.map((p) => p.minY)),
            maxY: Math.max(...polys.map((p) => p.maxY)),
            zMin,
            zMax,
          });
        }
      }
    }
  }
  for (let i = 0; i < footprints.length; i++) {
    const a = footprints[i];
    for (let j = i + 1; j < footprints.length; j++) {
      const b = footprints[j];
      if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY) continue;
      if (a.zMin >= b.zMax - 0.05 || b.zMin >= a.zMax - 0.05) continue;
      if ((isTuckSeat(a.prop) && isTuckSurface(b.prop)) || (isTuckSeat(b.prop) && isTuckSurface(a.prop))) continue;
      let maxPartOverlap = 0;
      for (const pa of a.parts) {
        for (const pb of b.parts) {
          if (pa.maxX <= pb.minX || pb.maxX <= pa.minX || pa.maxY <= pb.minY || pb.maxY <= pa.minY) continue;
          if (pa.zMin >= pb.zMax - 0.05 || pb.zMin >= pa.zMax - 0.05) continue;
          const clipped = clipConvex(pa.poly, pb.poly);
          if (clipped.length < 3) continue;
          const area = Math.abs(polygonArea(clipped));
          if (area > maxPartOverlap) maxPartOverlap = area;
        }
      }
      const ratio = maxPartOverlap / Math.min(a.totalArea, b.totalArea);
      if (maxPartOverlap > 0.08 && ratio > 0.15) {
        warn(`${L}/kollisjon`, `"${a.id}" (${a.prop}) og "${b.id}" (${b.prop}) overlapper ${maxPartOverlap.toFixed(2)} m²`);
      }
    }
  }
  for (const r of l.railings ?? []) uniq("rekkverk", r.id);
}

const homesDir = path.join(ROOT, "homes");
for (const homeId of fs.readdirSync(homesDir).filter((d) => fs.statSync(path.join(homesDir, d)).isDirectory())) {
  if (onlyHome && homeId !== onlyHome) continue;
  const vdir = path.join(homesDir, homeId, "versions");
  if (!fs.existsSync(vdir)) continue;
  const homeProps = new Map<string, PropDef>();
  const hp = path.join(homesDir, homeId, "props.ts");
  if (fs.existsSync(hp)) for (const d of ((await import(pathToFileURL(hp).href)).default ?? []) as PropDef[]) homeProps.set(d.id, d);
  console.log(`\n🏠 ${homeId}`);
  for (const f of fs.readdirSync(vdir).filter((f) => f.endsWith(".ts")).sort((a, b) => a.localeCompare(b, "nb", { numeric: true }))) {
    const vid = f.replace(/\.ts$/, "");
    if (onlyVersion && vid !== onlyVersion) continue;
    const before = errors + warnings;
    let v: HomeVersion;
    try {
      v = (await import(pathToFileURL(path.join(vdir, f)).href)).default;
    } catch (e) {
      err(vid, `kunne ikke lastes: ${(e as Error).message}`);
      continue;
    }
    const levelIds = new Set(v.home.levels.map((l) => l.id));
    for (const l of v.home.levels) checkLevel(v.home, l, homeProps);
    for (const vp of v.home.viewpoints ?? []) if (!levelIds.has(vp.level)) err(`${vid}/viewpoint ${vp.id}`, `ukjent etasje "${vp.level}"`);
    const indoor = v.home.levels.flatMap((l) => l.rooms.filter((r) => !r.outdoor)).reduce((a, r) => a + Math.abs(polygonArea(r.polygon)), 0);
    const net = v.home.levels.reduce((a, l) => a + netIndoorArea(v.home, l), 0);
    const items = v.home.levels.reduce((a, l) => a + (l.items?.length ?? 0), 0);
    const ok = errors + warnings === before;
    console.log(`  ${ok ? "✓" : "•"} ${vid} – ${v.name} (${indoor.toFixed(1)} m² inne / ${net.toFixed(1)} m² netto gulv, ${items} objekter)`);
  }
  const af = path.join(homesDir, homeId, "annotations.json");
  if (fs.existsSync(af)) {
    const list = JSON.parse(fs.readFileSync(af, "utf8")) as Annotation[];
    const open = list.filter((a) => a.status === "open");
    if (open.length) {
      console.log(`  📌 ${open.length} åpne annotasjoner:`);
      for (const a of open) console.log(`     [${a.id}] ${a.version} · ${a.target.kind} ${a.target.parent ? a.target.parent + "/" : ""}${a.target.id}${a.target.level ? ` (etasje ${a.target.level})` : ""}: «${a.text}»`);
    }
  }
}
console.log(`\n${errors} feil, ${warnings} advarsler`);
process.exit(errors ? 1 : 0);
