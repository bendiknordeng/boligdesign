import { Component, memo, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Home, Item, Level } from "../model/types";
import { buildProp, type BuiltAnimNode, type PropDef } from "../props/engine";
import { getMaterial } from "../materials/resolve";
import { VideoSurface } from "./VideoSurface";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import { placeItem } from "../model/placement";
import { deg } from "../model/geometry";
import { sunAltitude } from "../sun/sun";
import { select, targetKey } from "./ArchView";

export interface ResolvedItem {
  item: Item;
  def: PropDef | undefined;
  position: THREE.Vector3;
  rotationY: number;
  scale: number;
  error?: string;
}

export function resolveItem(home: Home, level: Level, item: Item, def: PropDef | undefined, gen: number): ResolvedItem {
  const pl = placeItem(home, level, item);
  let elevation = pl.elevation;
  const at: [number, number] = [pl.at[0], pl.at[1]];
  if (item.mount && def) {
    const b = buildProp(def, item.params, gen).box;
    const s = item.scale ?? 1;
    if (pl.center !== undefined) elevation = pl.center - ((b.max.y + b.min.y) / 2) * s;
    // Skyv ut fra veggen slik at propens bakkant (min z) ligger mot veggflaten
    const back = -b.min.z * s;
    const rad = deg(pl.facing);
    at[0] += Math.sin(rad) * back;
    at[1] += -Math.cos(rad) * back;
  }
  return {
    item,
    def,
    position: new THREE.Vector3(at[0], level.elevation + elevation, -at[1]),
    rotationY: deg(pl.facing),
    scale: item.scale ?? 1,
    error: pl.error ?? (def ? undefined : `Ukjent prop "${item.prop}"`),
  };
}

interface WorldLight {
  position: THREE.Vector3;
  direction: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
  distance: number;
  spot: boolean;
  angle: number;
  penumbra: number;
}

const MAX_POINT_LIGHTS = 8;
const MAX_SPOT_LIGHTS = 6;

/** Slå sammen tette lyskilder av samme type (f.eks. 6 skinnespotter → 2) og begrens totalantallet. */
function clusterLights(raw: WorldLight[]): WorldLight[] {
  const mergeKind = (list: WorldLight[], radius: number, limit: number): WorldLight[] => {
    const groups: { items: WorldLight[]; center: THREE.Vector3 }[] = [];
    for (const l of list) {
      let best: { items: WorldLight[]; center: THREE.Vector3 } | null = null;
      let bestDist = radius;
      for (const g of groups) {
        const d = g.center.distanceTo(l.position);
        if (d < bestDist) {
          best = g;
          bestDist = d;
        }
      }
      if (best) {
        best.items.push(l);
        best.center.set(0, 0, 0);
        for (const it of best.items) best.center.add(it.position);
        best.center.divideScalar(best.items.length);
      } else {
        groups.push({ items: [l], center: l.position.clone() });
      }
    }
    const merged = groups.map(({ items }) => {
      if (items.length === 1) return items[0];
      const pos = new THREE.Vector3();
      const dir = new THREE.Vector3();
      const col = new THREE.Color(0, 0, 0);
      let sumI = 0;
      let maxDist = 0;
      let maxAngle = 0;
      let maxPen = 0;
      for (const it of items) {
        const w = Math.max(0.05, it.intensity);
        pos.addScaledVector(it.position, w);
        dir.addScaledVector(it.direction, w);
        col.r += it.color.r * w;
        col.g += it.color.g * w;
        col.b += it.color.b * w;
        sumI += it.intensity;
        if (it.distance > maxDist) maxDist = it.distance;
        if (it.angle > maxAngle) maxAngle = it.angle;
        if (it.penumbra > maxPen) maxPen = it.penumbra;
      }
      const totalW = items.reduce((a, it) => a + Math.max(0.05, it.intensity), 0) || 1;
      pos.divideScalar(totalW);
      if (dir.lengthSq() > 1e-6) dir.normalize();
      else dir.set(0, -1, 0);
      col.r /= totalW;
      col.g /= totalW;
      col.b /= totalW;
      const combinedI = sumI * (items.length > 2 ? 0.78 : 0.9);
      return {
        position: pos,
        direction: dir,
        color: col,
        intensity: combinedI,
        distance: maxDist + 0.6,
        spot: items[0].spot,
        angle: Math.min(115, maxAngle + 14),
        penumbra: Math.max(0.55, maxPen),
      };
    });
    return merged.sort((a, b) => b.intensity - a.intensity).slice(0, limit);
  };

  const points = raw.filter((l) => !l.spot);
  const spots = raw.filter((l) => l.spot);
  return [...mergeKind(points, 1.15, MAX_POINT_LIGHTS), ...mergeKind(spots, 1.25, MAX_SPOT_LIGHTS)];
}

