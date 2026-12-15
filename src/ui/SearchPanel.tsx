import { useEffect, useState } from "react";
import { readSetting } from "../state/storage";
import { useActiveHome } from "../scene/useHome";
import {
  deriveCriteria,
  type ConditionFilter,
  type Criteria,
  type FacilityFlags,
  type FloorFilter,
  type OwnershipType,
  type PriceMode,
  type PropertyType,
  type SortMode,
} from "../search/criteria";
import { OSLO_DISTRICTS } from "../search/locations";
import { finnUrl, hjemUrl } from "../search/sites";
import { Icon } from "./icons";
import { toast } from "./screenshot";

interface Saved {
  areaMin?: number;
  areaMax?: number;
  priceMin?: number;
  priceMax?: number;
  monthlyExpenseMax?: number;
  priceMode?: PriceMode;
  minBedrooms?: number;
  floorFilter?: FloorFilter;
  propertyTypes?: PropertyType[];
  facilities?: Partial<FacilityFlags>;
  ownership?: OwnershipType[];
  condition?: ConditionFilter;
  includeComingSoon?: boolean;
  districts?: string[];
  sort?: SortMode;
  finnTemplate?: string;
  hjemTemplate?: string;
}

interface TextFields {
  areaMin: string;
  areaMax: string;
  priceMin: string;
  priceMax: string;
  monthlyMax: string;
  finnTemplate: string;
  hjemTemplate: string;
}

