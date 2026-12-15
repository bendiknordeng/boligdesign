/**
 * Verifiserte områdekoder for FINN (Oslo-bydeler: 1.20061.205xx) og tilsvarende søkenavn på hjem.no.
 * Sentroidene brukes kun til å foreslå nærmeste bydel(er) ut fra boligens `home.location`.
 */
export interface District {
  id: string;
  name: string;
  finnCode: string;
  hjemQuery: string;
  lat: number;
  lon: number;
}

export const FINN_OSLO = "0.20061";

export const OSLO_DISTRICTS: District[] = [
  { id: "sentrum", name: "Sentrum", finnCode: "1.20061.20513", hjemQuery: "oslo sentrum", lat: 59.9127, lon: 10.7461 },
  { id: "gamle-oslo", name: "Gamle Oslo", finnCode: "1.20061.20512", hjemQuery: "gamle oslo", lat: 59.9095, lon: 10.7775 },
  { id: "grunerlokka", name: "Grünerløkka – Sofienberg", finnCode: "1.20061.20511", hjemQuery: "grünerløkka", lat: 59.9225, lon: 10.7625 },
  { id: "sagene", name: "Sagene – Torshov", finnCode: "1.20061.20510", hjemQuery: "sagene", lat: 59.9375, lon: 10.7610 },
  { id: "st-hanshaugen", name: "St. Hanshaugen – Ullevål", finnCode: "1.20061.20509", hjemQuery: "st. hanshaugen", lat: 59.9285, lon: 10.7405 },
  { id: "majorstuen", name: "Uranienborg – Majorstuen", finnCode: "1.20061.20508", hjemQuery: "majorstuen", lat: 59.9265, lon: 10.7165 },
  { id: "frogner", name: "Bygdøy – Frogner", finnCode: "1.20061.20507", hjemQuery: "frogner", lat: 59.9165, lon: 10.7035 },
  { id: "helsfyr-sinsen", name: "Helsfyr – Sinsen", finnCode: "1.20061.20522", hjemQuery: "helsfyr", lat: 59.9210, lon: 10.7995 },
  { id: "ekeberg", name: "Ekeberg – Bekkelaget", finnCode: "1.20061.20515", hjemQuery: "ekeberg", lat: 59.8905, lon: 10.7810 },
  { id: "nordstrand", name: "Nordstrand", finnCode: "1.20061.20516", hjemQuery: "nordstrand", lat: 59.8635, lon: 10.7965 },
  { id: "sondre-nordstrand", name: "Søndre Nordstrand", finnCode: "1.20061.20517", hjemQuery: "søndre nordstrand", lat: 59.8320, lon: 10.8220 },
  { id: "lambertseter", name: "Lambertseter", finnCode: "1.20061.20518", hjemQuery: "lambertseter", lat: 59.8735, lon: 10.8125 },
  { id: "boler", name: "Bøler", finnCode: "1.20061.20519", hjemQuery: "bøler", lat: 59.8830, lon: 10.8445 },
  { id: "manglerud", name: "Manglerud", finnCode: "1.20061.20520", hjemQuery: "manglerud", lat: 59.8980, lon: 10.8135 },
  { id: "ostensjo", name: "Østensjø", finnCode: "1.20061.20521", hjemQuery: "østensjø", lat: 59.8985, lon: 10.8350 },
  { id: "hellerud", name: "Hellerud", finnCode: "1.20061.20523", hjemQuery: "hellerud", lat: 59.9105, lon: 10.8465 },
  { id: "furuset", name: "Furuset", finnCode: "1.20061.20524", hjemQuery: "furuset", lat: 59.9415, lon: 10.8965 },
  { id: "stovner", name: "Stovner", finnCode: "1.20061.20525", hjemQuery: "stovner", lat: 59.9595, lon: 10.9235 },
  { id: "romsas", name: "Romsås", finnCode: "1.20061.20526", hjemQuery: "romsås", lat: 59.9630, lon: 10.8915 },
  { id: "grorud", name: "Grorud", finnCode: "1.20061.20527", hjemQuery: "grorud", lat: 59.9585, lon: 10.8815 },
  { id: "bjerke", name: "Bjerke", finnCode: "1.20061.20528", hjemQuery: "bjerke", lat: 59.9410, lon: 10.8220 },
  { id: "grefsen-kjelsas", name: "Grefsen – Kjelsås", finnCode: "1.20061.20529", hjemQuery: "grefsen", lat: 59.9565, lon: 10.7855 },
  { id: "sogn", name: "Sogn", finnCode: "1.20061.20530", hjemQuery: "sogn", lat: 59.9535, lon: 10.7375 },
  { id: "vinderen", name: "Vinderen", finnCode: "1.20061.20531", hjemQuery: "vinderen", lat: 59.9425, lon: 10.7035 },
  { id: "roa", name: "Røa", finnCode: "1.20061.20532", hjemQuery: "røa", lat: 59.9470, lon: 10.6445 },
  { id: "ullern", name: "Ullern", finnCode: "1.20061.20533", hjemQuery: "ullern", lat: 59.9255, lon: 10.6515 },
  { id: "marka", name: "Marka", finnCode: "1.20061.20514", hjemQuery: "oslo", lat: 60.02, lon: 10.72 },
];

export const DISTRICT_BY_ID = new Map(OSLO_DISTRICTS.map((d) => [d.id, d]));

function approxKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dy = (lat2 - lat1) * 111.32;
  const dx = (lon2 - lon1) * 111.32 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dx, dy);
}

/** Returner nærmeste Oslo-bydeler når boligen har koordinater i Oslo-området (< 18 km). */
export function nearestOsloDistricts(loc: { lat: number; lon: number } | undefined, count = 3): District[] {
  if (!loc) return [];
  const ranked = OSLO_DISTRICTS
    .filter((d) => d.id !== "marka")
    .map((d) => ({ d, km: approxKm(loc.lat, loc.lon, d.lat, d.lon) }))
    .sort((a, b) => a.km - b.km);
  if (!ranked.length || ranked[0].km > 18) return [];
  return ranked.slice(0, count).map((r) => r.d);
}
