import { useShallow } from "zustand/react/shallow";
import { useMemo, useState } from "react";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import { useActiveHome, useProps } from "../scene/useHome";
import type { Home, Level, MaterialRef, TargetRef, WallFinish } from "../model/types";
import { interiorPoint, len2, pointInPolygon, toWorld } from "../model/geometry";
import { roomClearMetrics } from "../model/areas";
import { swatch } from "../materials/resolve";
import { placeItem } from "../model/placement";
import { levelHeight, openingDefaults, resolveDefaults, wallSides, wallThickness } from "../scene/architecture";
import { fmtCm, fmtDimsCm, itemClearances, itemDimensions, type PropDimensions } from "../scene/dimensions";
import { Icon } from "./icons";
import { toast } from "./screenshot";
import { newId, addAnnotation } from "./annotations";

const fmt = (n: number) => n.toFixed(2).replace(".", ",");
function matName(m: MaterialRef | undefined) {
  if (m === undefined) return "—";
  if (typeof m === "string") return m;
  return JSON.stringify(m);
}

function Mat({ m }: { m: MaterialRef | undefined }) {
  if (m === undefined) return <span className="muted">—</span>;
  return (
    <span className="mat">
      <span className="swatch" style={{ background: swatch(m) }} />
      {matName(m)}
    </span>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="kv">
      <span className="k">{k}</span>
      <span className="v">{children}</span>
    </div>
  );
}

function FinishRows({ label, f }: { label: string; f: WallFinish | null }) {
  if (!f) return <Row k={label}>fasade</Row>;
  return (
    <>
      <Row k={label}>
        <Mat m={f.paint} />
      </Row>
      {f.lower && (
        <Row k=" ↳ nedre sone">
          <Mat m={f.lower.material} /> til {fmt(f.lower.height)} m{f.lower.style ? ` (${f.lower.style})` : ""}
        </Row>
      )}
    </>
  );
}

export function referenceText(home: Home | undefined, homeId: string, versionId: string, t: TargetRef) {
  const parts = [`bolig=${homeId}`, `versjon=${versionId}`];
  if (t.level) parts.push(`etasje=${t.level}`);
  if (t.parent) parts.push(`vegg=${t.parent}`);
  parts.push(`${t.kind}=${t.id}`);
  const level = home?.levels.find((l) => l.id === t.level);
  if (t.kind === "item") {
    const it = level?.items?.find((i) => i.id === t.id);
    if (it) parts.push(`prop=${it.prop}`);
  }
  return `[Boligdesign ${parts.join(" ")}]`;
}

