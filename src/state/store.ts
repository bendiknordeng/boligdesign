import { readSetting } from "./storage";
import { create } from "zustand";
import type { Annotation, TargetRef, Vec3 } from "../model/types";
import { fmtMinutes, todayOslo } from "../sun/sun";

export type ViewMode = "plan" | "orbit" | "pov" | "gallery";
export type WallMode = "full" | "cut" | "none";
export type QualityMode = "fast" | "high" | "ultra";

export interface PovRequest {
  /** Verdensposisjon for øyet. */
  pos: Vec3;
  yaw: number;
  pitch?: number;
  nonce: number;
}

export interface AppState {
  homeId: string;
  versionId: string;
  view: ViewMode;
  /** Aktiv etasje, eller "all" for hele bygget med tak. */
  levelId: string;
  wallMode: WallMode;
  trackpad: boolean;
  moveView: ViewMode | null;
  zoomBy: ((factor: number) => void) | null;
  showDims: boolean;
  showFurniture: boolean;
  showAnnotations: boolean;
  showLabels: boolean;
  lightsOn: "auto" | "on" | "off";
  date: string;
  minutes: number;
  playing: boolean;
  quality: QualityMode;
  selection: (TargetRef & { point?: Vec3 }) | null;
  annotations: Annotation[];
  povRequest: PovRequest | null;
  focusRequest: { room?: string; nonce: number } | null;
  panel: "rooms" | "tools" | "project" | "search" | "map" | "date" | "dims" | null;
  measureMode: boolean;
  helpOpen: boolean;
  galleryCategory: string;
  /** Kun for skjermbilder: skjul UI. */
  chrome: boolean;
  /** Valgfritt synsvinkel-id fra URL. */
  viewpoint: string | null;
  /** Eksakt kameraposisjon fra URL (f.eks. fra P-utklipp / `pnpm shot`). */
  cam: string | null;
  set: (p: Partial<AppState>) => void;
}

const params = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const num = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
const parseTime = (s: string | null) => {
  if (!s) return null;
  const [h, m] = s.split(":").map(Number);
  return h * 60 + (m || 0);
};

function preferTrackpad() {
  try {
    return readSetting(localStorage, "boligdesign:trackpad") === "1";
  } catch {
    return false;
  }
}

export const useApp = create<AppState>((set) => ({
  homeId: params.get("home") ?? "",
  versionId: params.get("v") ?? "",
  view: (params.get("view") as ViewMode) ?? "orbit",
  levelId: params.get("level") ?? "",
  wallMode: (params.get("walls") as WallMode) ?? (params.get("view") === "plan" ? "cut" : "full"),
  showDims: params.get("dims") !== "0",
  showFurniture: params.get("furniture") !== "0",
  showAnnotations: params.get("notes") !== "0",
  showLabels: params.get("labels") !== "0",
  lightsOn: (params.get("lights") as AppState["lightsOn"]) ?? "auto",
  date: params.get("date") ?? todayOslo(),
  minutes: parseTime(params.get("time")) ?? num("minutes", 14 * 60),
  playing: false,
  quality: (params.get("q") === "fast" || params.get("q") === "ultra" ? params.get("q") : "high") as QualityMode,
  trackpad: preferTrackpad(),
  moveView: null,
  zoomBy: null,
  selection: null,
  annotations: [],
  povRequest: null,
  focusRequest: params.get("room") ? { room: params.get("room")!, nonce: 1 } : null,
  panel: null,
  measureMode: false,
  helpOpen: false,
  galleryCategory: params.get("cat") ?? "all",
  chrome: params.get("chrome") !== "0",
  viewpoint: params.get("vp"),
  cam: params.get("cam"),
  set: (p) => set(p),
}));

/** Speil tilstand til URL-en (delbare lenker, reproduserbare skjermbilder). */
let urlTimer: ReturnType<typeof setTimeout> | undefined;
useApp.subscribe((s, previous) => {
  if (s.trackpad !== previous.trackpad) {
    try {
      localStorage.setItem("boligdesign:trackpad", s.trackpad ? "1" : "0");
    } catch {
      /* privat modus */
    }
  }
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const p = new URLSearchParams();
    if (s.homeId) p.set("home", s.homeId);
    if (s.versionId) p.set("v", s.versionId);
    p.set("view", s.view);
    if (s.levelId) p.set("level", s.levelId);
    p.set("walls", s.wallMode);
    p.set("date", s.date);
    p.set("time", fmtMinutes(s.minutes));
    if (!s.showLabels) p.set("labels", "0");
    if (!s.showAnnotations) p.set("notes", "0");
    if (s.lightsOn !== "auto") p.set("lights", s.lightsOn);
    if (s.quality !== "high") p.set("q", s.quality);
    if (!s.showFurniture) p.set("furniture", "0");
    if (!s.showDims) p.set("dims", "0");
    if (s.view === "gallery" && s.galleryCategory !== "all") p.set("cat", s.galleryCategory);
    const url = `${location.pathname}?${p.toString()}`;
    if (url !== location.pathname + location.search) history.replaceState(null, "", url);
  }, 250);
});

export function usePanel(name: NonNullable<AppState["panel"]>) {
  const open = useApp((s) => s.panel === name);
  const set = useApp((s) => s.set);
  return { open, toggle: () => set({ panel: open ? null : name }), close: () => set({ panel: null }) };
}

export function resetCamera() {
  useApp.getState().set({
    focusRequest: { nonce: Date.now() }, povRequest: null, viewpoint: null, cam: null,
    selection: null, panel: null, moveView: null,
  });
}
