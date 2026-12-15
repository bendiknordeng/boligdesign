import { Icon } from "./icons";
import { useApp, usePanel } from "../state/store";
import { useActiveHome, useActiveLevel } from "../scene/useHome";
import { facingToDeg, roomArea } from "../model/geometry";
import { deg2yaw } from "../scene/Cameras";

const area = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 2 });

export function BuildingNav() {
  const set = useApp((s) => s.set);
  const view = useApp((s) => s.view);
  const selection = useApp((s) => s.selection);
  const { open, toggle } = usePanel("rooms");
  const { home } = useActiveHome();
  const { level, levels, all } = useActiveLevel(home);
  if (!home) return null;
  const views = home.viewpoints?.filter((v) => v.level === level?.id) ?? [];
  const floors = [...levels, { id: "all", name: "Hele bygget" }];
  const active = all ? "all" : level?.id;
  const name = level?.name ?? "Hele bygget";

  const selectFloor = (levelId: string) => {
    set({
      levelId, view: levelId === "all" && view === "pov" ? "orbit" : view,
      panel: null, selection: null, viewpoint: null, povRequest: null, focusRequest: { nonce: Date.now() },
    });
  };

  return (
    <div data-panel="rooms">
      <button className="rooms-trigger" aria-expanded={open} onClick={toggle} aria-label={`Etasjer og rom, ${name}`} title="Etasjer, rom og kameravinkler">
        <Icon.layers /><span>{name}</span><Icon.chevron />
      </button>
      {open && (
        <nav className="popover building" aria-label="Etasjer og rom">
          <div className="pop-section">
            <div className="eyebrow">Etasjer</div>
            {floors.map((f) => (
              <button key={f.id} className="nav-row" aria-pressed={active === f.id} onClick={() => selectFloor(f.id)}>
                {f.name}
                {active === f.id && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
          {level && (
            <div className="pop-section">
              <div className="eyebrow">Rom og uteareal</div>
              {level.rooms.map((room) => (
                <button
                  key={room.id}
                  className="nav-row"
                  aria-pressed={selection?.kind === "room" && selection.level === level.id && selection.id === room.id}
                  onClick={() => set({
                    levelId: level.id, panel: null, viewpoint: null, povRequest: null,
                    focusRequest: { room: room.id, nonce: Date.now() },
                    selection: { kind: "room", level: level.id, id: room.id },
                  })}
                >
                  {room.name}
                  <span className="dim">{area.format(roomArea(room))} m²</span>
                </button>
              ))}
            </div>
          )}
          {views.length > 0 && (
            <div className="pop-section">
              <div className="eyebrow">Kameravinkler</div>
              {views.map((v) => (
                <button key={v.id} className="nav-row viewpoint" onClick={() => set({
                  view: "pov", panel: null, selection: null, levelId: v.level, viewpoint: v.id, focusRequest: null,
                  povRequest: {
                    pos: [v.at[0], 0, -v.at[1]], yaw: deg2yaw(facingToDeg(v.look ?? 0)),
                    pitch: v.pitch === undefined ? undefined : (v.pitch * Math.PI) / 180, nonce: Date.now(),
                  },
                })}>
                  <Icon.eye /> {v.name}
                </button>
              ))}
            </div>
          )}
        </nav>
      )}
    </div>
  );
}