function Details({ home, level, t }: { home: Home; level: Level | undefined; t: TargetRef }) {
  const { entry } = useActiveHome();
  const props = useProps(entry?.id);
  const D = resolveDefaults(home);
  if (t.kind === "room" && level) {
    const r = level.rooms.find((x) => x.id === t.id);
    if (!r) return null;
    const m = roomClearMetrics(home, level, r);
    return (
      <>
        {r.reportedArea !== undefined && <Row k="Oppgitt i tegning">{fmt(r.reportedArea)} m²</Row>}
        <Row k="Netto gulv">{fmt(m.netArea)} m²</Row>
        <Row k="Innvendig B × L">{`${fmtCm(m.clearWidth)} × ${fmtCm(m.clearLength)}`}</Row>
        <Row k="Takhøyde">{r.outdoor ? "ute" : `${fmt(r.ceilingHeight ?? levelHeight(home, level))} m`}</Row>
        <Row k="Gulv">
          <Mat m={r.floor ?? (r.outdoor ? D.outdoorFloorMaterial : D.floorMaterial)} />
        </Row>
        <Row k="Vegger">
          <Mat m={r.walls?.paint ?? r.wallMaterial ?? D.wallFinish.paint} />
        </Row>
        {r.walls?.lower && (
          <Row k=" ↳ nedre sone">
            <Mat m={r.walls.lower.material} /> til {fmt(r.walls.lower.height)} m
          </Row>
        )}
        <Row k="Møbler">{(level.items ?? []).filter((i) => pointInPolygon(placeItem(home, level, i).at, r.polygon)).length}</Row>
      </>
    );
  }
  if (t.kind === "wall" && level) {
    const w = level.walls?.find((x) => x.id === t.id);
    if (!w) return null;
    const s = wallSides(home, level, w);
    return (
      <>
        <Row k="Lengde">{fmt(len2(w.from, w.to))} m</Row>
        <Row k="Tykkelse">{fmt(wallThickness(w, home, level))} m</Row>
        <Row k="Type">{s.exterior ? "yttervegg" : "innervegg"}</Row>
        <Row k="Fra → til">
          ({w.from.join(", ")}) → ({w.to.join(", ")})
        </Row>
        <FinishRows label="Venstre side" f={s.leftFinish} />
        <FinishRows label="Høyre side" f={s.rightFinish} />
        <Row k="Åpninger">{(w.openings ?? []).map((o) => `${o.id} (${o.type})`).join(", ") || "—"}</Row>
      </>
    );
  }
  if (t.kind === "opening" && level) {
    const w = level.walls?.find((x) => x.id === t.parent);
    const o = w?.openings?.find((x) => x.id === t.id);
    if (!o) return null;
    const d = openingDefaults(o, levelHeight(home, level));
    return (
      <>
        <Row k="Type">{o.type}</Row>
        <Row k="Bredde × høyde">
          {fmt(o.width)} × {fmt(d.height)} m
        </Row>
        <Row k="Brystning">{fmt(d.sill)} m</Row>
        <Row k="Posisjon">{fmt(o.at)} m fra veggstart</Row>
        <Row k="Karm">
          <Mat m={o.frame ?? D.windowFrame} />
        </Row>
      </>
    );
  }
  if (t.kind === "item" && level) {
    const it = level.items?.find((x) => x.id === t.id);
    if (!it) return null;
    const def = props.get(it.prop);
    const merged = { ...(def?.params ?? {}), ...(it.params ?? {}) };
    return (
      <>
        <Row k="Prop">
          {def?.name ?? "?"} <span className="muted">({it.prop})</span>
        </Row>
        {it.mount ? (
          <Row k="Montert">
            vegg {it.mount.wall} @ {fmt(it.mount.at)} m
          </Row>
        ) : (
          <Row k="Posisjon">({it.at?.map((v) => fmt(v)).join(", ")})</Row>
        )}
        {def?.description && <p className="desc">{def.description}</p>}
        <div className="params">
          {Object.entries(merged).map(([k, v]) => {
            const overridden = it.params && k in it.params;
            return (
              <div key={k} className={`kv param ${overridden ? "set" : ""}`} title={(def?.docs as Record<string, string> | undefined)?.[k] ?? ""}>
                <span className="k">{k}</span>
                <span className="v">{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
              </div>
            );
          })}
        </div>
      </>
    );
  }
  return null;
}

const KIND_LABEL: Record<string, string> = { room: "Rom", wall: "Vegg", opening: "Åpning", item: "Møbel / objekt", railing: "Rekkverk", ground: "Terreng", note: "Notat" };

export function Inspector() {
  const s = useApp(useShallow(({ selection, annotations, set }) => ({ selection, annotations, set })));
  const { entry, version, home } = useActiveHome();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [more, setMore] = useState(false);
  const props = useProps(entry?.id);
  const propGen = useData((d) => d.propGeneration);
  const t = s.selection;
  const level = home?.levels.find((l) => l.id === t?.level);
  const selectedItem = t?.kind === "item" ? level?.items?.find((i) => i.id === t.id) : undefined;
  const itemDef = selectedItem ? props.get(selectedItem.prop) : undefined;
  const itemDims = useMemo<PropDimensions | null>(
    () => (selectedItem ? itemDimensions(itemDef, selectedItem, propGen) : null),
    [selectedItem, itemDef, propGen],
  );
  const clearances = useMemo(
    () => (home && level && selectedItem ? itemClearances(home, level, selectedItem, props, propGen) : []),
    [home, level, selectedItem, props, propGen],
  );
  if (!t || !home || !entry || !version) return null;
  let name: string | undefined = t.id;
  if (t.kind === "room") name = level?.rooms.find((r) => r.id === t.id)?.name;
  if (t.kind === "item") name = selectedItem?.label ?? itemDef?.name ?? t.id;
  const ref = referenceText(home, entry.id, version.id, t);
  const text = drafts[ref] ?? "";
  const setText = (value: string) => setDrafts((prev) => ({ ...prev, [ref]: value }));
  const existing = s.annotations.filter((a) => a.version === version.id && a.target.level === t.level &&
    a.target.id === t.id && a.target.kind === t.kind && a.target.parent === t.parent);

  const add = async () => {
    if (!text.trim() || saving) return;
    const room = level?.rooms.find((r) => t.kind === "room" && r.id === t.id);
    const point = t.point ?? toWorld(room ? interiorPoint(room.polygon) : [0, 0], (level?.elevation ?? 0) + 0.1);
    setSaving(true);
    try {
      await addAnnotation(entry.id, {
        id: newId(), version: version.id, target: { kind: t.kind, level: t.level, id: t.id, parent: t.parent },
        point, text: text.trim(), status: "open", createdAt: new Date().toISOString(),
      });
      setText("");
      toast("Notat lagret");
    } catch {
      toast("Kunne ikke lagre notatet. Prøv igjen.");
    } finally {
      setSaving(false);
    }
  };

  const summary = summaryFor(home, level, t, itemDims);
  const nominalDiff =
    itemDims?.nominal &&
    ((itemDims.nominal.w !== undefined && Math.abs(itemDims.nominal.w - itemDims.w) > 0.025) ||
      (itemDims.nominal.d !== undefined && Math.abs(itemDims.nominal.d - itemDims.d) > 0.025));

  return (
    <aside className="inspector">
      <div className="insp-top">
        <span className="insp-kind">{KIND_LABEL[t.kind] ?? t.kind}</span>
        <button className="insp-close" onClick={() => s.set({ selection: null })} title="Lukk (Esc)" aria-label="Lukk">
          ×
        </button>
      </div>
      <div className="insp-name">{name}</div>
      {summary && <div className="insp-summary">{summary}</div>}
      {itemDims && (
        <div className="insp-dims">
          <div className="insp-dims-main">
            <span className="k">B × D × H</span>
            <span className="v">{fmtDimsCm(itemDims.w, itemDims.d, itemDims.h)}</span>
          </div>
          {nominalDiff && itemDims.nominal && (
            <div className="insp-dims-sub">
              Oppgitt: {itemDims.nominal.w !== undefined ? fmtCm(itemDims.nominal.w) : "?"} ×{" "}
              {itemDims.nominal.d !== undefined ? fmtCm(itemDims.nominal.d) : "?"}
              {itemDims.nominal.h !== undefined ? ` × ${fmtCm(itemDims.nominal.h)}` : ""}
            </div>
          )}
          {clearances.length > 0 && (
            <div className="insp-clearances" title="Fri avstand til nærmeste vegg eller møbel">
              {clearances.map((c) => {
                const tight = c.dist >= 0.04 && c.dist < 0.6;
                return (
                  <span key={c.dir} className={`clr-chip ${tight ? "tight" : ""}`}>
                    {c.dir}: {c.dist < 0.04 ? "mot vegg" : fmtCm(c.dist)}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
      <div className="insp-actions">
        <button className="insp-more" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? "Skjul detaljer" : "Detaljer"} <Icon.chevron />
        </button>
        <button className="ref-link" title={ref} onClick={async () => {
          try {
            await navigator.clipboard.writeText(ref);
            toast("Referanse kopiert til chat");
          } catch {
            toast("Kunne ikke kopiere referansen");
          }
        }}>
          <Icon.copy /> Kopier referanse
        </button>
      </div>
      {more && (
        <div className="insp-body">
          <Details home={home} level={level} t={t} />
          <code className="insp-id">
            {t.level ? `${t.level} › ` : ""}
            {t.parent ? `${t.parent} › ` : ""}
            {t.id}
          </code>
        </div>
      )}
      {existing.length > 0 && (
        <ul className="insp-notes">
          {existing.map((a) => (
            <li key={a.id} className={a.status}>
              {a.text}
            </li>
          ))}
        </ul>
      )}
      <div className="anno-line">
        <textarea
          placeholder="Skriv et notat …"
          aria-label="Notat"
          disabled={saving}
          value={text}
          rows={text.includes("\n") || text.length > 34 ? 3 : 1}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button className="primary" disabled={!text.trim() || saving} onClick={add}>
          {saving ? "Lagrer …" : "Lagre"}
        </button>
      </div>
    </aside>
  );
}

/** Én linje med det viktigste om elementet. */
function summaryFor(home: Home, level: Level | undefined, t: TargetRef, itemDims?: PropDimensions | null): string | null {
  if (!level) return null;
  if (t.kind === "room") {
    const r = level.rooms.find((x) => x.id === t.id);
    if (!r) return null;
    const m = roomClearMetrics(home, level, r);
    const area = r.reportedArea ?? m.netArea;
    return `${fmtCm(m.clearWidth)} × ${fmtCm(m.clearLength)} · ${fmt(area)} m²${r.outdoor ? " · ute" : ""}`;
  }
  if (t.kind === "wall") {
    const w = level.walls?.find((x) => x.id === t.id);
    if (!w) return null;
    const n = w.openings?.length ?? 0;
    return `${fmt(len2(w.from, w.to))} m · ${fmt(wallThickness(w, home, level) * 100)} cm${n ? ` · ${n} åpning${n > 1 ? "er" : ""}` : ""}`;
  }
  if (t.kind === "opening") {
    const o = level.walls?.find((x) => x.id === t.parent)?.openings?.find((x) => x.id === t.id);
    if (!o) return null;
    const d = openingDefaults(o, levelHeight(home, level));
    return `${fmt(o.width)} × ${fmt(d.height)} m${d.sill > 0 ? ` · brystning ${fmt(d.sill)}` : ""}`;
  }
  if (t.kind === "item") {
    const it = level.items?.find((x) => x.id === t.id);
    if (!it) return null;
    if (itemDims) return `${it.id} · ${it.prop}`;
    const shown = Object.entries(it.params ?? {})
      .filter(([, v]) => typeof v !== "object")
      .slice(0, 3)
      .map(([k, v]) => `${k} ${typeof v === "number" ? fmt(v) : String(v)}`);
    return shown.length ? shown.join(" · ") : it.id;
  }
  return null;
}
