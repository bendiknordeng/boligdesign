import * as SunCalc from "suncalc";
import * as THREE from "three";

export const OSLO = { lat: 59.9139, lon: 10.7522, label: "Oslo" };
const TZ = "Europe/Oslo";

/** Offset (minutter) mellom Oslo-tid og UTC for et gitt øyeblikk. */
const offsetFormatter = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" });
const timeFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function osloOffsetMinutes(instant: Date): number {
  const parts = offsetFormatter.formatToParts(instant);
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const m = name.match(/GMT([+-])(\d+)(?::(\d+))?/);
  if (!m) return 60;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Oslo lokal dato (YYYY-MM-DD) + minutter siden midnatt → Date (UTC-instant). */
export function osloToDate(date: string, minutes: number): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const naive = Date.UTC(y, mo - 1, d, 0, 0) + minutes * 60_000;
  const off1 = osloOffsetMinutes(new Date(naive - 60 * 60_000));
  const guess = naive - off1 * 60_000;
  const off2 = osloOffsetMinutes(new Date(guess));
  return new Date(naive - off2 * 60_000);
}

/** Date → minutter siden midnatt i Oslo. */
export function dateToOsloMinutes(d: Date): number {
  const parts = timeFormatter.formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function todayOslo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export const fmtMinutes = (m: number) => {
  const mm = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`;
};

export interface SunState {
  /** Høyde over horisonten (grader). */
  altitude: number;
  /** Kompassretning til sola (grader, 0 = nord, 90 = øst). */
  bearing: number;
  /** Enhetsvektor fra scenen mot sola, i verdensrom. */
  direction: THREE.Vector3;
  sunrise: number | null;
  sunset: number | null;
  solarNoon: number;
  /** 0–1 dagslys-styrke. */
  daylight: number;
  utc: Date;
}

type Coordinates = { lat: number; lon: number };

export function sunAltitude(date: string, minutes: number, loc: Coordinates = OSLO) {
  return SunCalc.getPosition(osloToDate(date, minutes), loc.lat, loc.lon).altitude;
}

export function sunTimes(date: string, loc: Coordinates = OSLO) {
  const times = SunCalc.getTimes(osloToDate(date, 12 * 60), loc.lat, loc.lon);
  const valid = (d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime());
  return {
    sunrise: valid(times.sunrise) ? dateToOsloMinutes(times.sunrise) : null,
    sunset: valid(times.sunset) ? dateToOsloMinutes(times.sunset) : null,
    solarNoon: dateToOsloMinutes(times.solarNoon),
  };
}

/**
 * Solposisjon for Oslo-dato/tid.
 * @param northAngle kompassretning for tegningens +y (grader)
 */
export function sunState(date: string, minutes: number, northAngle = 0, loc: Coordinates = OSLO, times = sunTimes(date, loc)): SunState {
  const utc = osloToDate(date, minutes);
  const pos = SunCalc.getPosition(utc, loc.lat, loc.lon);
  // suncalc v2: grader; azimuth er kompassretning (0 = nord, 90 = øst)
  const altitude = pos.altitude;
  const bearing = (pos.azimuth + 360) % 360;
  // Retning i plan: vinkel fra tegningens +y, med klokka.
  const rel = ((bearing - northAngle) * Math.PI) / 180;
  const alt = (altitude * Math.PI) / 180;
  const px = Math.sin(rel);
  const py = Math.cos(rel);
  const direction = new THREE.Vector3(Math.cos(alt) * px, Math.sin(alt), -Math.cos(alt) * py).normalize();

  const daylight = THREE.MathUtils.smoothstep(altitude, -4, 8);
  return {
    altitude,
    bearing,
    direction,
    ...times,
    daylight,
    utc,
  };
}

/** Lysfarge for sola etter høyde. */
export function sunColor(altitude: number): THREE.Color {
  const warm = new THREE.Color("#ff9a4d");
  const gold = new THREE.Color("#ffd8a8");
  const white = new THREE.Color("#fff6ea");
  if (altitude < 3) return warm;
  if (altitude < 15) return warm.clone().lerp(gold, (altitude - 3) / 12);
  if (altitude < 35) return gold.clone().lerp(white, (altitude - 15) / 20);
  return white;
}

export const PRESET_DATES = [
  { label: "Vintersolverv", md: "12-21" },
  { label: "Vårjevndøgn", md: "03-20" },
  { label: "Sommersolverv", md: "06-21" },
  { label: "Høstjevndøgn", md: "09-22" },
];
