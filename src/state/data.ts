/**
 * Data-lager som HMR-moduler skriver til. Når en boligfil eller prop-fil endres,
 * re-kjøres registeret og dytter nye data hit → scenen oppdateres uten reload,
 * og kamera/visning beholdes.
 */
import { create } from "zustand";
import type { PropDef } from "../props/engine";
import type { HomeMeta, HomeVersion } from "../model/types";

export interface VersionEntry {
  id: string;
  version: HomeVersion;
}
export interface HomeEntry {
  id: string;
  meta: HomeMeta;
  versions: VersionEntry[];
}

interface DataState {
  homes: HomeEntry[];
  globalProps: PropDef[];
  homeProps: Record<string, PropDef[]>;
  /** Økes ved hver HMR-oppdatering av props → tømmer geometri-cache. */
  propGeneration: number;
  dataGeneration: number;
}

export const useData = create<DataState>(() => ({
  homes: [],
  globalProps: [],
  homeProps: {},
  propGeneration: 0,
  dataGeneration: 0,
}));

export function propsFor(homeId: string | undefined): Map<string, PropDef> {
  const { globalProps, homeProps } = useData.getState();
  const map = new Map<string, PropDef>();
  for (const p of globalProps) map.set(p.id, p);
  for (const p of homeProps[homeId ?? ""] ?? []) map.set(p.id, p);
  return map;
}
