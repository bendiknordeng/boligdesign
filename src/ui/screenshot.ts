import { create } from "zustand";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import { fmtMinutes } from "../sun/sun";
import { pointInPolygon } from "../model/geometry";
import type { Home, Level, TargetRef } from "../model/types";
import { formatCamParam, getCameraSnapshot, getCenterHit, type CameraSnapshot } from "../scene/capture";

declare const __BOLIGDESIGN_ROOT__: string;

/** Kort beskjed øverst på skjermen. */
export const useToast = create<{ text: string | null; n: number }>(() => ({ text: null, n: 0 }));
export const toast = (text: string) => useToast.setState((s) => ({ text, n: s.n + 1 }));
export const useScreenshotPreview = create<{ image: Blob | null }>(() => ({ image: null }));

const r2 = (n: number) => Number(n.toFixed(2));

function capturePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.size) resolve(blob);
      else reject(new Error("Tomt bilde"));
    }, "image/png");
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Kunne ikke lese bilde"));
    reader.readAsDataURL(blob);
  });
}

/** Tegn synlige DOM-etiketter (romnavn, areal, mål) oppå WebGL-bildet. */
function compositeWithLabels(webglCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const parent = webglCanvas.parentElement;
  if (!parent) return webglCanvas;
  const labels = parent.querySelectorAll<HTMLElement>(".scene-label");
  if (!labels.length) return webglCanvas;
  try {
    const out = document.createElement("canvas");
    out.width = webglCanvas.width;
    out.height = webglCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return webglCanvas;
    ctx.drawImage(webglCanvas, 0, 0);
    const cr = webglCanvas.getBoundingClientRect();
    if (!cr.width || !cr.height) return webglCanvas;
    const sx = out.width / cr.width;
    const sy = out.height / cr.height;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const el of labels) {
      if (getComputedStyle(el).visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const cx = (rect.left - cr.left + rect.width / 2) * sx;
      const cy = (rect.top - cr.top + rect.height / 2) * sy;
      if (cx < -40 || cy < -40 || cx > out.width + 40 || cy > out.height + 40) continue;

      const dim = el.querySelector<HTMLElement>(".dim-label");
      if (dim) {
        const text = (dim.textContent ?? "").trim();
        if (!text) continue;
        const fontPx = Math.round(11 * sy);
        ctx.font = `500 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const w = ctx.measureText(text).width + 10 * sx;
        const h = Math.max(rect.height * sy, fontPx + 6 * sy);
        ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 4 * sy);
        ctx.fill();
        ctx.fillStyle = "#2b2b30";
        ctx.fillText(text, cx, cy);
        continue;
      }

      const nameEl = el.querySelector<HTMLElement>(".room-name");
      if (nameEl) {
        const name = (nameEl.textContent ?? "").trim();
        const area = (el.querySelector<HTMLElement>(".room-area")?.textContent ?? "").trim();
        if (!name) continue;
        const namePx = Math.round(12 * sy);
        const areaPx = Math.round(10 * sy);
        ctx.font = `600 ${namePx}px system-ui, -apple-system, sans-serif`;
        const nw = ctx.measureText(name).width;
        ctx.font = `400 ${areaPx}px system-ui, -apple-system, sans-serif`;
        const aw = area ? ctx.measureText(area).width : 0;
        const w = Math.max(nw, aw) + 12 * sx;
        const h = (area ? namePx + areaPx + 10 * sy : namePx + 8 * sy);
        ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 5 * sy);
        ctx.fill();
        ctx.fillStyle = "#18181b";
        ctx.font = `600 ${namePx}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(name, cx, area ? cy - areaPx * 0.55 : cy);
        if (area) {
          ctx.fillStyle = "#52525b";
          ctx.font = `400 ${areaPx}px system-ui, -apple-system, sans-serif`;
          ctx.fillText(area, cx, cy + namePx * 0.58);
        }
      }
    }
    return out;
  } catch {
    return webglCanvas;
  }
}

function makeFilename(homeId: string, versionId: string, view: string) {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const safe = (v: string) => v.replace(/[^\w-]/g, "") || "x";
  return `${stamp}-${safe(homeId)}-${safe(versionId)}-${safe(view)}.png`;
}

function describeTarget(home: Home | undefined, t: TargetRef): string {
  const level = home?.levels.find((l) => l.id === t.level);
  const head = t.parent ? `${t.kind}:${t.parent}/${t.id}` : `${t.kind}:${t.id}`;
  if (t.kind === "item") {
    const it = level?.items?.find((i) => i.id === t.id);
    if (!it) return head;
    const extras = [`prop=${it.prop}`];
    if (it.mount) extras.push(`mount=${it.mount.wall}@${r2(it.mount.at)}`);
    else if (it.at) extras.push(`at=${r2(it.at[0])},${r2(it.at[1])}`);
    return `${head}(${extras.join(",")})`;
  }
  return head;
}

function activeRoomFor(level: Level | undefined, cam: CameraSnapshot | null): string | null {
  if (!level || !cam) return null;
  let pt: [number, number];
  if (cam.view === "pov") pt = [cam.x, cam.y];
  else if (cam.view === "plan") pt = [cam.x, cam.y];
  else pt = [cam.target[0], -cam.target[2]];
  const hit = level.rooms.find((r) => pointInPolygon(pt, r.polygon));
  return hit?.id ?? null;
}