/** Lampelys. Holdes alltid mountet (intensity=0 når av) for å unngå shader-rekompilering ved av/på. */
function PropLight({ l, scale, on }: { l: WorldLight; scale: number; on: boolean }) {
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.copy(l.position).add(l.direction);
    return o;
  }, [l.position, l.direction]);
  if (!l.spot) {
    return (
      <pointLight
        position={l.position}
        color={l.color}
        intensity={on ? l.intensity * 1.9 * scale : 0}
        distance={l.distance}
        decay={2}
      />
    );
  }
  const half = THREE.MathUtils.degToRad(Math.min(170, l.angle) / 2);
  const concentration = 2 / (1 - Math.cos(half));
  return (
    <>
      <primitive object={target} />
      <spotLight
        position={l.position}
        target={target}
        color={l.color}
        intensity={on ? l.intensity * 1.3 * concentration * scale : 0}
        distance={l.distance}
        angle={half}
        penumbra={l.penumbra}
        decay={2}
      />
    </>
  );
}

class ModelErrorBoundary extends Component<{ resetKey: string; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function GlbMesh({ src, height, width, depth, rotY }: { src: string; height: number; width: number; depth: number; rotY: number }) {
  const { scene } = useGLTF(src);
  const normalized = useMemo(() => {
    const root = new THREE.Group();
    const clone = scene.clone(true);
    clone.rotation.y = deg(rotY);
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    clone.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    b.getSize(size);
    b.getCenter(center);
    let s = 1;
    if (height > 0 && size.y > 1e-4) s = height / size.y;
    else if (width > 0 && size.x > 1e-4) s = width / size.x;
    else if (depth > 0 && size.z > 1e-4) s = depth / size.z;
    clone.position.set(-center.x * s, -b.min.y * s, -center.z * s);
    clone.scale.setScalar(s);
    root.add(clone);
    return root;
  }, [scene, height, width, depth, rotY]);
  return <primitive object={normalized} />;
}

function ModelInstance({ r, levelId, pickable }: { r: ResolvedItem; levelId: string; pickable: boolean }) {
  const target = { kind: "item" as const, level: levelId, id: r.item.id };
  const p = (r.item.params ?? {}) as { src?: string; height?: number; width?: number; depth?: number; rotY?: number };
  const src = typeof p.src === "string" ? p.src : "";
  const fallback = (
    <mesh position={[0, 0.35, 0]}>
      <boxGeometry args={[0.5, 0.7, 0.5]} />
      <meshStandardMaterial color="#e5484d" wireframe />
    </mesh>
  );
  return (
    <group
      position={r.position}
      rotation={[0, r.rotationY, 0]}
      scale={r.scale}
      name={targetKey(target)}
      userData={{ target }}
      onClick={pickable ? (e) => select(e, target) : undefined}
    >
      {src ? (
        <ModelErrorBoundary resetKey={src} fallback={fallback}>
          <Suspense fallback={null}>
            <GlbMesh src={src} height={Number(p.height) || 0} width={Number(p.width) || 0} depth={Number(p.depth) || 0} rotY={Number(p.rotY) || 0} />
          </Suspense>
        </ModelErrorBoundary>
      ) : fallback}
    </group>
  );
}

/** Refleksjonsplanet ligger i front av glasset, uavhengig av rammens dybde. */
function MirrorSurface({ geometry }: { geometry: THREE.BufferGeometry }) {
  const camera = useThree(s => s.camera);
  const mirror = useMemo(() => {
    const glass = geometry.clone();
    glass.computeBoundingBox();
    const z = glass.boundingBox!.max.z;
    glass.translate(0, 0, -z);
    const surface = new Reflector(glass, { color: 0xb7b7b7, textureWidth: 384, textureHeight: 384, multisample: 0 });
    surface.position.z = z;
    const render = surface.onBeforeRender.bind(surface);
    const wp = new THREE.Vector3();
    surface.onBeforeRender = (...args) => {
      // Hindre rekursjon + hopp over refleksjonspass når speilet er langt unna (> 6 m, f.eks. i et annet rom).
      if (args[2] !== camera) return;
      surface.getWorldPosition(wp);
      if (camera.position.distanceToSquared(wp) > 36) return;
      render(...args);
    };
    return surface;
  }, [geometry, camera]);
  useEffect(() => () => {
    mirror.geometry.dispose();
    mirror.dispose();
  }, [mirror]);
  return <primitive object={mirror} />;
}

function AnimNodes({
  nodes,
  register,
}: {
  nodes: BuiltAnimNode[];
  register: (name: string, obj: THREE.Object3D | null) => void;
}) {
  return (
    <>
      {nodes.map((n) => (
        <group key={n.name} position={n.position} ref={(el) => register(n.name, el)}>
          {n.meshes.map((m, i) => (
            <mesh key={i} geometry={m.geometry} material={getMaterial(m.material)} castShadow={m.castShadow} receiveShadow />
          ))}
          {n.children.length > 0 && <AnimNodes nodes={n.children} register={register} />}
        </group>
      ))}
    </>
  );
}

function AnimDriver({
  def,
  params,
  partsRef,
}: {
  def: PropDef;
  params: Record<string, unknown>;
  partsRef: React.MutableRefObject<Record<string, THREE.Object3D>>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    // Kjør en første animasjons-frame umiddelbart slik at også statiske skjermbilder får aktiv positur.
    if (def.animate) def.animate(partsRef.current, 1.35, params);
    invalidate();
  }, [def, params, partsRef, invalidate]);
  useFrame((st) => {
    if (!def.animate) return;
    if (typeof document !== "undefined" && document.hidden) return;
    def.animate(partsRef.current, st.clock.getElapsedTime(), params);
    st.invalidate();
  });
  return null;
}

