import { useEffect, useRef, useState } from "react";
import { Scene } from "./scene/Scene";
import { Inspector } from "./ui/Inspector";
import { Help } from "./ui/Help";
import { Compass } from "./ui/Compass";
import { cycleHome, ProjectMenu, switchHome } from "./ui/ProjectMenu";
import { BoligDropOverlay, HomeImportDialog, useImportedHomeSwitch } from "./ui/homeShare";
import { HomeLoader } from "./ui/HomeLoader";
import { switchView, ViewSwitch } from "./ui/ViewSwitch";
import { BuildingNav } from "./ui/BuildingNav";
import { Toolbar } from "./ui/Toolbar";
import { Timeline } from "./ui/Timeline";
import { copyRawScreenshot, saveScreenshot, useScreenshotPreview, useToast } from "./ui/screenshot";
import { SearchPanel } from "./ui/SearchPanel";
import { MapPanel } from "./ui/MapPanel";
import { DimensionsPanel } from "./ui/DimensionsPanel";
import { Icon } from "./ui/icons";
import { resetCamera, useApp, usePanel, type WallMode } from "./state/store";
import { useActiveHome } from "./scene/useHome";
import { useAnnotationSync } from "./ui/annotations";
import { useData } from "./state/data";
import { useSceneLoad } from "./state/sceneLoad";
import { useSceneError } from "./scene/SceneErrorBoundary";

const WALL_CYCLE: WallMode[] = ["full", "cut", "none"];

function useShortcuts() {
  useEffect(() => {
    const dismiss = (e: PointerEvent) => {
      const { panel, set } = useApp.getState();
      if (panel && !(e.target as Element)?.closest?.(`[data-panel="${panel}"]`)) set({ panel: null });
    };
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      const k = e.key.toLowerCase();
      if (s.helpOpen || (e.target as HTMLElement)?.closest?.("dialog")) return;
      if (k === "escape" && (s.panel || s.measureMode)) {
        s.set({ panel: null, measureMode: false });
        return;
      }
      if ((e.target as HTMLElement)?.closest?.("input, textarea, select") || e.metaKey || e.ctrlKey) return;
      if (s.panel === "project" && /^[1-9]$/.test(k)) {
        const target = useData.getState().homes[Number(k) - 1];
        if (target) {
          switchHome(target.id, true);
          s.set({ panel: null });
          return;
        }
      }
      if (k === "0") resetCamera();
      else if (k === "+" || k === "=") s.zoomBy?.(1.25);
      else if (k === "-") s.zoomBy?.(0.8);
      else if (k === "1") switchView("plan");
      else if (k === "2") switchView("orbit");
      else if (k === "3") switchView("pov");
      else if (k === ",") cycleHome(-1);
      else if (k === ".") cycleHome(1);
      else if (k === "b") {
        e.preventDefault();
        s.set({ panel: s.panel === "project" ? null : "project", chrome: true });
      }
      else if (k === "k") {
        const homes = useData.getState().homes;
        const entry = homes.find((h) => h.id === s.homeId) ?? homes[0];
        const ver = entry?.versions.find((v) => v.id === s.versionId) ?? entry?.versions[entry.versions.length - 1];
        if (ver?.version.home.location) s.set({ panel: s.panel === "map" ? null : "map", chrome: true });
      }
      else if (k === "h") s.set({ chrome: !s.chrome, panel: null });
      else if (k === "v") s.set({ wallMode: WALL_CYCLE[(WALL_CYCLE.indexOf(s.wallMode) + 1) % 3] });
      else if (k === "m") s.set({ showDims: !s.showDims });
      else if (k === "r") s.set({ measureMode: !s.measureMode, selection: null });
      else if (k === "i") s.set({ panel: s.panel === "dims" ? null : "dims", chrome: true });
      else if (k === "f") s.set({ showFurniture: !s.showFurniture });
      else if (k === "l") s.set({ showLabels: !s.showLabels });
      else if (k === "n") s.set({ showAnnotations: !s.showAnnotations });
      else if (k === "p") {
        e.preventDefault();
        if (!e.repeat) void (e.shiftKey ? copyRawScreenshot() : saveScreenshot());
      } else if (k === " " && s.view !== "pov" && !(e.target as HTMLElement)?.closest?.("button, a, summary")) {
        e.preventDefault();
        s.set({ playing: !s.playing });
      } else if (k === "[") s.set({ minutes: (s.minutes + 1440 - 15) % 1440 });
      else if (k === "]") s.set({ minutes: (s.minutes + 15) % 1440 });
      else if (k === "?") s.set({ helpOpen: true, chrome: true, panel: null });
      else if (k === "escape") s.set({ selection: null, helpOpen: false, chrome: true });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", dismiss);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", dismiss);
    };
  }, []);
}

function CameraTools() {
  const view = useApp((s) => s.view);
  const move = useApp((s) => s.moveView === view);
  const zoom = useApp((s) => s.zoomBy);
  const set = useApp((s) => s.set);
  const inside = view === "pov";
  return (
    <nav className="camera-tools" aria-label="Kamerastyring">
      {view !== "plan" && (
        <>
          <button aria-pressed={!move} onClick={() => set({ moveView: null })} title="Hold Option og dra for å rotere">
            {inside ? "Se rundt" : "Roter"} <kbd>⌥</kbd>
          </button>
          <button aria-pressed={move} onClick={() => set({ moveView: view })} title="Hold Cmd og dra for å flytte">
            {inside ? "Gå" : "Flytt"} <kbd>⌘</kbd>
          </button>
          <span className="divider" />
        </>
      )}
      <button className="zoom" onClick={() => zoom?.(0.8)} title="Zoom ut (−)" aria-label="Zoom ut">−</button>
      <button onClick={resetCamera} title="Tilpass utsnitt (0)" aria-label="Tilpass utsnitt"><Icon.fit /></button>
      <button className="zoom" onClick={() => zoom?.(1.25)} title="Zoom inn (+)" aria-label="Zoom inn">+</button>
    </nav>
  );
}

