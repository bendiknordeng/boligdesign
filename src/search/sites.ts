/**
 * Søkelenker til norske boligportaler (FINN og hjem.no).
 * Vi åpner bare et søk i brukerens nettleser – ingen automatisk innhenting av annonser.
 */
import type { Criteria, FacilityFlags, OwnershipType, PropertyType, SortMode } from "./criteria";
import { DISTRICT_BY_ID, FINN_OSLO } from "./locations";

export interface SiteSearch {
  id: "finn" | "hjem";
  name: string;
  url: string | null;
  /** Filtre som faktisk er kodet inn i søkelenken. */
  applied: string[];
  /** Filtre portalen ikke støtter i URL (eller som må snevres inn manuelt). */
  manual: string[];
}

const FINN_PROP_TYPE: Record<PropertyType, string> = {
  enebolig: "1",
  tomannsbolig: "2",
  leilighet: "3",
  rekkehus: "4",
};

const HJEM_PROP_TYPE: Record<PropertyType, string> = {
  enebolig: "single_dwelling",
  tomannsbolig: "twin_dwelling",
  leilighet: "apartment",
  rekkehus: "townhouse",
};

const FINN_OWNERSHIP: Record<OwnershipType, string> = {
  aksje: "2",
  selveier: "3",
  andel: "4",
};

const HJEM_OWNERSHIP: Record<OwnershipType, string> = {
  aksje: "stock",
  selveier: "freehold",
  andel: "share",
};

const FINN_SORT: Record<SortMode, string> = {
  newest: "PUBLISHED_DESC",
  price_asc: "PRICE_ASC",
  sqm_asc: "PRICE_SQM_ASC",
  area_desc: "AREA_PROM_DESC",
};

const PROP_LABEL: Record<PropertyType, string> = {
  leilighet: "leilighet",
  tomannsbolig: "tomannsbolig",
  rekkehus: "rekkehus",
  enebolig: "enebolig",
};

const OWN_LABEL: Record<OwnershipType, string> = {
  selveier: "selveier",
  andel: "andel",
  aksje: "aksje",
};

const FAC_LABELS: { key: keyof FacilityFlags; label: string; finn: string; hjem?: string }[] = [
  { key: "balcony", label: "balkong/terrasse", finn: "1", hjem: "balcony" },
  { key: "elevator", label: "heis", finn: "4", hjem: "elevator" },
  { key: "fireplace", label: "peis", finn: "2", hjem: "fireplace" },
  { key: "parking", label: "parkering", finn: "23", hjem: "garageParking" },
  { key: "view", label: "utsikt", finn: "209" },
  { key: "noNeighbors", label: "ingen gjenboere", finn: "5" },
];

function setMulti(q: URLSearchParams, key: string, values: string[]) {
  q.delete(key);
  for (const v of values) q.append(key, v);
}

function fmtPriceLabel(c: Criteria): string | null {
  if (!c.priceMin && !c.priceMax) return null;
  const kind = c.priceMode === "total" ? "totalpris" : "prisant.";
  const m = (n: number) => `${(n / 1e6).toFixed(1).replace(/\.0$/, "").replace(".", ",")} mill.`;
  if (c.priceMin && c.priceMax) return `${kind} ${m(c.priceMin)}–${m(c.priceMax)}`;
  if (c.priceMin) return `${kind} fra ${m(c.priceMin)}`;
  return `${kind} inntil ${m(c.priceMax!)}`;
}

