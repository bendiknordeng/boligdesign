import { useEffect } from "react";
import type { Annotation } from "../model/types";
import { useApp } from "../state/store";

let revision = 0;

async function loadAnnotations(homeId: string) {
  const request = ++revision;
  try {
    const res = await fetch(`/api/annotations?home=${encodeURIComponent(homeId)}`);
    if (!res.ok) return;
    const list = (await res.json()) as Annotation[];
    if (request !== revision || useApp.getState().homeId !== homeId || !Array.isArray(list)) return;
    const cur = useApp.getState().annotations;
    if (JSON.stringify(cur) !== JSON.stringify(list)) useApp.getState().set({ annotations: list });
  } catch {
    /* ingen dev-server (statisk bygg) */
  }
}

export async function addAnnotation(homeId: string, note: Annotation) {
  const res = await fetch(`/api/annotations?home=${encodeURIComponent(homeId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(note),
  });
  if (!res.ok) throw new Error("Kunne ikke lagre notatet");
  const annotations: Annotation[] = await res.json();
  if (!Array.isArray(annotations)) throw new Error("Ugyldig svar ved lagring");
  if (homeId === useApp.getState().homeId) {
    revision++;
    useApp.getState().set({ annotations });
  }
}

/** Hent og poll annotasjoner (AI kan endre status i fila mens appen er åpen). */
export function useAnnotationSync(homeId: string | undefined) {
  useEffect(() => {
    if (!homeId) return;
    loadAnnotations(homeId);
    const id = setInterval(() => loadAnnotations(homeId), 3000);
    return () => clearInterval(id);
  }, [homeId]);
}

export const newId = () => `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
