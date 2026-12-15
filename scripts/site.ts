/**
 * Henter ekte nabolag (nabobygg, gater, parker/gårdsrom og trær) fra OpenStreetMap (Overpass)
 * ut fra boligens `home.location` og `home.northAngle`, og skriver `homes/<id>/site.ts`.
 *
 *   pnpm site _demo             → 140 m radius rundt _demo
 *   pnpm site _demo 180         → egendefinert radius i meter
 *   pnpm site --all             → alle boliger som har `home.location`
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { ContextBuilding, ContextTree, HomeVersion, Site, SiteRoad, SiteZone, Vec2 } from "../src/model/types";
import { bounds, pointInPolygon, polygonArea } from "../src/model/geometry";
import { homeBounds } from "../src/scene/architecture";
import { buildingInfo } from "../src/scene/Site";

const ROOT = path.resolve(import.meta.dirname, "..");
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://z.overpass-api.de/api/interpreter",
];

interface OsmNode {
  type: "node";
  id: number;
  lat: number;
  lon: number;
  tags?: Record<string, string>;
}

interface OsmWay {
  type: "way";
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: (OsmNode | OsmWay)[];
}

const r1 = (n: number) => Number(n.toFixed(1));

async function queryOsm(lat: number, lon: number, radius: number): Promise<OverpassResponse> {
  const dLat = radius / 111320;
  const dLon = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  const w = (lon - dLon).toFixed(6);
  const s = (lat - dLat).toFixed(6);
  const e = (lon + dLon).toFixed(6);
  const n = (lat + dLat).toFixed(6);

  // 1. Offisielt OSM map.json API (~0.4 s, ingen Overpass-kø for små bbox-er)
  try {
    const res = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${w},${s},${e},${n}`, {
      headers: { accept: "application/json", "user-agent": "boligdesign/1.0" },
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const text = await res.text();
      if (text.trim().startsWith("{")) return JSON.parse(text) as OverpassResponse;
    }
  } catch {
    /* fall tilbake til Overpass */
  }

  // 2. Fallback: Overpass API
  const bbox = `${s},${w},${n},${e}`;
  const q = `[out:json][timeout:20][bbox:${bbox}];
(
  way["building"];
  way["highway"];
  way["leisure"];
  way["landuse"];
  way["natural"];
  node["natural"="tree"];
);
(._;>;);
out body;`;
  let lastErr: unknown;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/json",
          "user-agent": "boligdesign/1.0",
        },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!text.trim().startsWith("{")) throw new Error("Ikke JSON fra Overpass");
      return JSON.parse(text) as OverpassResponse;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("OSM/Overpass svarte ikke");
}

function estimateBuildingHeight(tags: Record<string, string>): number {
  const rawH = tags.height ?? tags["building:height"];
  if (rawH) {
    const m = rawH.match(/[\d.]+/);
    if (m) {
      const n = Number(m[0]);
      if (Number.isFinite(n) && n >= 2 && n <= 120) return r1(n);
    }
  }
  const lv = Number(tags["building:levels"]);
  if (Number.isFinite(lv) && lv >= 1 && lv <= 40) return r1(lv * 3.1 + 0.8);
  const b = tags.building ?? "";
  if (/garage|shed|kiosk|roof|carport|hut/i.test(b)) return 3.2;
  if (/house|detached|semidetached|terrace/i.test(b)) return 7.5;
  return 13.5;
}

function buildingMaterial(tags: Record<string, string>, id: number): string {
  const c = (tags["building:colour"] ?? "").toLowerCase();
  const mat = (tags["building:material"] ?? "").toLowerCase();
  if (mat.includes("brick") || /red|terracotta|brown/.test(c)) return "facade-apartment-brick";
  if (mat.includes("wood")) return "cladding-natural";
  if (/yellow|ochre|beige|cream|sand/.test(c)) return "#d8cbb4";
  const palette = ["#d2cbc0", "#c9c2b8", "#cfc6b6", "#c6c4be", "#d5cec2"];
  return palette[Math.abs(id) % palette.length];
}