export function finnUrl(c: Criteria, template?: string): SiteSearch {
  if (template && !template.startsWith("https://www.finn.no/realestate/")) {
    return { id: "finn", name: "FINN", url: null, applied: [], manual: [] };
  }
  const base = new URL(template || "https://www.finn.no/realestate/homes/search.html");
  const q = base.searchParams;
  const applied: string[] = [];
  const manual: string[] = [];

  // Geografi
  const chosenDistricts = c.districts.map((id) => DISTRICT_BY_ID.get(id)).filter((d): d is NonNullable<typeof d> => !!d);
  if (chosenDistricts.length) {
    setMulti(q, "location", chosenDistricts.map((d) => d.finnCode));
    applied.push(chosenDistricts.map((d) => d.name.split(" – ")[0]).join(" + "));
  } else if (!q.has("location")) {
    q.set("location", FINN_OSLO);
    applied.push("Oslo");
  }

  // Areal
  q.set("area_from", String(c.areaMin));
  q.set("area_to", String(c.areaMax));
  applied.push(`${c.areaMin}–${c.areaMax} m²`);

  // Pris (totalpris eller prisantydning)
  q.delete("price_from");
  q.delete("price_to");
  q.delete("price_collective_from");
  q.delete("price_collective_to");
  const pFromKey = c.priceMode === "total" ? "price_collective_from" : "price_from";
  const pToKey = c.priceMode === "total" ? "price_collective_to" : "price_to";
  if (c.priceMin) q.set(pFromKey, String(c.priceMin));
  if (c.priceMax) q.set(pToKey, String(c.priceMax));
  const priceLabel = fmtPriceLabel(c);
  if (priceLabel) applied.push(priceLabel);

  // Maks felleskostnader
  if (c.monthlyExpenseMax) {
    q.set("rent_to", String(c.monthlyExpenseMax));
    applied.push(`fellesk. ≤ ${c.monthlyExpenseMax.toLocaleString("nb-NO")} kr`);
  } else {
    q.delete("rent_to");
  }

  // Soverom
  if (c.minBedrooms > 0) {
    const n = Math.min(5, c.minBedrooms);
    q.set("min_bedrooms", String(n));
    applied.push(`${n}+ soverom`);
  } else {
    q.delete("min_bedrooms");
  }

  // Boligtype
  if (c.propertyTypes.length > 0 && c.propertyTypes.length < 4) {
    setMulti(q, "property_type", c.propertyTypes.map((t) => FINN_PROP_TYPE[t]));
    applied.push(c.propertyTypes.map((t) => PROP_LABEL[t]).join("/"));
  } else if (!template) {
    q.delete("property_type");
  }

  // Etasje
  if (c.floorFilter === "not-first") {
    q.set("floor_navigator", "NOTFIRST");
    applied.push("ikke 1. etg");
  } else if (c.floorFilter !== "all") {
    q.set("floor_navigator", c.floorFilter);
    applied.push(`${c.floorFilter}. etg`);
  } else {
    q.delete("floor_navigator");
  }

  // Fasiliteter
  const facCodes: string[] = [];
  const facNames: string[] = [];
  for (const f of FAC_LABELS) {
    if (c.facilities[f.key]) {
      facCodes.push(f.finn);
      facNames.push(f.label);
    }
  }
  if (facCodes.length) {
    setMulti(q, "facilities", facCodes);
    applied.push(...facNames);
  } else if (!template) {
    q.delete("facilities");
  }

  // Eierform
  if (c.ownership.length) {
    setMulti(q, "ownership_type", c.ownership.map((o) => FINN_OWNERSHIP[o]));
    applied.push(c.ownership.map((o) => OWN_LABEL[o]).join("/"));
  } else if (!template) {
    q.delete("ownership_type");
  }

  // Brukt / nybygg
  if (c.condition === "used") {
    q.set("is_new_property", "false");
    applied.push("brukt");
  } else if (c.condition === "new") {
    q.set("is_new_property", "true");
    applied.push("nybygg");
  } else {
    q.delete("is_new_property");
  }

  // Salgsstatus
  const life = c.includeComingSoon ? ["1", "3"] : ["1"];
  setMulti(q, "lifecycle", life);
  if (c.includeComingSoon) applied.push("inkl. kommer for salg");

  // Sortering
  q.set("sort", FINN_SORT[c.sort]);

  return { id: "finn", name: "FINN", url: base.toString(), applied, manual };
}

