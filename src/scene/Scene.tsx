import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, SMAA } from "@react-three/postprocessing";
import * as THREE from "three";
import { useApp } from "../state/store";
import { useActiveHome, useActiveLevel, useProps } from "./useHome";
import { SunLighting } from "./Sun";
import { LevelArchitecture, ShadowShell } from "./ArchView";
import { LevelItems } from "./Items";
import { Site } from "./Site";
import { AccessLabels, AnnotationPins, PlanDimensions, RoomLabels, SelectionBox } from "./Overlays";
import { OrbitCamera, PlanCamera, PovCamera } from "./Cameras";
import type { BuildOpts } from "./architecture";
import { Labels } from "./Labels";
import { Gallery } from "./Gallery";
import { CompassProbe } from "../ui/Compass";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { useData } from "../state/data";
import { wasDrag } from "./dragGuard";
import { registerCenterProbe } from "./capture";
import type { TargetRef } from "../model/types";

declare global {
  interface Window {
    __boligdesignReady?: boolean;
    __boligdesignFrames?: number;
  }
}

/** Signaliserer til skjermbilde-skriptet at scenen har rendret. */
function ReadySignal() {
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    window.__boligdesignFrames = frames.current;
    if (frames.current === 20) window.__boligdesignReady = true;
  });
  return null;
}

/** Raycast fra midten av skjermen for P-kontekst (hva brukeren ser på). */
function CenterProbe() {
  const { camera, scene } = useThree();
  useEffect(() => registerCenterProbe(() => {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    const hits = ray.intersectObjects(scene.children, true);
    for (const h of hits) {
      const obj = h.object as THREE.Mesh;
      if (!obj.isMesh || !obj.visible) continue;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat && (mat.colorWrite === false || mat.opacity === 0)) continue;
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        const target = cur.userData?.target as TargetRef | undefined;
        if (target) {
          return { target, point: [h.point.x, h.point.y, h.point.z], distance: h.distance };
        }
        cur = cur.parent;
      }
    }
    return null;
  }), [camera, scene]);
  return null;
}

function HomeScene() {
  const { entry, version, home } = useActiveHome();
  const { level: active, all, levels } = useActiveLevel(home);
  const view = useApp((s) => s.view);
  const wallMode = useApp((s) => s.wallMode);
  const showFurniture = useApp((s) => s.showFurniture);
  const showDims = useApp((s) => s.showDims);
  const showLabels = useApp((s) => s.showLabels);
  const showAnnotations = useApp((s) => s.showAnnotations);
  const quality = useApp((s) => s.quality);
  const props = useProps(entry?.id);

  if (!home || !entry || !version) return null;

  const pov = view === "pov";
  const activeLevel = active ?? levels[levels.length - 1];
  const visible = pov || all ? levels : levels.filter((l) => l.elevation <= (activeLevel?.elevation ?? 0) + 1e-6);

  const optsFor = (isActive: boolean): BuildOpts => {
    if (pov) return { hideInteriorDoors: true, includeCeilings: true, includeRoof: true, includeWalls: true, includeOpenings: true };
    if (all) return { includeCeilings: false, includeRoof: true, includeWalls: true, includeOpenings: true };
    if (!isActive) return { includeCeilings: false, includeRoof: false, includeWalls: true, includeOpenings: true };
    const cut = wallMode === "cut" ? 1.2 : undefined;
    return { includeCeilings: false, includeRoof: false, includeWalls: wallMode !== "none", includeOpenings: wallMode !== "none", cutHeight: cut };
  };

  const homeKey = `${entry.id}/${version.id}`;
  const povLevel = activeLevel ?? levels[0];

  return (
    <>
      <SunLighting home={home} />
      <Site home={home} />
      <ShadowShell home={home} />
      {visible.map((l) => {
        const idx = levels.indexOf(l);
        return (
          <group key={l.id}>
            <LevelArchitecture home={home} level={l} levelsAbove={levels.slice(idx + 1)} opts={optsFor(l === activeLevel)} />
            {showFurniture && <LevelItems home={home} level={l} props={props} />}
          </group>
        );
      })}
      {!pov && !all && activeLevel && showLabels && <RoomLabels level={activeLevel} showDims={showDims} />}
      {!pov && !all && activeLevel && showLabels && Math.abs(activeLevel.elevation) < 0.05 && <AccessLabels home={home} />}
      {view === "plan" && !all && activeLevel && showDims && <PlanDimensions home={home} level={activeLevel} />}
      {showAnnotations && <AnnotationPins home={home} />}
      <SelectionBox />
      <CompassProbe northAngle={home.northAngle ?? 0} />
      {view === "plan" && <PlanCamera home={home} homeKey={homeKey} level={activeLevel} />}
      {view === "orbit" && <OrbitCamera home={home} homeKey={homeKey} level={activeLevel} />}
      {pov && povLevel && <PovCamera home={home} homeKey={homeKey} level={povLevel} props={props} />}
      {quality === "high" && view !== "plan" && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={0.6} intensity={2.2} distanceFalloff={0.8} halfRes quality="medium" />
          <SMAA />
        </EffectComposer>
      )}
    </>
  );
}

function Exposure() {
  const { gl } = useThree();
  const view = useApp((s) => s.view);
  useEffect(() => {
    const exposure: Record<string, number> = { plan: 1.0, orbit: 1.05, pov: 1.25, gallery: 1.0 };
    gl.toneMappingExposure = exposure[view] ?? 1;
  }, [gl, view]);
  return null;
}

export function Scene() {
  const view = useApp((s) => s.view);
  const quality = useApp((s) => s.quality);
  const dataGen = useData((s) => s.dataGeneration);
  const propGen = useData((s) => s.propGeneration);
  const set = useApp((s) => s.set);
  const glProps = useMemo(
    () => ({ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.AgXToneMapping, powerPreference: "high-performance" as const }),
    [],
  );
  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      gl={glProps}
      dpr={quality === "high" ? [1, 1.5] : 1}
      onPointerMissed={() => {
        if (!wasDrag()) set({ selection: null });
      }}
      className="scene-canvas"
    >
      <Exposure />
      <SceneErrorBoundary resetKey={`${dataGen}-${propGen}-${view}`}>
        <Suspense fallback={null}>{view === "gallery" ? <Gallery /> : <Labels><HomeScene /></Labels>}</Suspense>
      </SceneErrorBoundary>
      <ReadySignal />
      <CenterProbe />
    </Canvas>
  );
}
