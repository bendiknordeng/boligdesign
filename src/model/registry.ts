/**
 * Bolig-register. Leser homes/<id>/home.ts og homes/<id>/versions/*.ts.
 * Selv-aksepterende HMR: endringer i en versjonsfil oppdaterer scenen direkte.
 */
import type { HomeMeta, HomeVersion, Site } from "./types";
import { useData, type HomeEntry } from "../state/data";

const metas = import.meta.glob<{ default: HomeMeta }>("../../homes/*/home.ts", { eager: true });
const sites = import.meta.glob<{ default: Site }>("../../homes/*/site.ts", { eager: true });
const versions = import.meta.glob<{ default: HomeVersion }>("../../homes/*/versions/*.ts", { eager: true });

function mergeSite(base: Site | undefined, override: Site | undefined): Site | undefined {
  if (!base) return override;
  if (!override) return base;
  return {
    ...base,
    ...override,
    buildings: [...(base.buildings ?? []), ...(override.buildings ?? [])],
    trees: [...(base.trees ?? []), ...(override.trees ?? [])],
    zones: [...(base.zones ?? []), ...(override.zones ?? [])],
    roads: [...(base.roads ?? []), ...(override.roads ?? [])],
  };
}

const naturalCompare = (a: string, b: string) => a.localeCompare(b, "nb", { numeric: true });

export function registerHomes() {
  const homes = new Map<string, HomeEntry>();
  const siteByHome = new Map<string, Site>();
  for (const [path, mod] of Object.entries(sites)) {
    const id = path.split("/").slice(-2, -1)[0];
    if (mod.default) siteByHome.set(id, mod.default);
  }
  for (const [path, mod] of Object.entries(metas)) {
    const id = path.split("/").slice(-2, -1)[0];
    homes.set(id, { id, meta: mod.default, versions: [] });
  }
  for (const [path, mod] of Object.entries(versions)) {
    const parts = path.split("/");
    const homeId = parts[parts.length - 3];
    const versionId = parts[parts.length - 1].replace(/\.ts$/, "");
    let entry = homes.get(homeId);
    if (!entry) {
      entry = { id: homeId, meta: { name: homeId }, versions: [] };
      homes.set(homeId, entry);
    }
    if (mod.default) {
      const extSite = siteByHome.get(homeId);
      const merged = extSite
        ? { ...mod.default, home: { ...mod.default.home, site: mergeSite(extSite, mod.default.home.site) } }
        : mod.default;
      entry.versions.push({ id: versionId, version: merged });
    }
  }
  const all = [...homes.values()]
    .filter((h) => h.versions.length > 0)
    .sort((a, b) => (a.id.startsWith("_") ? 1 : 0) - (b.id.startsWith("_") ? 1 : 0) || naturalCompare(a.id, b.id));
  const requested = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("home") : null;
  const real = all.filter((h) => !h.id.startsWith("_") || h.id === requested);
  const list = real.length > 0 ? real : all;
  for (const h of list) h.versions.sort((a, b) => naturalCompare(a.id, b.id));
  useData.setState((s) => ({ homes: list, dataGeneration: s.dataGeneration + 1 }));
}

registerHomes();

if (import.meta.hot) {
  import.meta.hot.accept(() => {
    /* re-kjøres → registerHomes() */
  });
}
