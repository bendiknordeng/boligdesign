import { readSetting } from "../state/storage";
/**
 * Husker kameraposisjon på tvers av hot reload og omlasting (sessionStorage).
 * Ligger i egen modul slik at den overlever Fast Refresh av kamerakoden.
 */
type Frame = { width: number; height: number; all: boolean };

export interface CameraMemory {
  pov?: { homeKey: string; levelId: string; x: number; y: number; yaw: number; pitch: number; fov: number };
  plan?: Frame & { homeKey: string; x: number; z: number; zoom: number };
  orbit?: Frame & { homeKey: string; pos: [number, number, number]; target: [number, number, number] };
}

const KEY = "boligdesign:camera";
let mem: CameraMemory = {};
try {
  mem = JSON.parse(readSetting(sessionStorage, KEY) ?? "{}");
} catch {
  mem = {};
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function remember<K extends keyof CameraMemory>(k: K, v: CameraMemory[K]) {
  mem[k] = v;
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(mem));
    } catch {
      /* privat modus */
    }
  }, 300);
}

export const recall = <K extends keyof CameraMemory>(k: K): CameraMemory[K] => mem[k];