function Toast() {
  const { text, n } = useToast();
  const loading = useSceneLoad((s) => Boolean(s.loading?.isSwitch));
  if (!text || loading) return null;
  return (
    <div key={n} className="toast">
      {text}
    </div>
  );
}

function ScreenshotPreview() {
  const image = useScreenshotPreview((s) => s.image);
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!image) return;
    const src = URL.createObjectURL(image);
    setUrl(src);
    dialog.current?.showModal();
    return () => URL.revokeObjectURL(src);
  }, [image]);
  if (!image) return null;
  return (
    <dialog className="help-backdrop" ref={dialog} aria-label="Skjermbilde" onClose={() => useScreenshotPreview.setState({ image: null })}>
      <form method="dialog" className="help screenshot-preview">
        <h2>Skjermbilde</h2>
        <p>Nettleseren tillot ikke automatisk kopiering. Høyreklikk på bildet og velg «Kopier bilde».</p>
        <img src={url || undefined} alt="Gjeldende kamerautsikt" />
        <a download="boligdesign.png" href={url}>Last ned PNG</a>
        <button className="primary">Lukk</button>
      </form>
    </dialog>
  );
}

function ErrorBanner() {
  const error = useSceneError((s) => s.error);
  if (!error) return null;
  return (
    <div className="error-banner">
      <b>Feil i boligfila – scenen venter på neste lagring.</b>
      <pre>{error}</pre>
    </div>
  );
}

function TopRight() {
  const set = useApp((s) => s.set);
  const { entry, home } = useActiveHome();
  const search = usePanel("search");
  const map = usePanel("map");
  const dims = usePanel("dims");
  const hasLocation = !!home?.location;
  return (
    <div className="topright">
      <button data-panel="dims" className={`text-btn ${dims.open ? "on" : ""}`} onClick={dims.toggle} aria-expanded={dims.open} aria-label="Mål" title="Måloversikt og møbler (I)">
        <Icon.table /><span>Mål</span>
      </button>
      {hasLocation && (
        <button data-panel="map" className={`text-btn ${map.open ? "on" : ""}`} onClick={map.toggle} aria-expanded={map.open} aria-label="Kart" title="Nabolagskart (K)">
          <Icon.map /><span>Kart</span>
        </button>
      )}
      <button data-panel="search" className={`text-btn ${search.open ? "on" : ""}`} onClick={search.toggle} aria-expanded={search.open} aria-label="Boligsøk" title="Boligsøk">
        <Icon.search /><span>Boligsøk</span>
      </button>
      {search.open && <SearchPanel key={entry?.id} onClose={search.close} />}
      <button className="text-btn" onClick={() => set({ helpOpen: true, panel: null })} aria-label="Hjelp" title="Hjelp (?)">
        <Icon.help /><span>Hjelp</span>
      </button>
      <button className="text-btn" onClick={() => set({ chrome: false, panel: null })} aria-label="Skjul meny" title="Skjul meny (H)">
        <Icon.hide /><span>Skjul</span>
      </button>
    </div>
  );
}

export function App() {
  useShortcuts();
  const chrome = useApp((s) => s.chrome);
  const view = useApp((s) => s.view);
  const set = useApp((s) => s.set);
  const panel = useApp((s) => s.panel);
  const homes = useData((s) => s.homes);
  const { entry, version, home } = useActiveHome();
  useAnnotationSync(entry?.id);
  useImportedHomeSwitch();

  useEffect(() => {
    const s = useApp.getState();
    if (entry && s.homeId !== entry.id) s.set({ homeId: entry.id });
    if (version && s.versionId !== version.id) s.set({ versionId: version.id });
  }, [entry?.id, version?.id]);

  if (!homes.length && view !== "gallery") {
    return (
      <div className="empty">
        <h1>Ingen boliger ennå</h1>
        <p>Beskriv boligen i chatten, så tegner AI-en et første utkast.</p>
      </div>
    );
  }

  const gallery = view === "gallery";
  return (
    <div className={`app view-${view} ${chrome ? "" : "no-chrome"}`}>
      <Scene />
      <ErrorBanner />
      <HomeLoader />
      <Toast />
      <ScreenshotPreview />
      <HomeImportDialog />
      <BoligDropOverlay />
      {chrome && !gallery && (
        <>
          <div className="home-nav">
            <ProjectMenu />
            <BuildingNav />
          </div>
          <ViewSwitch />
          <TopRight />
          <Inspector />
          <Toolbar />
          <Compass />
          <Timeline />
          <CameraTools />
          <Help />
        </>
      )}
      {!chrome && !gallery && (
        <button className="show-hud" onClick={() => set({ chrome: true })} title="Vis grensesnitt (H)">
          Vis meny
        </button>
      )}
      {panel === "map" && home?.location && <MapPanel key={entry?.id} onClose={() => set({ panel: null })} />}
      {panel === "dims" && <DimensionsPanel onClose={() => set({ panel: null })} />}
    </div>
  );
}
