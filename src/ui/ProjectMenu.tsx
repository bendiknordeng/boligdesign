import { useApp, usePanel } from "../state/store";
import { useData } from "../state/data";
import { deriveCriteria } from "../search/criteria";
import { useActiveHome } from "../scene/useHome";
import { Icon } from "./icons";
import { toast } from "./screenshot";

/** Bytt til en bestemt bolig (nullstiller valg, kamera og annotasjoner). */
export function switchHome(homeId: string, showToast = false) {
  const homes = useData.getState().homes;
  const idx = homes.findIndex((h) => h.id === homeId);
  if (idx < 0) return;
  const target = homes[idx];
  const s = useApp.getState();
  if (target.id !== s.homeId) {
    s.set({
      homeId: target.id,
      versionId: "",
      levelId: "",
      selection: null,
      annotations: [],
      focusRequest: null,
      viewpoint: null,
      povRequest: null,
      cam: null,
    });
  }
  if (showToast) toast(`${target.meta.name} (${idx + 1}/${homes.length})`);
}

/** Bytt til neste (+1) eller forrige (-1) bolig i lista. */
export function cycleHome(delta: 1 | -1) {
  const homes = useData.getState().homes;
  if (homes.length < 2) return;
  const cur = useApp.getState().homeId;
  const idx = homes.findIndex((h) => h.id === cur);
  const next = homes[((idx < 0 ? 0 : idx) + delta + homes.length) % homes.length];
  switchHome(next.id, true);
}

/** Øverst til venstre: bolig + versjon, med meny for å bytte. */
export function ProjectMenu() {
  const set = useApp((s) => s.set);
  const homes = useData((d) => d.homes);
  const { entry, version, home } = useActiveHome();
  const { open, toggle, close } = usePanel("project");
  if (!entry || !home) return null;
  const facts = open && deriveCriteria(home);

  return (
    <div className="project" data-panel="project">
      <button className="project-trigger" onClick={toggle} aria-expanded={open} title={entry.meta.name}>
        <img src="/boligdesign.svg" width="22" height="22" alt="Boligdesign" />
        <span className="project-name">{entry.meta.name}</span>
        {entry.versions.length > 1 && <span className="dim">{version?.id}</span>}
        <Icon.chevron />
      </button>
      {open && (
        <div className="popover project-pop">
          <div className="pop-section">
            <div className="eyebrow">Boliger</div>
            {homes.map((h, i) => (
              <div className="home-row" key={h.id}>
                <button
                  className={`pop-row ${h.id === entry.id ? "on" : ""}`}
                  onClick={() => {
                    switchHome(h.id);
                    if (h.versions.length === 1) close();
                  }}
                >
                  <span>
                    {i < 9 && <span className="mono dim">{i + 1} </span>}
                    {h.meta.name}
                  </span>
                  {h.versions.length > 1 && <span className="mono dim">{h.versions.length} versjoner</span>}
                </button>
                {h.meta.finnUrl && (
                  <a
                    className="home-finn"
                    href={h.meta.finnUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Åpne FINN-annonsen for ${h.meta.name} i ny fane`}
                  >
                    FINN <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
            ))}
          </div>
          <div className="pop-section">
            <div className="eyebrow">Versjoner av {entry.meta.name}</div>
            {[...entry.versions].reverse().map((v) => (
              <button
                key={v.id}
                className={`pop-row version ${v.id === version?.id ? "on" : ""}`}
                onClick={() => {
                  set({ versionId: v.id, levelId: "", selection: null, focusRequest: null, viewpoint: null, povRequest: null, cam: null });
                  close();
                }}
              >
                <span className="mono vid">{v.id}</span>
                <span className="vbody">
                  <span className="vname">{v.version.name}</span>
                  {v.version.notes && <span className="vnotes">{v.version.notes}</span>}
                </span>
                {v.version.createdAt && <span className="mono dim">{v.version.createdAt.slice(5)}</span>}
              </button>
            ))}
          </div>
          {facts && (
            <div className="pop-foot">
              {facts.area} m² {home.braI ? "BRA-i" : "inne"}{facts.outdoor && ` · ${facts.outdoorArea} m² ute`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