function buildCaptureContext() {
  const s = useApp.getState();
  const homes = useData.getState().homes;
  const entry = homes.find((h) => h.id === s.homeId) ?? homes[0];
  const version =
    entry?.versions.find((v) => v.id === s.versionId) ??
    entry?.versions.find((v) => v.id === entry.meta.defaultVersion) ??
    entry?.versions[entry.versions.length - 1];
  const home = version?.version.home;
  const homeId = entry?.id ?? (s.homeId || "home");
  const versionId = version?.id ?? (s.versionId || "v1");
  const filename = makeFilename(homeId, versionId, s.view);
  const levels = home ? [...home.levels].sort((a, b) => a.elevation - b.elevation) : [];
  const allLevels = s.levelId === "all";
  const level = allLevels ? undefined : (levels.find((l) => l.id === s.levelId) ?? levels[0]);
  const levelTag = allLevels ? "all" : (level?.id ?? "");

  const cam = getCameraSnapshot();
  const camStr = cam ? formatCamParam(cam) : null;
  const center = getCenterHit();
  const room = activeRoomFor(level, cam);
  const time = fmtMinutes(s.minutes);
  const openNotes = s.annotations.filter((a) => a.status === "open" && a.version === versionId).length;

  const root = typeof __BOLIGDESIGN_ROOT__ === "string" ? __BOLIGDESIGN_ROOT__ : "";
  const shotPath = root ? `${root}/shots/captures/${filename}` : `shots/captures/${filename}`;
  const versionFile = `homes/${homeId}/versions/${versionId}.ts`;

  // URL-parametre som `pnpm shot latest` kan spille av direkte.
  const shotParams: Record<string, string> = {
    home: homeId,
    v: versionId,
    view: s.view,
    date: s.date,
    time,
    chrome: "0",
  };
  if (levelTag) shotParams.level = levelTag;
  if (s.view !== "pov") shotParams.walls = s.wallMode;
  if (camStr) shotParams.cam = camStr;
  if (s.lightsOn !== "auto") shotParams.lights = s.lightsOn;
  if (!s.showFurniture) shotParams.furniture = "0";
  if (!s.showDims) shotParams.dims = "0";
  if (!s.showLabels) shotParams.labels = "0";
  if (!s.showAnnotations) shotParams.notes = "0";

  const line1 = [
    `shot=${shotPath}`,
    `file=${versionFile}`,
    `home=${homeId}`,
    `v=${versionId}`,
    `view=${s.view}`,
  ];
  if (levelTag) line1.push(`level=${levelTag}`);
  if (room) line1.push(`room=${room}`);
  if (s.view !== "pov") line1.push(`walls=${s.wallMode}`);
  line1.push(`sun=${s.date}T${time}`);
  if (s.lightsOn !== "auto") line1.push(`lights=${s.lightsOn}`);
  if (!s.showFurniture) line1.push("furniture=0");

  const line2: string[] = [];
  if (camStr) line2.push(`cam=${camStr}`);
  if (s.selection) line2.push(`sel=${describeTarget(home, s.selection)}`);
  if (center) {
    const sameAsSel =
      s.selection &&
      s.selection.kind === center.target.kind &&
      s.selection.id === center.target.id &&
      s.selection.level === center.target.level;
    if (!sameAsSel) {
      const h = level ? r2(center.point[1] - level.elevation) : r2(center.point[1]);
      const head = center.target.parent ? `${center.target.kind}:${center.target.parent}/${center.target.id}` : `${center.target.kind}:${center.target.id}`;
      line2.push(`center=${head}@${r2(center.point[0])},${r2(-center.point[2])},h=${h}`);
    }
  }
  if (openNotes > 0) line2.push(`notes=${openNotes}`);
  line2.push(`verify="pnpm check ${homeId} ${versionId} && pnpm shot latest"`);

  const text = `[Boligdesign ${line1.join(" ")}]\n[Kontekst ${line2.join(" ")}]`;
  const meta = {
    home: homeId,
    version: versionId,
    file: versionFile,
    view: s.view,
    level: levelTag || null,
    room,
    cam,
    camParam: camStr,
    selection: s.selection,
    center: center ? { target: center.target, planPoint: [r2(center.point[0]), r2(-center.point[2])], height: r2(center.point[1]), distance: r2(center.distance) } : null,
    openNotes,
    shotParams,
    text,
  };
  return { filename, text, meta };
}

/** Kopier kun rått PNG-bilde til utklippstavlen (Shift+P, eller fallback uten dev-server). */
export async function copyRawScreenshot() {
  const canvas = document.querySelector<HTMLCanvasElement>(".scene-canvas canvas");
  if (!canvas) return toast("Scenen er ikke klar ennå");
  const png = capturePng(compositeWithLabels(canvas));
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast("Bilde kopiert til utklippstavlen");
  } catch {
    const image = await png.catch(() => null);
    if (!image) return toast("Kunne ikke lage skjermbildet");
    useScreenshotPreview.setState({ image });
  }
}

/** Lagre PNG + metadata til shots/captures/ og kopier kompakt agent-referanse (P). */
export async function saveScreenshot() {
  const canvas = document.querySelector<HTMLCanvasElement>(".scene-canvas canvas");
  if (!canvas) return toast("Scenen er ikke klar ennå");
  if (!import.meta.env.DEV) return copyRawScreenshot();

  const { filename, text, meta } = buildCaptureContext();

  // Kopier tekst umiddelbart i tastetrykket før async arbeid mister brukeraktivering.
  const copyPromise = navigator.clipboard.writeText(text).then(() => true, () => false);
  const composite = compositeWithLabels(canvas);

  try {
    const blob = await capturePng(composite);
    const pngBase64 = await blobToBase64(blob);
    const res = await fetch("/api/capture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename, pngBase64, meta }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const copied = await copyPromise;
    toast(copied ? "Bilde + kontekst kopiert (lim inn i chat)" : `Lagret shots/captures/${filename}`);
  } catch {
    await copyRawScreenshot();
  }
}
