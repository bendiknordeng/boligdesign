/**
 * Nøkkelkriterier for boligsøk, utledet fra 3D-modellen.
 */
import type { Home, Room, RoomKind } from "../model/types";
import { polygonArea } from "../model/geometry";
import { nearestOsloDistricts, type District } from "./locations";

const PATTERNS: [RoomKind, RegExp][] = [
  ["bedroom", /sov|bedroom|barnerom|gjesterom|master/i],
  ["bath", /bad|bath|dusj/i],
  ["wc", /\bwc\b|toalett|gjeste-?wc/i],
  ["kitchen", /kjøkken|kjokken|kitchen/i],
  ["living", /stue|living|tv-?stue|allrom/i],
  ["dining", /spise/i],
  ["hall", /gang|entre|entré|hall|trapp/i],
  ["office", /kontor|arbeid|office/i],
  ["laundry", /vask/i],
  ["storage", /bod|lager|walk-?in|garderobe/i],
];

export function roomKind(r: Room): RoomKind {
  if (r.kind) return r.kind;
  if (r.outdoor) return "outdoor";
  for (const [k, re] of PATTERNS) if (re.test(r.name) || re.test(r.id)) return k;
  return "other";
}

export type PropertyType = "leilighet" | "tomannsbolig" | "rekkehus" | "enebolig";
export type FloorFilter = "all" | "not-first" | "1" | "2" | "3" | "4" | "5" | "6";
export type OwnershipType = "selveier" | "andel" | "aksje";
export type ConditionFilter = "all" | "used" | "new";
export type PriceMode = "total" | "asking";
export type SortMode = "newest" | "price_asc" | "sqm_asc" | "area_desc";

export interface FacilityFlags {
  balcony: boolean;
  elevator: boolean;
  fireplace: boolean;
  parking: boolean;
  view: boolean;
  noNeighbors: boolean;
}

export interface Criteria {
  /** Innvendig bruksareal (BRA-i ≈ sum av innerom), m². */
  area: number;
  areaMin: number;
  areaMax: number;
  bedrooms: number;
  /** Minimum soverom i søket (0 = alle). */
  minBedrooms: number;
  officeCount: number;
  bathrooms: number;
  wcCount: number;
  /** Etasje i bygget (leilighet), ellers null. */
  floor: number | null;
  floorFilter: FloorFilter;
  elevator: boolean;
  outdoor: boolean;
  outdoorArea: number;
  rooftop: boolean;
  propertyType: PropertyType;
  propertyTypes: PropertyType[];
  facilities: FacilityFlags;
  ownership: OwnershipType[];
  condition: ConditionFilter;
  includeComingSoon: boolean;
  priceMode: PriceMode;
  priceMin?: number;
  priceMax?: number;
  monthlyExpenseMax?: number;
  /** Valgte Oslo-bydeler (id fra OSLO_DISTRICTS). Tom liste = hele Oslo. */
  districts: string[];
  suggestedDistrict: District | null;
  nearbyDistricts: District[];
  sort: SortMode;
}

export function deriveCriteria(home: Home, tolerance = 0.15): Criteria {
  const rooms = home.levels.flatMap((l) => l.rooms);
  const items = home.levels.flatMap((l) => l.items ?? []);
  const indoor = rooms.filter((r) => !r.outdoor);
  const area = home.braI ?? indoor.reduce((a, r) => a + Math.abs(polygonArea(r.polygon)), 0);
  const outdoorArea = rooms.filter((r) => r.outdoor).reduce((a, r) => a + Math.abs(polygonArea(r.polygon)), 0);
  const count = (k: RoomKind) => indoor.filter((r) => roomKind(r) === k).length;

  const bedrooms = count("bedroom");
  const officeCount = count("office");
  const bathrooms = count("bath");
  const wcCount = count("wc");
  const floor = home.building?.unitFloor ?? null;
  const elevator = !!home.building?.elevator;
  const outdoor = outdoorArea > 0;
  const topLevel = home.levels.reduce((best, l) => (l.elevation > best.elevation ? l : best), home.levels[0]);
  const rooftop = !!topLevel && home.levels.length > 1 && topLevel.rooms.every((r) => r.outdoor);
  const fireplace = items.some((it) => /fireplace|wood-?stove|peis|ovn/i.test(it.prop) || /peis|ildsted/i.test(it.id));
  const parking =
    rooms.some((r) => /garasje|parkering|carport/i.test(r.name) || /garasje|parkering/i.test(r.id)) ||
    items.some((it) => /car|garage|ev-?charger/i.test(it.prop));

  const propertyType: PropertyType = home.building ? "leilighet" : "enebolig";
  let floorFilter: FloorFilter = "all";
  if (floor !== null && floor >= 2) floorFilter = "not-first";

  const nearbyDistricts = nearestOsloDistricts(home.location, 3);
  const suggestedDistrict = nearbyDistricts[0] ?? null;

  return {
    area: Math.round(area),
    areaMin: Math.max(10, Math.floor((area * (1 - tolerance)) / 5) * 5),
    areaMax: Math.ceil((area * (1 + tolerance)) / 5) * 5,
    bedrooms,
    minBedrooms: bedrooms > 0 ? Math.min(5, bedrooms) : 0,
    officeCount,
    bathrooms,
    wcCount,
    floor,
    floorFilter,
    elevator,
    outdoor,
    outdoorArea: Math.round(outdoorArea),
    rooftop,
    propertyType,
    propertyTypes: [propertyType],
    facilities: {
      balcony: outdoor,
      elevator,
      fireplace,
      parking,
      view: false,
      noNeighbors: false,
    },
    ownership: [],
    condition: "all",
    includeComingSoon: false,
    priceMode: "total",
    districts: [],
    suggestedDistrict,
    nearbyDistricts,
    sort: "newest",
  };
}