const PropInstance = memo(function PropInstance({ r, levelId, pov }: { r: ResolvedItem; levelId: string; pov: boolean }) {
  if (r.item.prop === "model") return <ModelInstance r={r} levelId={levelId} pickable />;
  const gen = useData((s) => s.propGeneration);
  const built = useMemo(() => (r.def ? buildProp(r.def, r.item.params, gen) : null), [r.def, r.item.params, gen]);
  const animParts = useRef<Record<string, THREE.Object3D>>({});
  const mergedParams = useMemo(() => ({ ...(r.def?.params ?? {}), ...(r.item.params ?? {}) }), [r.def, r.item.params]);
  const registerAnim = (name: string, obj: THREE.Object3D | null) => {
    if (obj) animParts.current[name] = obj;
    else delete animParts.current[name];
  };
  const target = { kind: "item" as const, level: levelId, id: r.item.id };
  if (!built) {
    // Ukjent prop: rød markør
    return (
      <mesh position={r.position} name={targetKey(target)} onClick={(e) => select(e, target)}>
        <boxGeometry args={[0.4, 0.4, 0.4]} />
        <meshStandardMaterial color="#e5484d" wireframe />
      </mesh>
    );
  }
  return (
    <group
      position={r.position}
      rotation={[0, r.rotationY, 0]}
      scale={r.scale}
      name={targetKey(target)}
      userData={{ target }}
      onClick={(e) => select(e, target)}
    >
      {built.meshes.map((m, i) => {
        if (pov && typeof m.material === "object" && m.material.video) {
          return <VideoSurface key={m.material.video + i} geometry={m.geometry} src={m.material.video} poster={getMaterial(m.material)} />;
        }
        if (pov && m.material === "mirror" && r.item.params?.reflect) {
          return <MirrorSurface key={i} geometry={m.geometry} />;
        }
        return <mesh key={i} geometry={m.geometry} material={getMaterial(m.material)} castShadow={m.castShadow} receiveShadow />;
      })}
      {built.animated && built.animated.length > 0 && <AnimNodes nodes={built.animated} register={registerAnim} />}
      {r.def?.animate && built.animated && built.animated.length > 0 && (
        <AnimDriver def={r.def} params={mergedParams} partsRef={animParts} />
      )}
    </group>
  );
});

