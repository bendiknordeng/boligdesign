import { Icon } from "./icons";
import { useApp, type ViewMode, type WallMode } from "../state/store";

const VIEWS: { id: ViewMode; label: string; key: string; icon: () => React.ReactElement }[] = [
  { id: "plan", label: "Plan", key: "1", icon: Icon.plan },
  { id: "orbit", label: "3D", key: "2", icon: Icon.cube },
  { id: "pov", label: "Inne", key: "3", icon: Icon.eye },
];

function nextWallMode(next: ViewMode, prev: ViewMode, current: WallMode): WallMode {
  if (next === "plan") return "cut";
  if (next === "orbit" && prev === "plan") return "full";
  return current;
}

export function switchView(view: ViewMode) {
  const s = useApp.getState();
  if (view === s.view) return;
  s.set({
    view, panel: null,
    selection: view === "pov" ? null : s.selection,
    levelId: view === "pov" && s.levelId === "all" ? "" : s.levelId,
    wallMode: nextWallMode(view, s.view, s.wallMode),
    povRequest: null, viewpoint: null, cam: null,
  });
}

export function ViewSwitch() {
  const view = useApp((s) => s.view);
  return (
    <nav className="viewswitch" aria-label="Visning">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          className={view === v.id ? "on" : ""}
          aria-pressed={view === v.id}
          onClick={() => switchView(v.id)}
          title={`${v.label} (${v.key})`}
        >
          <v.icon /> {v.label}
        </button>
      ))}
    </nav>
  );
}
