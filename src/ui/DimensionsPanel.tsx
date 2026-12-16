import { useMemo, useState } from "react";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import { useActiveHome, useProps } from "../scene/useHome";
import { buildDimensionsAudit, fmtCm, fmtDimsCm, fmtM, formatDimensionsMarkdown, type ItemAudit } from "../scene/dimensions";
import { len2 } from "../model/geometry";
import { wallThickness } from "../scene/architecture";
import { Icon } from "./icons";
import { toast } from "./screenshot";

const fmtArea = (n: number) => `${n.toFixed(2).replace(".", ",")} m²`;

export function DimensionsPanel({ onClose }: { onClose: () => void }) {
  const { entry, version, home } = useActiveHome();
  const props = useProps(entry?.id);
  const propGen = useData((s) => s.propGeneration);
  const set = useApp((s) => s.set);
  const view = useApp((s) => s.view);
  const [tab, setTab] = useState<"items" | "rooms">("items");
  const [query, setQuery] = useState("");

  const audit = useMemo(() => (home ? buildDimensionsAudit(home, props, propGen) : null), [home, props, propGen]);
  if (!home || !entry || !version || !audit) return null;

  const q = query.trim().toLowerCase();
  const matchesItem = (it: ItemAudit, roomName: string) => {
    if (!q) return true;
    return (
      it.name.toLowerCase().includes(q) ||
      it.item.id.toLowerCase().includes(q) ||
      it.prop.toLowerCase().includes(q) ||
      roomName.toLowerCase().includes(q)
    );
  };

  const selectItem = (it: ItemAudit) => {
    const nextView = view === "pov" ? "orbit" : view;
    set({
      view: nextView,
      levelId: it.levelId,
      selection: { kind: "item", level: it.levelId, id: it.item.id },
      panel: null,
      measureMode: false,
    });
  };

  const selectRoom = (levelId: string, roomId: string) => {
    const nextView = view === "pov" ? "orbit" : view;
    set({
      view: nextView,
      levelId,
      selection: { kind: "room", level: levelId, id: roomId },
      focusRequest: { room: roomId, nonce: Date.now() },
      panel: null,
      measureMode: false,
    });
  };

  const copyMarkdown = async () => {
    const md = formatDimensionsMarkdown(entry.meta.name, version.id, home, props, propGen);
    try {
      await navigator.clipboard.writeText(md);
      toast("Måloversikt kopiert (Markdown)");
    } catch {
      toast("Kunne ikke kopiere måloversikt");
    }
  };

  const totalItems = audit.rooms.reduce((sum, r) => sum + r.items.length, 0) + audit.unassigned.length;

  return (
    <div className="map-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="dims-modal" data-panel="dims" aria-label="Mål og møbler">
        <header className="dims-head">
          <div>
            <h2>Mål &amp; møbler</h2>
            <p className="dims-sub">
              {entry.meta.name} · {version.id} · {audit.rooms.length} rom · {totalItems} objekter
            </p>
          </div>
          <div className="dims-head-actions">
            <button className="dims-copy-btn" onClick={copyMarkdown} title="Kopier alle rom- og møbelmål som Markdown">
              <Icon.copy /> Kopier tabell
            </button>
            <button className="insp-close" onClick={onClose} aria-label="Lukk" title="Lukk (Esc)">
              ×
            </button>
          </div>
        </header>

        <div className="dims-toolbar">
          <div className="dims-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "items"} className={tab === "items" ? "on" : ""} onClick={() => setTab("items")}>
              Møbler per rom
            </button>
            <button role="tab" aria-selected={tab === "rooms"} className={tab === "rooms" ? "on" : ""} onClick={() => setTab("rooms")}>
              Rom &amp; vegger
            </button>
          </div>
          <input
            type="search"
            className="dims-search"
            placeholder="Søk rom, møbel eller ID …"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="dims-body">
          {tab === "items" && (
            <>
              <p className="dims-note">
                Viser eksakte yttermål <b>B × D × H</b> (uavhengig av rotasjon). Klikk et møbel for å markere det og se fri passasje i modellen.
              </p>
              {audit.rooms.map((rm) => {
                const filtered = rm.items.filter((it) => matchesItem(it, rm.room.name));
                if (!filtered.length) return null;
                return (
                  <div key={`${rm.levelId}-${rm.room.id}`} className="dims-group">
                    <div className="dims-group-head">
                      <button className="dims-room-link" onClick={() => selectRoom(rm.levelId, rm.room.id)}>
                        {rm.room.name}
                      </button>
                      <span className="dims-room-meta">
                        {fmtCm(rm.width)} × {fmtCm(rm.length)} · {fmtArea(rm.reportedArea ?? rm.modelArea)}
                      </span>
                    </div>
                    <table className="dims-table">
                      <thead>
                        <tr>
                          <th>Møbel</th>
                          <th>Yttermål (B × D × H)</th>
                          <th>Oppgitt</th>
                          <th>Høyde</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((it) => {
                          const nom = it.dims?.nominal;
                          const nomText =
                            nom && (nom.w !== undefined || nom.d !== undefined)
                              ? `${nom.w !== undefined ? Math.round(nom.w * 100) : "–"} × ${nom.d !== undefined ? Math.round(nom.d * 100) : "–"} cm`
                              : "—";
                          return (
                            <tr key={`${it.levelId}-${it.item.id}`} onClick={() => selectItem(it)} title="Klikk for å markere i modellen">
                              <td>
                                <span className="dims-item-name">{it.name}</span>
                                <code className="dims-item-id">{it.item.id}</code>
                              </td>
                              <td className="mono">{it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—"}</td>
                              <td className="mono muted">{nomText}</td>
                              <td className="mono muted">{it.elevation > 0.01 ? fmtCm(it.elevation) : "gulv"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })}
              {audit.unassigned.filter((it) => matchesItem(it, "Øvrig")).length > 0 && (
                <div className="dims-group">
                  <div className="dims-group-head">
                    <span>Øvrig</span>
                  </div>
                  <table className="dims-table">
                    <thead>
                      <tr>
                        <th>Møbel</th>
                        <th>Yttermål (B × D × H)</th>
                        <th>Høyde</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.unassigned
                        .filter((it) => matchesItem(it, "Øvrig"))
                        .map((it) => (
                          <tr key={`${it.levelId}-${it.item.id}`} onClick={() => selectItem(it)}>
                            <td>
                              <span className="dims-item-name">{it.name}</span>
                              <code className="dims-item-id">{it.item.id}</code>
                            </td>
                            <td className="mono">{it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—"}</td>
                            <td className="mono muted">{it.elevation > 0.01 ? fmtCm(it.elevation) : "gulv"}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === "rooms" && (
            <>
              <div className="dims-group">
                <div className="dims-group-head">
                  <span>Rom</span>
                  <span className="dims-room-meta">Innvendige mål i modellen</span>
                </div>
                <table className="dims-table">
                  <thead>
                    <tr>
                      <th>Rom</th>
                      <th>B × L</th>
                      <th>Modell</th>
                      <th>Oppgitt</th>
                      <th>Takhøyde</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.rooms
                      .filter((r) => !q || r.room.name.toLowerCase().includes(q) || r.room.id.toLowerCase().includes(q))
                      .map((r) => {
                        const diff = r.reportedArea !== undefined ? Math.abs(r.modelArea - r.reportedArea) : 0;
                        return (
                          <tr key={`${r.levelId}-${r.room.id}`} onClick={() => selectRoom(r.levelId, r.room.id)}>
                            <td>
                              <span className="dims-item-name">{r.room.name}</span>
                              <code className="dims-item-id">{r.room.id}</code>
                            </td>
                            <td className="mono">
                              {fmtCm(r.width)} × {fmtCm(r.length)}
                            </td>
                            <td className="mono">{fmtArea(r.modelArea)}</td>
                            <td className={`mono ${diff > 0.5 ? "dims-warn" : "muted"}`}>
                              {r.reportedArea !== undefined ? fmtArea(r.reportedArea) : "—"}
                            </td>
                            <td className="mono muted">{r.room.outdoor ? "ute" : fmtM(r.ceilingHeight)}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              <div className="dims-group">
                <div className="dims-group-head">
                  <span>Vegger</span>
                  <span className="dims-room-meta">Senterlinjelengde &amp; tykkelse</span>
                </div>
                <table className="dims-table">
                  <thead>
                    <tr>
                      <th>Vegg</th>
                      <th>Lengde</th>
                      <th>Tykkelse</th>
                      <th>Åpninger</th>
                    </tr>
                  </thead>
                  <tbody>
                    {home.levels.flatMap((l) =>
                      (l.walls ?? [])
                        .filter((w) => !q || w.id.toLowerCase().includes(q))
                        .map((w) => (
                          <tr
                            key={`${l.id}-${w.id}`}
                            onClick={() => {
                              set({
                                view: view === "pov" ? "orbit" : view,
                                levelId: l.id,
                                selection: { kind: "wall", level: l.id, id: w.id },
                                panel: null,
                              });
                            }}
                          >
                            <td>
                              <code className="dims-item-id">{w.id}</code>
                            </td>
                            <td className="mono">{fmtM(len2(w.from, w.to))}</td>
                            <td className="mono muted">{fmtCm(wallThickness(w, home, l))}</td>
                            <td className="muted">{(w.openings ?? []).map((o) => `${o.id} (${Math.round(o.width * 100)} cm)`).join(", ") || "—"}</td>
                          </tr>
                        )),
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