/** Isolert fra møbel-rendring slik at sol-slideren ikke re-rendrer 100+ props. */
const LevelLights = memo(function LevelLights({ home, lights }: { home: Home; lights: WorldLight[] }) {
  const alt = useApp((s) => sunAltitude(s.date, s.minutes, home.location));
  const lightsOn = useApp((s) => s.lightsOn === "on" || (s.lightsOn === "auto" && alt < 2));
  const lightScale = 1 - 0.5 * THREE.MathUtils.smoothstep(alt, -1, 8);
  return (
    <>
      {lights.map((l, i) => (
        <PropLight key={`lvl-l-${i}`} l={l} scale={lightScale} on={lightsOn} />
      ))}
    </>
  );
});

const FRAME_BUDGET_MS = 12;
const MIN_BATCH = 8;

export const LevelItems = memo(function LevelItems({
  home,
  level,
  props,
  onProgress,
}: {
  home: Home;
  level: Level;
  props: Map<string, PropDef>;
  onProgress?: (loaded: number, total: number) => void;
}) {
  const gen = useData((s) => s.propGeneration);
  const pov = useApp((s) => s.view === "pov");
  const items = level.items ?? [];
  const [resolved, setResolved] = useState<ResolvedItem[]>([]);
  const [done, setDone] = useState(false);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  // Tidsdelt forhåndsbygging av props i 12 ms-bolker (uten mellomliggende WebGL-re-renders)
  // så UI-tråden holder seg responsiv og alt monteres samlet når geometrien ligger i cache.
  useEffect(() => {
    if (items.length === 0) {
      setResolved([]);
      setDone(true);
      onProgressRef.current?.(0, 0);
      return;
    }
    let cancelled = false;
    let raf = 0;
    const acc: ResolvedItem[] = [];
    setDone(false);

    const step = () => {
      if (cancelled) return;
      const t0 = performance.now();
      let count = 0;
      while (acc.length < items.length) {
        const it = items[acc.length];
        const def = props.get(it.prop);
        const r = resolveItem(home, level, it, def, gen);
        if (def && it.prop !== "model") buildProp(def, it.params, gen);
        acc.push(r);
        count++;
        if (count >= MIN_BATCH && performance.now() - t0 >= FRAME_BUDGET_MS) break;
      }
      if (cancelled) return;
      onProgressRef.current?.(acc.length, items.length);
      if (acc.length >= items.length) {
        setResolved(acc);
        setDone(true);
      } else {
        raf = requestAnimationFrame(step);
      }
    };

    step();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [home, level, props, gen, items]);

  const lights = useMemo(() => {
    if (!done) return [];
    const raw: WorldLight[] = [];
    const q = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (const r of resolved) {
      if (!r.def || r.item.prop === "model") continue;
      const built = buildProp(r.def, r.item.params, gen);
      if (!built.lights.length) continue;
      q.setFromAxisAngle(yAxis, r.rotationY);
      for (const l of built.lights) {
        const pos = l.position.clone().multiplyScalar(r.scale).applyQuaternion(q).add(r.position);
        const dir = l.direction.clone().applyQuaternion(q).normalize();
        raw.push({
          position: pos,
          direction: dir,
          color: new THREE.Color(l.color),
          intensity: l.intensity,
          distance: l.distance * r.scale,
          spot: l.spot,
          angle: l.angle,
          penumbra: l.penumbra,
        });
      }
    }
    return clusterLights(raw);
  }, [done, resolved, gen]);

  return (
    <>
      {resolved.map((r) => (
        <PropInstance key={r.item.id} r={r} levelId={level.id} pov={pov} />
      ))}
      {lights.length > 0 && <LevelLights home={home} lights={lights} />}
    </>
  );
});
