import type { TargetRef, Vec3 } from "../model/types";

export type CameraSnapshot =
  | { view: "plan"; x: number; y: number; zoom: number }
  | { view: "orbit"; pos: Vec3; target: Vec3 }
  | { view: "pov"; x: number; y: number; look: number; pitch: number; fov: number };

export interface CenterHit {
  target: TargetRef;
  point: Vec3;
  distance: number;
}

const r2 = (n: number) => Number(n.toFixed(2));
const r1 = (n: number) => Number(n.toFixed(1));

export function formatCamParam(snap: CameraSnapshot): string {
  if (snap.view === "plan") return `${r2(snap.x)},${r2(snap.y)},${r1(snap.zoom)}`;
  if (snap.view === "orbit") return [...snap.pos.map(r2), ...snap.target.map(r2)].join(",");
  return `${r2(snap.x)},${r2(snap.y)},${r1(snap.look)},${r1(snap.pitch)},${r1(snap.fov)}`;
}

function parseNums(raw: string | null, expected: number): number[] | null {
  if (!raw) return null;
  const parts = raw.split(",").map(Number);
  if (parts.length !== expected || parts.some((n) => !Number.isFinite(n))) return null;
  return parts;
}

export function parsePlanCam(raw: string | null) {
  const n = parseNums(raw, 3);
  if (!n || n[2] <= 0) return null;
  return { x: n[0], y: n[1], zoom: n[2] };
}

export function parseOrbitCam(raw: string | null) {
  const n = parseNums(raw, 6);
  if (!n) return null;
  return { pos: [n[0], n[1], n[2]] as Vec3, target: [n[3], n[4], n[5]] as Vec3 };
}

export function parsePovCam(raw: string | null) {
  const n = parseNums(raw, 5);
  if (!n) return null;
  return { x: n[0], y: n[1], look: n[2], pitch: n[3], fov: n[4] };
}

let cameraProbe: (() => CameraSnapshot | null) | null = null;
let centerProbe: (() => CenterHit | null) | null = null;

export function registerCameraProbe(fn: () => CameraSnapshot | null) {
  cameraProbe = fn;
  return () => {
    if (cameraProbe === fn) cameraProbe = null;
  };
}

export function registerCenterProbe(fn: () => CenterHit | null) {
  centerProbe = fn;
  return () => {
    if (centerProbe === fn) centerProbe = null;
  };
}

export function getCameraSnapshot(): CameraSnapshot | null {
  return cameraProbe?.() ?? null;
}

export function getCenterHit(): CenterHit | null {
  return centerProbe?.() ?? null;
}
