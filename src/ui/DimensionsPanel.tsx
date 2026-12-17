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
const fmtAreaShort = (n: number) => `${n.toFixed(1).replace(".", ",")} m²`;

export function DimensionsPanel({ onClose }: { onClose: () => void }) {
  const { entry, version, home } = useActiveHome();
  const props = useProps(entry?.id);
  const propGen = useData((s) => s.propGeneration);
  const set = useApp((s) => s.set);
  const view = useApp((s) => s.view);
  const [tab, setTab] = useState<"items" | "rooms">("rooms");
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
  const { areas } = audit;
  const primaryBraI = areas.reportedBraI ?? areas.computedBraI;
  const braILabel = areas.reportedBraI !== undefined ? `${Math.round(areas.reportedBraI)} m² BRA-i` : `${fmtAreaShort(areas.computedBraI)} BRA-i`;
  const filteredRooms = audit.rooms.filter((r) => !q || r.room.name.toLowerCase().includes(q) || r.room.id.toLowerCase().includes(q));
  const indoorSum = audit.rooms.filter((r) => !r.room.outdoor).reduce((s, r) => s + r.modelArea, 0);
  const reportedIndoorRooms = audit.rooms.filter((r) => !r.room.outdoor && r.reportedArea !== undefined);
  const reportedIndoorSum =
    reportedIndoorRooms.length === audit.rooms.filter((r) => !r.room.outdoor).length && reportedIndoorRooms.length > 0
      ? reportedIndoorRooms.reduce((s, r) => s + (r.reportedArea ?? 0), 0)
      : undefined;

  return (
    <div className="map-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="dims-modal" data-panel="dims" aria-label="Mål og møbler">
        <header className="dims-head">
          <div>
            <h2>Mål &amp; møbler</h2>
            <p className="dims-sub">
              {entry.meta.name} · {version.id} · {braILabel} · {audit.rooms.length} rom · {totalItems} objekter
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
            <button role="tab" aria-selected={tab === "rooms"} className={tab === "rooms" ? "on" : ""} onClick={() => setTab("rooms")}>
              Rom &amp; areal
            </button>
            <button role="tab" aria-selected={tab === "items"} className={tab === "items" ? "on" : ""} onClick={() => setTab("items")}>
              Møbler per rom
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
          {tab === "rooms" && (
            <>
              <div className="dims-summary" aria-label="Arealoversikt NS 3940">
                <div className="dims-stat dims-stat-primary">
                  <span className="dims-stat-k">BRA-i</span>
                  <strong className="dims-stat-v mono">
                    {areas.reportedBraI !== undefined ? `${Math.round(areas.reportedBraI)} m²` : fmtAreaShort(areas.computedBraI)}
                  </strong>
                  <span className="dims-stat-sub">
                    {areas.reportedBraI !== undefined
                      ? `Modell (NS 3940): ${fmtAreaShort(areas.computedBraI)}`
                      : "Inkl. innvendige vegger"}
                  </span>
                </div>

                <div className="dims-stat">
                  <span className="dims-stat-k">Netto gulv</span>
                  <strong className="dims-stat-v mono">{fmtAreaShort(areas.netIndoorArea)}</strong>
                  <span className="dims-stat-sub">Sum innerom uten vegger</span>
                </div>

                <div className="dims-stat">
                  <span className="dims-stat-k">Innervegger</span>
                  <strong className="dims-stat-v mono">{fmtAreaShort(areas.interiorWallArea)}</strong>
                  <span className="dims-stat-sub">Skillevegger og sjakter</span>
                </div>

                {(areas.outdoorArea > 0.05 || areas.reportedTba !== undefined) && (
                  <div className="dims-stat">
                    <span className="dims-stat-k">TBA (ute)</span>
                    <strong className="dims-stat-v mono">
                      {areas.reportedTba !== undefined ? `${Math.round(areas.reportedTba)} m²` : fmtAreaShort(areas.outdoorArea)}
                    </strong>
                    <span className="dims-stat-sub">
                      {areas.reportedTba !== undefined ? `Modell: ${fmtAreaShort(areas.outdoorArea)}` : "Balkong / terrasse"}
                    </span>
                  </div>
                )}

                {areas.reportedBraE !== undefined && (
                  <div className="dims-stat">
                    <span className="dims-stat-k">BRA-e / total</span>
                    <strong className="dims-stat-v mono">{fmtAreaShort(areas.reportedBraE)}</strong>
                    <span className="dims-stat-sub">BRA totalt: {fmtAreaShort(primaryBraI + areas.reportedBraE)}</span>
                  </div>
                )}
              </div>

              <div className="dims-group">
                <div className="dims-group-head">
                  <span>Rom</span>
                  <span className="dims-room-meta">Netto innvendig vegg-til-vegg</span>
                </div>
                <table className="dims-table">
                  <thead>
                    <tr>
                      <th>Rom</th>
                      <th>Innvendig B × L</th>
                      <th>Netto gulv</th>
                      <th>Oppgitt</th>
                      <th>Takhøyde</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRooms.map((r) => {
                      const diff = r.reportedArea !== undefined ? Math.abs(r.modelArea - r.reportedArea) : 0;
                      const reportedClass = diff > 0.5 ? "dims-warn" : "muted";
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
                          <td className={`mono ${reportedClass}`}>
                            {r.reportedArea !== undefined ? fmtArea(r.reportedArea) : "—"}
                          </td>
                          <td className="mono muted">{r.room.outdoor ? "ute" : fmtM(r.ceilingHeight)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {!q && (
                    <tfoot>
                      <tr className="dims-total-row">
                        <td>Sum innerom</td>
                        <td className="muted">Ekskl. vegger</td>
                        <td className="mono">{fmtArea(indoorSum)}</td>
                        <td className="mono muted">{reportedIndoorSum !== undefined ? fmtArea(reportedIndoorSum) : "—"}</td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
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

          {tab === "items" && (
            <>
              <p className="dims-note">
                Viser eksakte yttermål <b>B × D × H</b> (uavhengig av rotasjon) og faktisk høyde over gulv / fri høyde under taklamper. Klikk et møbel for å se fri passasje.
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
                        {fmtCm(rm.width)} × {fmtCm(rm.length)} · {fmtArea(rm.modelArea)}
                      </span>
                    </div>
                    <table className="dims-table">
                      <thead>
                        <tr>
                          <th>Møbel</th>
                          <th>Yttermål (B × D × H)</th>
                          <th>Spesifisert</th>
                          <th>Plassering</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((it) => (
                          <tr key={`${it.levelId}-${it.item.id}`} onClick={() => selectItem(it)} title="Klikk for å markere i modellen">
                            <td>
                              <span className="dims-item-name">{it.name}</span>
                              <code className="dims-item-id">{it.item.id}</code>
                            </td>
                            <td className="mono">{it.dims ? fmtDimsCm(it.dims.w, it.dims.d, it.dims.h) : "—"}</td>
                            <td className="mono muted">{it.dims?.nominal?.label ?? "—"}</td>
                            <td className="mono muted">{it.placementLabel}</td>
                          </tr>
                        ))}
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
                        <th>Plassering</th>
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
                            <td className="mono muted">{it.placementLabel}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
