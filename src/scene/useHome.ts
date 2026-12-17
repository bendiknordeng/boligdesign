import { useMemo } from "react";
import { useApp } from "../state/store";
import { useData, propsFor } from "../state/data";
import type { Home, Level } from "../model/types";

/** Aktiv bolig + versjon fra register og app-tilstand. */
export function useActiveHome(overrideHomeId?: string) {
  const homes = useData((s) => s.homes);
  const storeHomeId = useApp((s) => s.homeId);
  const versionId = useApp((s) => s.versionId);
  const homeId = overrideHomeId ?? storeHomeId;
  const entry = homes.find((h) => h.id === homeId) ?? homes[0];
  const useVersionId = overrideHomeId && overrideHomeId !== storeHomeId ? "" : versionId;
  const version = entry?.versions.find((v) => v.id === useVersionId) ?? entry?.versions.find((v) => v.id === entry.meta.defaultVersion) ?? entry?.versions[entry.versions.length - 1];
  return { entry, version, home: version?.version.home as Home | undefined };
}

export function useProps(homeId: string | undefined) {
  const gen = useData((s) => s.propGeneration);
  return useMemo(() => propsFor(homeId), [homeId, gen]);
}

/** Etasjer sortert etter høyde. */
export const sortedLevels = (home: Home): Level[] => [...home.levels].sort((a, b) => a.elevation - b.elevation);

export function useActiveLevel(home: Home | undefined) {
  const levelId = useApp((s) => s.levelId);
  const levels = useMemo(() => (home ? sortedLevels(home) : []), [home]);
  if (!home) return { level: undefined, all: false, levels };
  if (levelId === "all") return { level: undefined, all: true, levels };
  return { level: levels.find((l) => l.id === levelId) ?? levels[0], all: false, levels };
}
