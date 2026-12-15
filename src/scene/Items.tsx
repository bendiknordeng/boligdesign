import { Component, Suspense, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Home, Item, Level } from "../model/types";
import { buildProp, type BuiltLight, type PropDef } from "../props/engine";
import { getMaterial } from "../materials/resolve";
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

/** Lampelys. intensity 1 ≈ 800 lm, skalert til scenens sol-skala. */
function PropLight({ l }: { l: BuiltLight }) {
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.copy(l.position).add(l.direction);
    return o;
  }, [l]);
  if (!l.spot) return <pointLight position={l.position} color={l.color} intensity={l.intensity * 4} distance={l.distance} decay={2} />;
  const half = THREE.MathUtils.degToRad(Math.min(170, l.angle) / 2);
  const concentration = 2 / (1 - Math.cos(half)); // samme lumen i smalere kjegle → sterkere
  return (
    <>
      <primitive object={target} />
      <spotLight position={l.position} target={target} color={l.color} intensity={l.intensity * 2 * concentration} distance={l.distance} angle={half} penumbra={l.penumbra} decay={2} />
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

function PropInstance({ r, levelId, lights, pickable }: { r: ResolvedItem; levelId: string; lights: boolean; pickable: boolean }) {
  if (r.item.prop === "model") return <ModelInstance r={r} levelId={levelId} pickable={pickable} />;
  const gen = useData((s) => s.propGeneration);
  const built = useMemo(() => (r.def ? buildProp(r.def, r.item.params, gen) : null), [r.def, r.item.params, gen]);
  const target = { kind: "item" as const, level: levelId, id: r.item.id };
  if (!built) {
    // Ukjent prop: rød markør
    return (
      <mesh position={r.position} name={targetKey(target)} onClick={pickable ? (e) => select(e, target) : undefined}>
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
      onClick={pickable ? (e) => select(e, target) : undefined}
    >
      {built.meshes.map((m, i) => (
        <mesh key={i} geometry={m.geometry} material={getMaterial(m.material)} castShadow={m.castShadow} receiveShadow />
      ))}
      {lights && built.lights.map((l, i) => <PropLight key={`l${i}`} l={l} />)}
    </group>
  );
}

export function LevelItems({ home, level, props }: { home: Home; level: Level; props: Map<string, PropDef> }) {
  const lightsOn = useApp((s) => s.lightsOn === "on" ||
    (s.lightsOn === "auto" && sunAltitude(s.date, s.minutes, home.location) < 2));
  const gen = useData((s) => s.propGeneration);
  const view = useApp((s) => s.view);
  const resolved = useMemo(
    () => (level.items ?? []).map((it) => resolveItem(home, level, it, props.get(it.prop), gen)),
    [home, level, props, gen],
  );
  return (
    <>
      {resolved.map((r) => (
        <PropInstance key={r.item.id} r={r} levelId={level.id} lights={lightsOn} pickable={view !== "pov"} />
      ))}
    </>
  );
}
