import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, usePanel } from "../state/store";
import { useData } from "../state/data";
import { deriveCriteria } from "../search/criteria";
import { useActiveHome } from "../scene/useHome";
import { Icon } from "./icons";
import { toast } from "./screenshot";
import { exportHome, importHomeFile } from "./homeShare";

/** Bytt til en bestemt bolig (og valgfri versjon). Nullstiller valg, kamera og annotasjoner. */
export function switchHome(homeId: string, showToast = false, versionId = "") {
  const homes = useData.getState().homes;
  const idx = homes.findIndex((h) => h.id === homeId);
  if (idx < 0) return;
  const target = homes[idx];
  const s = useApp.getState();
  const nextVersion = versionId || "";
  if (target.id !== s.homeId) {
    s.set({
      homeId: target.id,
      versionId: nextVersion,
      levelId: "",
      selection: null,
      annotations: [],
      focusRequest: null,
      viewpoint: null,
      povRequest: null,
      cam: null,
    });
  } else if (nextVersion && nextVersion !== s.versionId) {
    s.set({
      versionId: nextVersion,
      levelId: "",
      selection: null,
      focusRequest: null,
      viewpoint: null,
      povRequest: null,
      cam: null,
    });
  }
  if (showToast) {
    const label = nextVersion ? `${target.meta.name} (${nextVersion})` : `${target.meta.name} (${idx + 1}/${homes.length})`;
    toast(label);
  }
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

/** Øverst til venstre: bolig + versjon, med søk, versjons-submeny (→/←) og deling. */
export function ProjectMenu() {
  const homes = useData((d) => d.homes);
  const { entry, version, home } = useActiveHome();
  const { open, toggle, close } = usePanel("project");
  const fileInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const verRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [subHomeId, setSubHomeId] = useState<string | null>(null);
  const [subFocus, setSubFocus] = useState(false);
  const [verCursor, setVerCursor] = useState(0);
  const [subTop, setSubTop] = useState(0);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return homes;
    return homes.filter((h) => {
      const hay = `${h.meta.name} ${h.id} ${h.meta.description ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [homes, q]);

  const subEntry = useMemo(
    () => (subHomeId ? filtered.find((h) => h.id === subHomeId) ?? null : null),
    [filtered, subHomeId],
  );
  const subVersions = useMemo(
    () => (subEntry ? [...subEntry.versions].reverse() : []),
    [subEntry],
  );

  // Nullstill og fokuser søkefelt når menyen åpnes
  useEffect(() => {
    if (!open) {
      setSubHomeId(null);
      setSubFocus(false);
      return;
    }
    setQuery("");
    const activeIdx = homes.findIndex((h) => h.id === entry?.id);
    setCursor(activeIdx >= 0 ? activeIdx : 0);
    setSubHomeId(null);
    setSubFocus(false);
    setVerCursor(0);
    requestAnimationFrame(() => searchInput.current?.focus());
  }, [open, entry?.id, homes]);

  // Ved søk: hopp til første treff og lukk submeny
  useEffect(() => {
    if (!open || !q) return;
    setCursor(0);
    setSubHomeId(null);
    setSubFocus(false);
  }, [open, q]);

  useEffect(() => {
    if (!open) return;
    rowRefs.current[cursor]?.scrollIntoView({ block: "nearest" });
  }, [open, cursor]);

  useEffect(() => {
    if (!open || !subFocus) return;
    verRefs.current[verCursor]?.scrollIntoView({ block: "nearest" });
  }, [open, subFocus, verCursor]);

  if (!entry || !home) return null;

  const facts = open ? deriveCriteria(home) : null;
  let factsLabel = "";
  if (facts) {
    const unit = home.braI ? "BRA-i" : "inne";
    factsLabel = `${facts.area} m² ${unit}`;
    if (facts.outdoor) factsLabel += ` · ${facts.outdoorArea} m² ute`;
  }

  const measureSubTop = (rowIdx: number) => {
    const popEl = popRef.current;
    const rowEl = rowRefs.current[rowIdx];
    if (!popEl || !rowEl) return;
    const popRect = popEl.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    setSubTop(Math.max(0, Math.round(rowRect.top - popRect.top - 8)));
  };

  const openSubmenuFor = (rowIdx: number, focusSub: boolean) => {
    const target = filtered[rowIdx];
    if (!target || target.versions.length <= 1) {
      setSubHomeId(null);
      setSubFocus(false);
      return;
    }
    measureSubTop(rowIdx);
    setSubHomeId(target.id);
    setSubFocus(focusSub);
    const reversed = [...target.versions].reverse();
    const activeVIdx = target.id === entry.id ? reversed.findIndex((v) => v.id === version?.id) : 0;
    setVerCursor(activeVIdx >= 0 ? activeVIdx : 0);
  };

  const selectHomeAndClose = (homeId: string, versionId = "") => {
    switchHome(homeId, true, versionId);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (subFocus && subEntry && subVersions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setVerCursor((c) => (c + 1) % subVersions.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setVerCursor((c) => (c - 1 + subVersions.length) % subVersions.length);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSubFocus(false);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const v = subVersions[verCursor] ?? subVersions[0];
        if (v) selectHomeAndClose(subEntry.id, v.id);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        const next = (cursor + 1) % filtered.length;
        setCursor(next);
        if (subHomeId) openSubmenuFor(next, false);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        const next = (cursor - 1 + filtered.length) % filtered.length;
        setCursor(next);
        if (subHomeId) openSubmenuFor(next, false);
      }
    } else if (e.key === "ArrowRight") {
      const el = e.currentTarget;
      const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
      const target = filtered[cursor];
      if (atEnd && target && target.versions.length > 1) {
        e.preventDefault();
        openSubmenuFor(cursor, true);
      }
    } else if (e.key === "ArrowLeft" && subHomeId) {
      e.preventDefault();
      setSubHomeId(null);
      setSubFocus(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[cursor] ?? filtered[0];
      if (target) selectHomeAndClose(target.id);
    }
  };

  return (
    <div className="project" data-panel="project">
      <button className="project-trigger" onClick={toggle} aria-expanded={open} title={entry.meta.name}>
        <img src="/boligdesign.svg" width="22" height="22" alt="Boligdesign" />
        <span className="project-name">{entry.meta.name}</span>
        {entry.versions.length > 1 && <span className="dim">{version?.id}</span>}
        <Icon.chevron />
      </button>
      {open && (
        <div className="project-menu-wrap">
          <div className={`popover project-pop ${subFocus ? "sub-active" : ""}`} ref={popRef}>
            <div className="project-search">
              <Icon.search />
              <input
                ref={searchInput}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSubFocus(false);
                }}
                onKeyDown={onKeyDown}
                placeholder="Søk bolig…"
                aria-label="Søk bolig"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="project-search-clear"
                  aria-label="Tøm søk"
                  onClick={() => {
                    setQuery("");
                    searchInput.current?.focus();
                  }}
                >
                  <Icon.close />
                </button>
              )}
            </div>

            <div className="project-scroll">
              <div className="project-sec">
                <div className="project-sec-head">
                  <span className="eyebrow">Boliger</span>
                  <button
                    className="project-action"
                    onClick={() => fileInput.current?.click()}
                    title="Importer .bolig-fil (eller dra og slipp i vinduet)"
                  >
                    <Icon.upload />
                    <span>Importer</span>
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".bolig,.zip"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      close();
                      void importHomeFile(file);
                    }}
                  />
                </div>
                <div className="home-list" role="listbox" aria-label="Boliger">
                  {filtered.length === 0 && <div className="home-empty">Ingen boliger matcher «{query.trim()}»</div>}
                  {filtered.map((h, i) => {
                    const active = h.id === entry.id;
                    const focused = i === cursor;
                    const multi = h.versions.length > 1;
                    const subOpenHere = subEntry?.id === h.id;
                    const origIdx = homes.findIndex((x) => x.id === h.id);
                    return (
                      <div
                        ref={(el) => {
                          rowRefs.current[i] = el;
                        }}
                        className={`home-row ${active ? "active" : ""} ${focused ? "on" : ""} ${subOpenHere ? "sub-open" : ""}`}
                        role="option"
                        aria-selected={focused}
                        aria-haspopup={multi ? "menu" : undefined}
                        aria-expanded={multi ? subOpenHere : undefined}
                        key={h.id}
                        onMouseEnter={() => {
                          setCursor(i);
                          if (multi) openSubmenuFor(i, false);
                          else {
                            setSubHomeId(null);
                            setSubFocus(false);
                          }
                        }}
                      >
                        <button className="home-pick" onClick={() => selectHomeAndClose(h.id)}>
                          <span className="mono home-idx">{origIdx >= 0 && origIdx < 9 ? origIdx + 1 : ""}</span>
                          <span className="home-title">{h.meta.name}</span>
                          {multi && (
                            <span className="mono home-count" title="Trykk → for versjoner">
                              {h.versions.length}v
                            </span>
                          )}
                        </button>
                        {h.meta.finnUrl && (
                          <a
                            className="home-finn"
                            href={h.meta.finnUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Åpne FINN-annonsen for ${h.meta.name} i ny fane`}
                            title="Åpne på FINN"
                          >
                            FINN <span aria-hidden="true">↗</span>
                          </a>
                        )}
                        {multi && (
                          <button
                            type="button"
                            className="home-sub-btn"
                            aria-label={`Vis versjoner av ${h.meta.name}`}
                            title="Versjoner (→)"
                            onClick={() => openSubmenuFor(i, true)}
                          >
                            <Icon.chevron />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="project-foot">
              <span className="project-facts">{factsLabel}</span>
              <button
                className="project-action"
                onClick={() => {
                  close();
                  void exportHome(entry.id);
                }}
                title={`Eksporter ${entry.meta.name} som .bolig-fil`}
              >
                <Icon.download />
                <span>Eksporter</span>
              </button>
            </div>
          </div>

          {subEntry && subVersions.length > 1 && (
            <div
              className={`popover project-sub ${subFocus ? "focused" : ""}`}
              style={{ top: subTop }}
              role="menu"
              aria-label={`Versjoner av ${subEntry.meta.name}`}
            >
              <div className="project-sub-head">
                <button
                  type="button"
                  className="project-sub-back"
                  onClick={() => {
                    setSubFocus(false);
                    setSubHomeId(null);
                    searchInput.current?.focus();
                  }}
                  title="Tilbake (←)"
                >
                  ←
                </button>
                <span className="eyebrow">Versjoner</span>
                <span className="project-sub-name">{subEntry.meta.name}</span>
              </div>
              <div className="ver-list">
                {subVersions.map((v, vi) => {
                  const isCurrent = subEntry.id === entry.id && v.id === version?.id;
                  const isFocused = subFocus && vi === verCursor;
                  const notes = v.version.notes?.trim() ?? "";
                  return (
                    <button
                      key={v.id}
                      ref={(el) => {
                        verRefs.current[vi] = el;
                      }}
                      className={`ver-pick ${isCurrent ? "current" : ""} ${isFocused ? "on" : ""}`}
                      role="menuitem"
                      title={notes || undefined}
                      onMouseEnter={() => {
                        setSubFocus(true);
                        setVerCursor(vi);
                      }}
                      onClick={() => selectHomeAndClose(subEntry.id, v.id)}
                    >
                      <span className="mono ver-id">{v.id}</span>
                      <span className="ver-main">
                        <span className="ver-head">
                          <span className="ver-name">{v.version.name}</span>
                          {v.version.createdAt && <span className="mono ver-date">{v.version.createdAt.slice(5)}</span>}
                        </span>
                        {notes && <span className="ver-notes">{notes}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
