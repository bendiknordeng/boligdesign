/**
 * Henter nærliggende hotspots (dagligvare, kollektiv, kafé, park, barnehage/skole, apotek)
 * fra OpenStreetMap (Overpass API) rundt boligens koordinater, med 24t cache i localStorage.
 */

export type PoiCategory = "grocery" | "transit" | "food" | "park" | "family" | "health";

export interface Poi {
  id: string;
  name: string;
  sublabel: string;
  category: PoiCategory;
  lat: number;
  lon: number;
  /** Luftlinje i meter. */
  distance: number;
  /** Estimert gangtid i minutter (~1.25 × luftlinje / 75 m/min). */
  walkMin: number;
}

export const POI_CATEGORIES: { id: PoiCategory; label: string; color: string }[] = [
  { id: "grocery", label: "Dagligvare", color: "#15803d" },
  { id: "transit", label: "Kollektiv", color: "#1d4ed8" },
  { id: "food", label: "Kafé & mat", color: "#b45309" },
  { id: "park", label: "Park & trening", color: "#047857" },
  { id: "family", label: "Skole & barnehage", color: "#7e22ce" },
  { id: "health", label: "Apotek & helse", color: "#be123c" },
];

export const POI_COLOR: Record<PoiCategory, string> = Object.fromEntries(
  POI_CATEGORIES.map((c) => [c.id, c.color]),
) as Record<PoiCategory, string>;

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://z.overpass-api.de/api/interpreter",
];
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function metersBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dy = (lat2 - lat1) * 111320;
  const dx = (lon2 - lon1) * 111320 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.round(Math.hypot(dx, dy));
}

function classify(tags: Record<string, string>): { category: PoiCategory; sublabel: string; fallbackName: string } | null {
  const shop = tags.shop ?? "";
  const amenity = tags.amenity ?? "";
  const leisure = tags.leisure ?? "";
  const railway = tags.railway ?? "";
  const highway = tags.highway ?? "";
  const pt = tags.public_transport ?? "";

  if (shop === "supermarket") return { category: "grocery", sublabel: "Dagligvare", fallbackName: "Dagligvare" };
  if (shop === "convenience") return { category: "grocery", sublabel: "Nærbutikk", fallbackName: "Nærbutikk" };
  if (shop === "bakery") return { category: "grocery", sublabel: "Bakeri", fallbackName: "Bakeri" };
  if (shop === "greengrocer") return { category: "grocery", sublabel: "Grønnsakshandel", fallbackName: "Grønnsakshandel" };

  if (railway === "subway_entrance" || tags.station === "subway") return { category: "transit", sublabel: "T-bane", fallbackName: "T-bane" };
  if (railway === "tram_stop" || tags.tram === "yes") return { category: "transit", sublabel: "Trikk", fallbackName: "Trikkestopp" };
  if (railway === "station" || railway === "halt") return { category: "transit", sublabel: "Togstasjon", fallbackName: "Stasjon" };
  if (highway === "bus_stop" || pt === "platform" || pt === "stop_position") return { category: "transit", sublabel: "Buss / kollektiv", fallbackName: "Holdeplass" };

  if (amenity === "cafe") return { category: "food", sublabel: "Kafé", fallbackName: "Kafé" };
  if (amenity === "restaurant") return { category: "food", sublabel: "Restaurant", fallbackName: "Restaurant" };
  if (amenity === "bar" || amenity === "pub") return { category: "food", sublabel: "Bar", fallbackName: "Bar" };

  if (leisure === "park" || leisure === "garden") return { category: "park", sublabel: "Park", fallbackName: "Park" };
  if (leisure === "fitness_centre" || leisure === "sports_centre") return { category: "park", sublabel: "Trening", fallbackName: "Treningssenter" };
  if (leisure === "playground") return { category: "park", sublabel: "Lekeplass", fallbackName: "Lekeplass" };

  if (amenity === "kindergarten") return { category: "family", sublabel: "Barnehage", fallbackName: "Barnehage" };
  if (amenity === "school") return { category: "family", sublabel: "Skole", fallbackName: "Skole" };

  if (amenity === "pharmacy") return { category: "health", sublabel: "Apotek", fallbackName: "Apotek" };
  if (amenity === "doctors" || amenity === "clinic" || amenity === "dentist") return { category: "health", sublabel: "Helse", fallbackName: "Legekontor" };

  return null;
}