function roadStyle(hw: string): { width: number; material: string } {
  if (/^(primary|secondary)$/.test(hw)) return { width: 9.5, material: "#4b4e54" };
  if (/^(tertiary|residential|unclassified)$/.test(hw)) return { width: 6.5, material: "#55585e" };
  if (/^(living_street|service)$/.test(hw)) return { width: 4.2, material: "#686a70" };
  if (/^(pedestrian)$/.test(hw)) return { width: 4.0, material: "#9f9b92" };
  return { width: 2.2, material: "#aba69c" };
}

function zoneMaterial(tags: Record<string, string>): { material: string; elevation: number } | null {
  if (tags.natural === "water") return { material: "#7ea8be", elevation: 0.01 };
  if (tags.leisure === "playground" || tags.leisure === "pitch") return { material: "#b8aa90", elevation: 0.015 };
  if (tags.landuse === "courtyard") return { material: "#b5b0a6", elevation: 0.01 };
  if (tags.leisure || tags.landuse || tags.natural) return { material: "#7b9167", elevation: 0 };
  return null;
}

function boxesOverlap(a: { minX: number; maxX: number; minY: number; maxY: number }, b: { minX: number; maxX: number; minY: number; maxY: number }) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

async function importHomeSite(homeId: string, radius: number) {
  const vdir = path.join(ROOT, "homes", homeId, "versions");
  if (!fs.existsSync(vdir)) throw new Error(`Fant ikke ${vdir}`);
  const vfiles = fs.readdirSync(vdir).filter((f) => f.endsWith(".ts")).sort((a, b) => a.localeCompare(b, "nb", { numeric: true }));
  if (!vfiles.length) throw new Error(`Ingen versjoner i ${homeId}`);
  const latestFile = vfiles[vfiles.length - 1];
  const version = (await import(pathToFileURL(path.join(vdir, latestFile)).href)).default as HomeVersion;
  const home = version.home;
  const loc = home.location;
  if (!loc) {
    console.log(`⏭  ${homeId}: mangler home.location (hopper over)`);
    return;
  }
  const northAngle = home.northAngle ?? 0;
  const hb = homeBounds(home);
  const bi = buildingInfo(home);
  const hostBox = bi
    ? { minX: bi.bbox.minX - 1.5, maxX: bi.bbox.maxX + 1.5, minY: bi.bbox.minY - 1.5, maxY: bi.bbox.maxY + 1.5 }
    : { minX: hb.minX - 1.5, maxX: hb.maxX + 1.5, minY: hb.minY - 1.5, maxY: hb.maxY + 1.5 };

  console.log(`🌍 ${homeId}: henter OSM (${radius} m rundt ${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)}, nord=${northAngle}°) …`);
  const data = await queryOsm(loc.lat, loc.lon, radius);

  const nodes = new Map<number, OsmNode>();
  const ways: OsmWay[] = [];
  const treeNodes: OsmNode[] = [];
  for (const el of data.elements) {
    if (el.type === "node") {
      nodes.set(el.id, el);
      if (el.tags?.natural === "tree") treeNodes.push(el);
    } else if (el.type === "way") {
      ways.push(el);
    }
  }

  const rad = (northAngle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * Math.cos((loc.lat * Math.PI) / 180);

  const project = (lat: number, lon: number): Vec2 => {
    const east = (lon - loc.lon) * mPerDegLon;
    const north = (lat - loc.lat) * mPerDegLat;
    const px = hb.cx + (east * cos - north * sin);
    const py = hb.cy + (north * cos + east * sin);
    return [r1(px), r1(py)];
  };

  const wayPoints = (w: OsmWay): Vec2[] => {
    const out: Vec2[] = [];
    for (const id of w.nodes) {
      const n = nodes.get(id);
      if (!n) continue;
      const p = project(n.lat, n.lon);
      const prev = out[out.length - 1];
      if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 0.4) out.push(p);
    }
    return out;
  };

  const buildings: ContextBuilding[] = [];
  const roads: SiteRoad[] = [];
  const zones: SiteZone[] = [];

  for (const w of ways) {
    const tags = w.tags ?? {};
    const pts = wayPoints(w);
    if (tags.building) {
      if (pts.length < 3) continue;
      if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
      if (pts.length < 3 || Math.abs(polygonArea(pts)) < 6) continue;
      const bb = bounds(pts);
      // Hopp over selve vertbygget (som allerede er modellert i home.building / nivåene)
      if (pointInPolygon([hb.cx, hb.cy], pts) || boxesOverlap(bb, hostBox)) continue;
      buildings.push({
        id: `osm-b-${w.id}`,
        polygon: pts,
        height: estimateBuildingHeight(tags),
        material: buildingMaterial(tags, w.id),
      });
      continue;
    }
    if (tags.highway && /^(primary|secondary|tertiary|residential|living_street|unclassified|service|pedestrian|footway|cycleway|path|steps)$/.test(tags.highway)) {
      if (pts.length < 2) continue;
      const st = roadStyle(tags.highway);
      roads.push({ id: `osm-r-${w.id}`, path: pts, width: st.width, material: st.material });
      continue;
    }
    const zm = zoneMaterial(tags);
    if (zm && pts.length >= 3) {
      if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
      if (pts.length >= 3 && Math.abs(polygonArea(pts)) >= 12) {
        zones.push({ id: `osm-z-${w.id}`, polygon: pts, material: zm.material, elevation: zm.elevation });
      }
    }
  }

  const trees: ContextTree[] = [];
  for (const tn of treeNodes) {
    const at = project(tn.lat, tn.lon);
    if (at[0] >= hostBox.minX && at[0] <= hostBox.maxX && at[1] >= hostBox.minY && at[1] <= hostBox.maxY) continue;
    const h = Number(tn.tags?.height) || (8 + (tn.id % 5));
    const leaf = (tn.tags?.leaf_type ?? "").toLowerCase();
    let species: ContextTree["species"] = "maple";
    if (leaf === "needleleaved") species = "spruce";
    else if (tn.id % 3 === 0) species = "birch";
    trees.push({ at, height: r1(Math.min(18, Math.max(4, h))), species });
  }

  const site: Site = {
    ground: "#b8b4ab",
    groundSize: Math.max(300, radius * 2.4),
    zones,
    roads,
    buildings,
    trees,
  };

  const outPath = path.join(ROOT, "homes", homeId, "site.ts");
  const content = `// Auto-generert fra OpenStreetMap (Overpass) med \`pnpm site ${homeId} ${radius}\`
// Koordinater: ${loc.lat.toFixed(6)}, ${loc.lon.toFixed(6)} · northAngle=${northAngle}° · © OpenStreetMap contributors
import type { Site } from "../../src/model/types";

const site: Site = ${JSON.stringify(site, null, 2)};

export default site;
`;
  fs.writeFileSync(outPath, content);
  console.log(`✓ ${homeId}/site.ts: ${buildings.length} bygg, ${roads.length} veier, ${zones.length} soner, ${trees.length} trær`);
}

const [arg1, arg2] = process.argv.slice(2);
if (!arg1) {
  console.log("Bruk: pnpm site <boligId> [radius]  eller  pnpm site --all [radius]");
  process.exit(1);
}
const radius = Number(arg2 ?? 140);
const homesDir = path.join(ROOT, "homes");
const targets =
  arg1 === "--all"
    ? fs.readdirSync(homesDir).filter((d) => fs.statSync(path.join(homesDir, d)).isDirectory() && !d.startsWith("_"))
    : [arg1];

for (let i = 0; i < targets.length; i++) {
  if (i > 0) await new Promise((r) => setTimeout(r, 1500));
  await importHomeSite(targets[i], radius);
}
