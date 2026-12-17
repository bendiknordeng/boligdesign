/**
 * Eksport og import av bærbare .bolig-filer i UI-et (knapper + dra-og-slipp).
 */
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { toast } from "./screenshot";
import { switchHome } from "./ProjectMenu";
import { useData } from "../state/data";

const IMPORTED_KEY = "boligdesign:importedHome";

interface BundleManifest {
  homeId: string;
  name: string;
  versions: string[];
  hasProps: boolean;
  hasSite: boolean;
  assetCount: number;
}

interface ConflictState {
  file: File;
  homeId: string;
  suggestedId: string;
  manifest: BundleManifest;
}

const useImportDialog = create<{ conflict: ConflictState | null; busy: boolean }>(() => ({
  conflict: null,
  busy: false,
}));

export async function exportHome(homeId: string) {
  try {
    const res = await fetch(`/api/homes/export?home=${encodeURIComponent(homeId)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${homeId}.bolig`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Eksporterte ${homeId}.bolig`);
  } catch (e) {
    toast(`Eksport feilet: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function importHomeFile(file: File, opts?: { as?: string; overwrite?: boolean }) {
  useImportDialog.setState({ busy: true });
  try {
    const qs = new URLSearchParams();
    if (opts?.as) qs.set("as", opts.as);
    if (opts?.overwrite) qs.set("overwrite", "1");
    const url = qs.size > 0 ? `/api/homes/import?${qs.toString()}` : "/api/homes/import";
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: file,
    });
    const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    if (res.status === 409 && data.conflict) {
      useImportDialog.setState({
        busy: false,
        conflict: {
          file,
          homeId: data.homeId,
          suggestedId: data.suggestedId,
          manifest: data.manifest,
        },
      });
      return;
    }
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    useImportDialog.setState({ conflict: null, busy: false });
    sessionStorage.setItem(IMPORTED_KEY, JSON.stringify({ id: data.homeId, name: data.name }));
    window.location.reload();
  } catch (e) {
    useImportDialog.setState({ busy: false });
    toast(`Import feilet: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Bytter automatisk til nylig importert bolig etter reload. */
export function useImportedHomeSwitch() {
  const homes = useData((d) => d.homes);
  useEffect(() => {
    const raw = sessionStorage.getItem(IMPORTED_KEY);
    if (!raw || homes.length === 0) return;
    try {
      const parsed = JSON.parse(raw) as { id?: string; name?: string };
      if (!parsed.id) {
        sessionStorage.removeItem(IMPORTED_KEY);
        return;
      }
      if (!homes.some((h) => h.id === parsed.id)) return;
      sessionStorage.removeItem(IMPORTED_KEY);
      switchHome(parsed.id);
      toast(`Importerte ${parsed.name || parsed.id}`);
    } catch {
      sessionStorage.removeItem(IMPORTED_KEY);
    }
  }, [homes]);
}

/** Globalt dra-og-slipp for .bolig-filer rett i appvinduet. */
export function BoligDropOverlay() {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      const file = Array.from(e.dataTransfer?.files ?? []).find((f) => /\.(bolig|zip)$/i.test(f.name));
      if (!file) return;
      e.preventDefault();
      void importHomeFile(file);
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  if (!dragging) return null;
  return (
    <div className="drop-overlay" aria-live="polite">
      <div className="drop-card">
        <div className="eyebrow">Importer bolig</div>
        <strong>Slipp .bolig-fil her</strong>
        <span>Legger inn versjoner, egne props og assets i homes/</span>
      </div>
    </div>
  );
}

/** Dialog ved navnekonflikt under import av .bolig-fil. */
export function HomeImportDialog() {
  const { conflict, busy } = useImportDialog();
  const dialog = useRef<HTMLDialogElement>(null);
  const [newId, setNewId] = useState("");

  useEffect(() => {
    if (!conflict) return;
    setNewId(conflict.suggestedId);
    dialog.current?.showModal();
  }, [conflict]);

  if (!conflict) return null;
  const { manifest } = conflict;
  const summary = [
    `${manifest.versions.length} ${manifest.versions.length === 1 ? "versjon" : "versjoner"}`,
    manifest.hasProps ? "egne props" : null,
    manifest.hasSite ? "nabolag" : null,
    manifest.assetCount > 0 ? `${manifest.assetCount} assets` : null,
  ].filter(Boolean);

  const close = () => {
    dialog.current?.close();
    useImportDialog.setState({ conflict: null, busy: false });
  };

  return (
    <dialog
      className="help-backdrop"
      ref={dialog}
      aria-label="Importer bolig"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="help import-dialog">
        <div className="eyebrow">Boligen finnes allerede</div>
        <h2>{manifest.name}</h2>
        <p className="import-meta">
          <span className="mono">{conflict.homeId}</span> · {summary.join(" · ")}
        </p>
        <p>
          Du har allerede en bolig med ID <code className="mono">{conflict.homeId}</code>. Velg en ny ID for å beholde
          begge, eller erstatt den eksisterende.
        </p>
        <label className="import-field">
          <span className="eyebrow">Ny bolig-ID</span>
          <input
            type="text"
            className="mono"
            value={newId}
            onChange={(e) => setNewId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            placeholder={conflict.suggestedId}
            disabled={busy}
          />
        </label>
        <div className="import-actions">
          <button
            type="button"
            className="primary"
            disabled={busy || !/^[a-z0-9][a-z0-9-]*$/.test(newId)}
            onClick={() => void importHomeFile(conflict.file, { as: newId })}
          >
            {busy ? "Importerer…" : `Importer som ${newId || conflict.suggestedId}`}
          </button>
          <button
            type="button"
            className="import-replace"
            disabled={busy}
            onClick={() => void importHomeFile(conflict.file, { as: conflict.homeId, overwrite: true })}
          >
            Erstatt {conflict.homeId}
          </button>
          <button type="button" className="import-cancel" disabled={busy} onClick={close}>
            Avbryt
          </button>
        </div>
      </div>
    </dialog>
  );
}
