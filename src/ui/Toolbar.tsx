import { useShallow } from "zustand/react/shallow";
import { useApp, usePanel, type WallMode } from "../state/store";
import { Icon } from "./icons";
import { saveScreenshot } from "./screenshot";

const WALLS: { id: WallMode; label: string; icon: () => React.ReactElement }[] = [
  { id: "full", label: "Hele vegger", icon: Icon.wallsFull },
  { id: "cut", label: "Kuttede vegger", icon: Icon.wallsCut },
  { id: "none", label: "Uten vegger", icon: Icon.wallsNone },
];

function Tool({ on, title, onClick, children }: { on?: boolean; title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`tool ${on ? "on" : ""}`} onClick={onClick} data-tip={title} aria-label={title} aria-pressed={on}>
      {children}<span className="tool-label">{title.split(" (")[0]}</span>
    </button>
  );
}

/** Høyre kant: visningsvalg som ikoner. */
export function Toolbar() {
  const s = useApp(useShallow(({ view, levelId, wallMode, showFurniture, showDims, showLabels, showAnnotations, lightsOn, quality, set }) =>
    ({ view, levelId, wallMode, showFurniture, showDims, showLabels, showAnnotations, lightsOn, quality, set })));
  const { open, toggle } = usePanel("tools");
  const floor = s.view !== "pov" && s.levelId !== "all";
  const lightsNext = { auto: "on", on: "off", off: "auto" } as const;
  const lightsLabel = { auto: "Lamper: automatisk", on: "Lamper: på", off: "Lamper: av" };
  return (
    <div data-panel="tools">
      <button className="panel-trigger tools-trigger" aria-expanded={open} onClick={toggle} aria-label="Visningsvalg">
        <Icon.settings /><span>Verktøy</span>
      </button>
      <div className={`toolbar ${open ? "open" : ""}`}>
        {floor && (
          <div className="tool-group wall-tools">
            {WALLS.map((w) => (
              <Tool key={w.id} on={s.wallMode === w.id} title={`${w.label} (V)`} onClick={() => s.set({ wallMode: w.id })}>
                <w.icon />
              </Tool>
            ))}
          </div>
        )}
        <div className="tool-group">
          <Tool on={s.showFurniture} title="Møbler (F)" onClick={() => s.set({ showFurniture: !s.showFurniture })}>
            <Icon.furniture />
          </Tool>
          {floor && <Tool on={s.showDims} title="Mål og arealer (M)" onClick={() => s.set({ showDims: !s.showDims })}>
            <Icon.dims />
          </Tool>}
          {floor && <Tool on={s.showLabels} title="Romnavn (L)" onClick={() => s.set({ showLabels: !s.showLabels })}>
            <Icon.labels />
          </Tool>}
          <Tool on={s.showAnnotations} title="Notater (N)" onClick={() => s.set({ showAnnotations: !s.showAnnotations })}>
            <Icon.notes />
          </Tool>
          <Tool on={s.lightsOn !== "off"} title={lightsLabel[s.lightsOn]} onClick={() => s.set({ lightsOn: lightsNext[s.lightsOn] })}>
            <span className={`lamp-state ${s.lightsOn}`}>
              <Icon.lamp />
            </span>
          </Tool>
        </div>
        <div className="tool-group">
          <Tool on={s.quality === "high"} title="Høy kvalitet (skygger, AO)" onClick={() => s.set({ quality: s.quality === "high" ? "fast" : "high" })}>
            <Icon.quality />
          </Tool>
          <Tool title="Kopier bilde + kontekst til chat (P · Shift+P for kun bilde)" onClick={saveScreenshot}>
            <Icon.camera />
          </Tool>
        </div>
      </div>
    </div>
  );
}