export function hjemUrl(c: Criteria, template?: string): SiteSearch {
  if (template && !template.startsWith("https://hjem.no/")) {
    return { id: "hjem", name: "hjem.no", url: null, applied: [], manual: [] };
  }
  const base = new URL(template || "https://hjem.no/list");
  const q = base.searchParams;
  const applied: string[] = [];
  const manual: string[] = [];

  // Geografi (hjem.no tar én fritekst-adresse)
  const chosenDistricts = c.districts.map((id) => DISTRICT_BY_ID.get(id)).filter((d): d is NonNullable<typeof d> => !!d);
  if (chosenDistricts.length === 1) {
    q.set("address", chosenDistricts[0].hjemQuery);
    applied.push(chosenDistricts[0].name.split(" – ")[0]);
  } else if (chosenDistricts.length > 1) {
    q.set("address", "oslo");
    applied.push("Oslo");
    manual.push(`bydeler: ${chosenDistricts.map((d) => d.name.split(" – ")[0]).join(", ")}`);
  } else if (!q.has("address")) {
    q.set("address", "oslo");
    applied.push("Oslo");
  }

  // Areal
  q.set("areaMin", String(c.areaMin));
  q.set("areaMax", String(c.areaMax));
  applied.push(`${c.areaMin}–${c.areaMax} m²`);

  // Pris
  q.delete("priceMin");
  q.delete("priceMax");
  q.delete("totalPriceMin");
  q.delete("totalPriceMax");
  const pMinKey = c.priceMode === "total" ? "totalPriceMin" : "priceMin";
  const pMaxKey = c.priceMode === "total" ? "totalPriceMax" : "priceMax";
  if (c.priceMin) q.set(pMinKey, String(c.priceMin));
  if (c.priceMax) q.set(pMaxKey, String(c.priceMax));
  const priceLabel = fmtPriceLabel(c);
  if (priceLabel) applied.push(priceLabel);

  // Maks felleskostnader
  if (c.monthlyExpenseMax) {
    q.set("monthlyExpenseMax", String(c.monthlyExpenseMax));
    applied.push(`fellesk. ≤ ${c.monthlyExpenseMax.toLocaleString("nb-NO")} kr`);
  } else {
    q.delete("monthlyExpenseMax");
  }

  // Soverom
  if (c.minBedrooms > 0) {
    const n = Math.min(5, c.minBedrooms);
    q.set("bedroomMin", String(n));
    applied.push(`${n}+ soverom`);
  } else {
    q.delete("bedroomMin");
  }

  // Boligtype (enkeltvalg på hjem.no)
  if (c.propertyTypes.length === 1) {
    q.set("propertyType", HJEM_PROP_TYPE[c.propertyTypes[0]]);
    applied.push(PROP_LABEL[c.propertyTypes[0]]);
  } else if (c.propertyTypes.length > 1 && c.propertyTypes.length < 4) {
    q.delete("propertyType");
    manual.push(`boligtype: ${c.propertyTypes.map((t) => PROP_LABEL[t]).join("/")}`);
  } else {
    q.delete("propertyType");
  }

  // Etasje (hjem.no støtter not-first, 1, 2)
  if (c.floorFilter === "not-first") {
    q.set("floor", "not-first");
    applied.push("ikke 1. etg");
  } else if (c.floorFilter === "1" || c.floorFilter === "2") {
    q.set("floor", c.floorFilter);
    applied.push(`${c.floorFilter}. etg`);
  } else if (c.floorFilter !== "all") {
    q.set("floor", "not-first");
    applied.push("ikke 1. etg");
    manual.push(`eksakt ${c.floorFilter}. etg`);
  } else {
    q.delete("floor");
  }

  // Fasiliteter
  const hjemFacs: string[] = [];
  for (const f of FAC_LABELS) {
    if (!c.facilities[f.key]) continue;
    if (f.hjem) {
      hjemFacs.push(f.hjem);
      applied.push(f.label);
    } else {
      manual.push(f.label);
    }
  }
  if (hjemFacs.length) setMulti(q, "facilities", hjemFacs);
  else if (!template) q.delete("facilities");

  // Eierform (enkeltvalg på hjem.no)
  if (c.ownership.length === 1) {
    q.set("ownerType", HJEM_OWNERSHIP[c.ownership[0]]);
    applied.push(OWN_LABEL[c.ownership[0]]);
  } else if (c.ownership.length > 1) {
    q.delete("ownerType");
    manual.push(`eierform: ${c.ownership.map((o) => OWN_LABEL[o]).join("/")}`);
  } else {
    q.delete("ownerType");
  }

  // Brukt / nybygg
  if (c.condition === "used" || c.condition === "new") {
    q.set("propertyCondition", c.condition);
    applied.push(c.condition === "used" ? "brukt" : "nybygg");
  } else {
    q.delete("propertyCondition");
  }

  // Salgsstatus
  if (!c.includeComingSoon) q.set("saleStatus", "available");
  else q.delete("saleStatus");

  return { id: "hjem", name: "hjem.no", url: base.toString(), applied, manual };
}