interface RawElement {
  type: "node" | "way";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export async function fetchNearbyPois(lat: number, lon: number, radius = 500): Promise<Poi[]> {
  const cacheKey = `boligdesign:pois:v2:${lat.toFixed(4)},${lon.toFixed(4)},${radius}`;
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as { at: number; items: Poi[] };
      if (Date.now() - parsed.at < CACHE_TTL_MS && Array.isArray(parsed.items)) return parsed.items;
    }
  } catch {
    /* privat modus */
  }

  const dLat = radius / 111320;
  const dLon = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  const w = (lon - dLon).toFixed(6);
  const s = (lat - dLat).toFixed(6);
  const e = (lon + dLon).toFixed(6);
  const n = (lat + dLat).toFixed(6);

  let json: { elements?: RawElement[] } | null = null;
  // 1. Offisielt OSM map.json API (~0.4 s, direkte CORS)
  try {
    const res = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${w},${s},${e},${n}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const text = await res.text();
      if (text.trim().startsWith("{")) json = JSON.parse(text) as { elements?: RawElement[] };
    }
  } catch {
    /* fall tilbake til Overpass */
  }

  // 2. Fallback: Overpass API
  let lastErr: unknown;
  if (!json) {
    const bbox = `${s},${w},${n},${e}`;
    const q = `[out:json][timeout:15][bbox:${bbox}];
(
  nwr["shop"];
  nwr["amenity"];
  nwr["leisure"];
  nwr["railway"];
  node["highway"="bus_stop"];
);
out center 250;`;
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
          body: `data=${encodeURIComponent(q)}`,
          signal: AbortSignal.timeout(16000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!text.trim().startsWith("{")) throw new Error("Ikke JSON");
        json = JSON.parse(text) as { elements?: RawElement[] };
        break;
      } catch (err) {
        lastErr = err;
      }
    }
  }
  if (!json) throw lastErr ?? new Error("Kunne ikke hente nærområde-data");

  const nodeCoords = new Map<number, [number, number]>();
  for (const el of json.elements ?? []) {
    if (el.type === "node" && el.lat !== undefined && el.lon !== undefined) {
      nodeCoords.set(el.id, [el.lat, el.lon]);
    }
  }

  const dedup = new Map<string, Poi>();
  for (const el of json.elements ?? []) {
    const tags = el.tags ?? {};
    const c = classify(tags);
    if (!c) continue;
    let elLat = el.lat ?? el.center?.lat;
    let elLon = el.lon ?? el.center?.lon;
    if ((elLat === undefined || elLon === undefined) && el.nodes?.length) {
      let sumLat = 0;
      let sumLon = 0;
      let cnt = 0;
      for (const nid of el.nodes) {
        const pt = nodeCoords.get(nid);
        if (pt) {
          sumLat += pt[0];
          sumLon += pt[1];
          cnt++;
        }
      }
      if (cnt > 0) {
        elLat = sumLat / cnt;
        elLon = sumLon / cnt;
      }
    }
    if (elLat === undefined || elLon === undefined) continue;
    const name = (tags.name ?? tags.brand ?? "").trim();
    if (!name && c.category !== "park" && c.category !== "transit") continue;
    const displayName = name || c.fallbackName;
    const distance = metersBetween(lat, lon, elLat, elLon);
    const walkMin = Math.max(1, Math.round((distance * 1.25) / 75));
    const key = `${c.category}:${displayName.toLowerCase()}`;
    const existing = dedup.get(key);
    if (!existing || distance < existing.distance) {
      dedup.set(key, {
        id: `${el.type}-${el.id}`,
        name: displayName,
        sublabel: c.sublabel,
        category: c.category,
        lat: elLat,
        lon: elLon,
        distance,
        walkMin,
      });
    }
  }

  const items = [...dedup.values()].sort((a, b) => a.distance - b.distance);
  try {
    localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), items }));
  } catch {
    /* privat modus */
  }
  return items;
}