function load(id: string): Saved {
  try {
    return JSON.parse(readSetting(localStorage, `boligdesign:search:${id}`) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

const mill = (v?: number) => (v ? String(v / 1e6).replace(".", ",") : "");

function parseMill(s: string) {
  const value = s.replace(/\s/g, "").replace(",", ".");
  if (!value) return undefined;
  if (!/^\d+\.?\d*$/.test(value)) return NaN;
  const n = Number(value);
  return n < 1000 ? Math.round(n * 1e6) : Math.round(n);
}

function parseIntOpt(s: string) {
  const value = s.replace(/\s/g, "");
  if (!value) return undefined;
  if (!/^\d+$/.test(value)) return NaN;
  return Number(value);
}

function initialText(saved: Saved): TextFields {
  return {
    areaMin: saved.areaMin !== undefined ? String(saved.areaMin) : "",
    areaMax: saved.areaMax !== undefined ? String(saved.areaMax) : "",
    priceMin: mill(saved.priceMin),
    priceMax: mill(saved.priceMax),
    monthlyMax: saved.monthlyExpenseMax !== undefined ? String(saved.monthlyExpenseMax) : "",
    finnTemplate: saved.finnTemplate ?? "",
    hjemTemplate: saved.hjemTemplate ?? "",
  };
}

const PROP_TYPES: [PropertyType, string][] = [
  ["leilighet", "Leilighet"],
  ["rekkehus", "Rekkehus"],
  ["tomannsbolig", "Tomannsbolig"],
  ["enebolig", "Enebolig"],
];

const FACILITY_ITEMS: [keyof FacilityFlags, string][] = [
  ["balcony", "Balkong"],
  ["elevator", "Heis"],
  ["fireplace", "Peis"],
  ["parking", "Parkering"],
  ["view", "Utsikt"],
  ["noNeighbors", "Ingen gjenboere"],
];

const OWNERSHIP_ITEMS: [OwnershipType, string][] = [
  ["selveier", "Selveier"],
  ["andel", "Andel"],
  ["aksje", "Aksje"],
];

const FLOOR_ITEMS: [FloorFilter, string][] = [
  ["all", "Alle etasjer"],
  ["not-first", "Ikke 1. etasje"],
  ["1", "1. etasje"],
  ["2", "2. etasje"],
  ["3", "3. etasje"],
  ["4", "4. etasje"],
  ["5", "5. etasje"],
  ["6", "6. etasje"],
];

const SORT_ITEMS: [SortMode, string][] = [
  ["newest", "Nyeste først"],
  ["price_asc", "Pris lav–høy"],
  ["sqm_asc", "Kr/m² lav–høy"],
  ["area_desc", "Størst først"],
];

function toggleIn<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const { entry, home } = useActiveHome();
  const base = home ? deriveCriteria(home) : null;
  const [savedInit] = useState<Saved>(() => load(entry?.id ?? ""));
  const [text, setText] = useState<TextFields>(() => initialText(savedInit));
  const [priceMode, setPriceMode] = useState<PriceMode>(savedInit.priceMode ?? "total");
  const [minBedrooms, setMinBedrooms] = useState<number>(() => savedInit.minBedrooms ?? base?.minBedrooms ?? 0);
  const [floorFilter, setFloorFilter] = useState<FloorFilter>(() => savedInit.floorFilter ?? base?.floorFilter ?? "all");
  const [propertyTypes, setPropertyTypes] = useState<PropertyType[]>(() => savedInit.propertyTypes ?? base?.propertyTypes ?? ["leilighet"]);
  const [facilities, setFacilities] = useState<FacilityFlags>(() => ({
    balcony: savedInit.facilities?.balcony ?? base?.facilities.balcony ?? false,
    elevator: savedInit.facilities?.elevator ?? base?.facilities.elevator ?? false,
    fireplace: savedInit.facilities?.fireplace ?? base?.facilities.fireplace ?? false,
    parking: savedInit.facilities?.parking ?? base?.facilities.parking ?? false,
    view: savedInit.facilities?.view ?? base?.facilities.view ?? false,
    noNeighbors: savedInit.facilities?.noNeighbors ?? base?.facilities.noNeighbors ?? false,
  }));
  const [ownership, setOwnership] = useState<OwnershipType[]>(() => savedInit.ownership ?? []);
  const [condition, setCondition] = useState<ConditionFilter>(() => savedInit.condition ?? "all");
  const [includeComingSoon, setIncludeComingSoon] = useState<boolean>(() => savedInit.includeComingSoon ?? false);
  const [districts, setDistricts] = useState<string[]>(() => savedInit.districts ?? []);
  const [sort, setSort] = useState<SortMode>(() => savedInit.sort ?? "newest");

  const updateText = (key: keyof TextFields, value: string) => setText((prev) => ({ ...prev, [key]: value }));

  const areaMin = text.areaMin ? Number(text.areaMin) : base?.areaMin;
  const areaMax = text.areaMax ? Number(text.areaMax) : base?.areaMax;
  const priceMin = parseMill(text.priceMin);
  const priceMax = parseMill(text.priceMax);
  const monthlyExpenseMax = parseIntOpt(text.monthlyMax);

  const badArea =
    areaMin === undefined ||
    areaMax === undefined ||
    !Number.isSafeInteger(areaMin) ||
    !Number.isSafeInteger(areaMax) ||
    areaMin < 0 ||
    areaMin > areaMax ||
    areaMax <= 0;
  const badPrice =
    [priceMin, priceMax].some((p) => p !== undefined && (!Number.isSafeInteger(p) || p <= 0)) ||
    (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax);
  const badMonthly = monthlyExpenseMax !== undefined && (!Number.isSafeInteger(monthlyExpenseMax) || monthlyExpenseMax <= 0);
  const valid = !badArea && !badPrice && !badMonthly;

  useEffect(() => {
    if (!entry || !valid) return;
    try {
      const payload: Saved = {
        areaMin: text.areaMin ? areaMin : undefined,
        areaMax: text.areaMax ? areaMax : undefined,
        priceMin,
        priceMax,
        monthlyExpenseMax,
        priceMode,
        minBedrooms,
        floorFilter,
        propertyTypes,
        facilities,
        ownership,
        condition,
        includeComingSoon,
        districts,
        sort,
        finnTemplate: text.finnTemplate,
        hjemTemplate: text.hjemTemplate,
      };
      localStorage.setItem(`boligdesign:search:${entry.id}`, JSON.stringify(payload));
    } catch {
      /* privat modus */
    }
  }, [
    entry, valid, text, areaMin, areaMax, priceMin, priceMax, monthlyExpenseMax,
    priceMode, minBedrooms, floorFilter, propertyTypes, facilities, ownership,
    condition, includeComingSoon, districts, sort,
  ]);

  if (!base || areaMin === undefined || areaMax === undefined) return null;

  const c: Criteria = {
    ...base,
    areaMin,
    areaMax,
    priceMin,
    priceMax,
    monthlyExpenseMax,
    priceMode,
    minBedrooms,
    floorFilter,
    propertyTypes,
    facilities,
    ownership,
    condition,
    includeComingSoon,
    districts,
    sort,
  };

  const sites = [
    { site: finnUrl(c, text.finnTemplate), key: "finnTemplate" as const },
    { site: hjemUrl(c, text.hjemTemplate), key: "hjemTemplate" as const },
  ];

  const resetAll = () => {
    setText(initialText({ finnTemplate: text.finnTemplate, hjemTemplate: text.hjemTemplate }));
    setPriceMode("total");
    setMinBedrooms(base.minBedrooms);
    setFloorFilter(base.floorFilter);
    setPropertyTypes(base.propertyTypes);
    setFacilities(base.facilities);
    setOwnership([]);
    setCondition("all");
    setIncludeComingSoon(false);
    setDistricts([]);
    setSort("newest");
  };

  const nearbyIds = base.nearbyDistricts.map((d) => d.id);
  const bedFact = base.officeCount > 0 ? `${base.bedrooms} sov (+${base.officeCount} kontor)` : `${base.bedrooms} soverom`;
  const facts = [
    `${base.area} m²`,
    bedFact,
    `${base.bathrooms} bad`,
    base.floor ? `${base.floor}. etg` : null,
    base.elevator ? "heis" : null,
    base.outdoor ? `${base.outdoorArea} m² ute` : null,
    base.facilities.fireplace ? "peis" : null,
  ].filter(Boolean);

  return (
    <section className="popover search-pop" data-panel="search" aria-label="Boligsøk">
      <div className="pop-head">
        <h2>Finn lignende boliger</h2>
        <button className="ghost" onClick={onClose} aria-label="Lukk boligsøk"><Icon.close /></button>
      </div>
      <div className="sp-facts">{facts.join(" · ")}</div>

      <div className="sp-sec">
        <div className="sp-label">Område</div>
        <div className="sp-chips">
          <button type="button" className={`sp-chip ${districts.length === 0 ? "on" : ""}`} onClick={() => setDistricts([])}>
            Hele Oslo
          </button>
          {base.suggestedDistrict && (
            <button
              type="button"
              className={`sp-chip ${sameSet(districts, [base.suggestedDistrict.id]) ? "on" : ""}`}
              onClick={() => setDistricts([base.suggestedDistrict!.id])}
            >
              {base.suggestedDistrict.name.split(" – ")[0]}
            </button>
          )}
          {nearbyIds.length > 1 && (
            <button
              type="button"
              className={`sp-chip ${sameSet(districts, nearbyIds) ? "on" : ""}`}
              onClick={() => setDistricts(nearbyIds)}
              title={base.nearbyDistricts.map((d) => d.name).join(" + ")}
            >
              Nærområdet ({nearbyIds.length})
            </button>
          )}
        </div>
        <details className="sp-details">
          <summary>Velg Oslo-bydeler{districts.length ? ` (${districts.length} valgt)` : ""}</summary>
          <div className="sp-chips sp-districts">
            {OSLO_DISTRICTS.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`sp-chip ${districts.includes(d.id) ? "on" : ""}`}
                onClick={() => setDistricts((prev) => toggleIn(prev, d.id))}
              >
                {d.name.split(" – ")[0]}
              </button>
            ))}
          </div>
        </details>
      </div>

      <div className="sp-grid">
        <span>Areal (m²)</span>
        <input aria-label="Minste areal" inputMode="numeric" placeholder={String(base.areaMin)} value={text.areaMin}
          onChange={(e) => updateText("areaMin", e.target.value)} />
        <input aria-label="Største areal" inputMode="numeric" placeholder={String(base.areaMax)} value={text.areaMax}
          onChange={(e) => updateText("areaMax", e.target.value)} />

        <div className="sp-price-mode">
          <button type="button" className={priceMode === "total" ? "on" : ""} onClick={() => setPriceMode("total")} title="Prisantydning + fellesgjeld">
            Totalpris
          </button>
          <button type="button" className={priceMode === "asking" ? "on" : ""} onClick={() => setPriceMode("asking")}>
            Prisant.
          </button>
        </div>
        <input aria-label="Minste pris i millioner" inputMode="decimal" placeholder="Fra (mill.)" value={text.priceMin}
          onChange={(e) => updateText("priceMin", e.target.value)} />
        <input aria-label="Største pris i millioner" inputMode="decimal" placeholder="Til (mill.)" value={text.priceMax}
          onChange={(e) => updateText("priceMax", e.target.value)} />

        <span>Fellesk.</span>
        <input
          className="sp-span2"
          aria-label="Maks felleskostnader per måned"
          inputMode="numeric"
          placeholder="Maks kr/mnd (valgfritt)"
          value={text.monthlyMax}
          onChange={(e) => updateText("monthlyMax", e.target.value)}
        />
      </div>
      {badArea && <p className="sp-error" role="alert">Kontroller nedre og øvre arealgrense.</p>}
      {badPrice && <p className="sp-error" role="alert">Oppgi gyldige priser i stigende rekkefølge.</p>}
      {badMonthly && <p className="sp-error" role="alert">Oppgi et gyldig kronebeløp for felleskostnader.</p>}

      <div className="sp-sec">
        <div className="sp-label">Boligtype</div>
        <div className="sp-chips">
          {PROP_TYPES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`sp-chip ${propertyTypes.includes(id) ? "on" : ""}`}
              onClick={() => setPropertyTypes((prev) => toggleIn(prev, id))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="sp-row2">
        <div>
          <div className="sp-label">Soverom</div>
          <div className="sp-chips">
            {[0, 1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`sp-chip ${minBedrooms === n ? "on" : ""}`}
                onClick={() => setMinBedrooms(n)}
              >
                {n === 0 ? "Alle" : `${n}+`}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="sp-label" htmlFor="sp-floor">Etasje</label>
          <select id="sp-floor" className="sp-select" value={floorFilter} onChange={(e) => setFloorFilter(e.target.value as FloorFilter)}>
            {FLOOR_ITEMS.map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="sp-sec">
        <div className="sp-label">Fasiliteter</div>
        <div className="sp-chips">
          {FACILITY_ITEMS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`sp-chip ${facilities[key] ? "on" : ""}`}
              onClick={() => setFacilities((prev) => ({ ...prev, [key]: !prev[key] }))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <details className="sp-details sp-more">
        <summary>Eierform, tilstand og sortering</summary>
        <div className="sp-sec">
          <div className="sp-label">Eierform</div>
          <div className="sp-chips">
            {OWNERSHIP_ITEMS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`sp-chip ${ownership.includes(id) ? "on" : ""}`}
                onClick={() => setOwnership((prev) => toggleIn(prev, id))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="sp-row2">
          <div>
            <div className="sp-label">Tilstand</div>
            <div className="sp-chips">
              {(["all", "used", "new"] as const).map((val) => {
                let label = "Alle";
                if (val === "used") label = "Brukt";
                else if (val === "new") label = "Nybygg";
                return (
                  <button key={val} type="button" className={`sp-chip ${condition === val ? "on" : ""}`} onClick={() => setCondition(val)}>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="sp-label" htmlFor="sp-sort">Sortering (FINN)</label>
            <select id="sp-sort" className="sp-select" value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
              {SORT_ITEMS.map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
          </div>
        </div>
        <label className="sp-check">
          <input type="checkbox" checked={includeComingSoon} onChange={(e) => setIncludeComingSoon(e.target.checked)} />
          Inkluder «Kommer for salg»
        </label>
      </details>

      <button type="button" className="sp-reset" onClick={resetAll}>
        Tilbakestill til boligen
      </button>

      {sites.map(({ site, key }) => (
        <div key={site.id} className="sp-site">
          <div className="sp-site-head">
            <strong>{site.name}</strong>
            <div className="sp-site-actions">
              {site.url && valid && (
                <>
                  <button
                    type="button"
                    className="sp-copy"
                    title="Kopier søkelenke"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(site.url!);
                        toast(`${site.name}-søkelenke kopiert`);
                      } catch {
                        toast("Kunne ikke kopiere lenken");
                      }
                    }}
                  >
                    <Icon.copy />
                  </button>
                  <a className="sp-open" href={site.url} target="_blank" rel="noreferrer" aria-label={`Åpne søk på ${site.name}`}>
                    Åpne søk ↗
                  </a>
                </>
              )}
            </div>
          </div>
          {valid && site.applied.length > 0 && <div className="sp-line">Bruker {site.applied.join(" · ")}.</div>}
          {valid && site.manual.length > 0 && <div className="sp-line sp-manual">Velg i tillegg på {site.name}: {site.manual.join(", ")}.</div>}
          <details open={!!text[key]}>
            <summary>Bruk lagret søk som base</summary>
            <input className="sp-template" aria-label={`Lenke til søk på ${site.name}`} placeholder={`Lim inn søkelenke fra ${site.name}`}
              value={text[key]} onChange={(e) => updateText(key, e.target.value.trim())} />
          </details>
          {!site.url && <div className="sp-error" role="alert">Kontroller søkelenken fra {site.name}.</div>}
        </div>
      ))}
      <p className="sp-note">Valgene lagres lokalt for denne boligen.</p>
    </section>
  );
}
