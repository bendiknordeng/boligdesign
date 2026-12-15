import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { createRoot, type Root } from "react-dom/client";
import { Matrix4, Vector3 } from "three";
import type { Vec3 } from "../model/types";

interface LabelProps {
  position: Vec3;
  priority: number;
  children: ReactNode;
}

type Entry = Omit<LabelProps, "children"> & { element: HTMLDivElement; root: Root };
const Registry = createContext<{ entries: Set<Entry>; dirty: boolean } | null>(null);

/** Projiser etikettene samlet, slik at vi kan prioritere rom foran overlappende tekst. */
export function Labels({ children }: { children: ReactNode }) {
  const [registry] = useState(() => ({ entries: new Set<Entry>(), dirty: true }));
  const [projection] = useState(() => new Matrix4());
  const [last] = useState(() => new Matrix4());
  const { entries } = registry;
  const [point] = useState(() => new Vector3());
  useFrame(({ camera, size }) => {
    if (!entries.size) return;
    camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!registry.dirty && projection.equals(last)) return;
    registry.dirty = false;
    last.copy(projection);
    const occupied: { x: number; y: number; w: number; h: number }[] = [];
    for (const { element, position, priority } of [...entries].sort((a, b) => b.priority - a.priority)) {
      point.fromArray(position).applyMatrix4(projection);
      const x = Math.round((point.x + 1) * size.width / 2);
      const y = Math.round((1 - point.y) * size.height / 2);
      const w = element.offsetWidth / 2;
      const h = element.offsetHeight / 2;
      const overlap = priority < 20 && occupied.some((r) => Math.abs(x - r.x) < w + r.w + 3 && Math.abs(y - r.y) < h + r.h + 3);
      const visible = !overlap && Math.abs(point.z) <= 1 && x >= 0 && x <= size.width && y >= 0 && y <= size.height;
      element.style.visibility = visible ? "visible" : "hidden";
      if (!visible) continue;
      element.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
      occupied.push({ x, y, w, h });
    }
  });
  return <Registry.Provider value={registry}>{children}</Registry.Provider>;
}

/** Eget DOM-lag over lerretet. Rydd opp etter at React har fullført scenens rendering. */
export function Label({ position, priority, children }: LabelProps) {
  const registry = useContext(Registry)!;
  const canvas = useThree((s) => s.gl.domElement);
  const entry = useRef<Entry | null>(null);
  useLayoutEffect(() => {
    const element = document.createElement("div");
    element.className = "scene-label";
    element.style.zIndex = String(priority);
    canvas.parentElement!.appendChild(element);
    const item = { element, root: createRoot(element), position, priority };
    const observer = new ResizeObserver(() => { registry.dirty = true; });
    observer.observe(element);
    entry.current = item;
    registry.entries.add(item);
    return () => {
      observer.disconnect();
      registry.entries.delete(item);
      registry.dirty = true;
      element.remove();
      queueMicrotask(() => item.root.unmount());
    };
  }, [canvas, registry, priority]);
  useLayoutEffect(() => {
    const item = entry.current!;
    registry.dirty = true;
    item.position = position;
    item.root.render(children);
  }, [registry, position, children, priority]);
  return null;
}
