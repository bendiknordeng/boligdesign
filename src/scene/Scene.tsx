import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, SMAA } from "@react-three/postprocessing";
import { SMAAPreset } from "postprocessing";
import * as THREE from "three";
import { useApp } from "../state/store";
import { useActiveHome, useActiveLevel, useProps } from "./useHome";
import { clearPropCache } from "../props/engine";
import { clearMaterialCache } from "../materials/resolve";
import { SunLighting } from "./Sun";
import { LevelArchitecture, ShadowShell } from "./ArchView";
import { LevelItems } from "./Items";
import { Site } from "./Site";
import { AccessLabels, AnnotationPins, MeasureTool, PlanDimensions, RoomLabels, SelectionBox } from "./Overlays";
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
  useFrame((st) => {
    frames.current++;
    window.__boligdesignFrames = frames.current;
    if (frames.current < 20) st.invalidate();
    else if (frames.current === 20) window.__boligdesignReady = true;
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

function HomeScene({ settled }: { settled: boolean }) {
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

  const hq = quality === "ultra" || (quality === "high" && settled);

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
      <SelectionBox home={home} props={props} />
      <MeasureTool level={activeLevel} />
      <CompassProbe northAngle={home.northAngle ?? 0} />
      {view === "plan" && <PlanCamera home={home} homeKey={homeKey} level={activeLevel} />}
      {view === "orbit" && <OrbitCamera home={home} homeKey={homeKey} level={activeLevel} />}
      {pov && povLevel && <PovCamera home={home} homeKey={homeKey} level={povLevel} props={props} />}
      {quality !== "fast" && view !== "plan" && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO
            aoRadius={0.6}
            intensity={1.7}
            distanceFalloff={0.85}
            halfRes={!hq}
            depthAwareUpsampling
            aoSamples={hq ? 64 : 8}
            denoiseSamples={hq ? 16 : 4}
            denoiseRadius={hq ? 6 : 10}
          />
          <SMAA preset={SMAAPreset.MEDIUM} />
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
    if (import.meta.env.DEV) {
      (window as unknown as { __glInfo?: () => unknown }).__glInfo = () => ({
        memory: { ...gl.info.memory },
        render: { calls: gl.info.render.calls, triangles: gl.info.render.triangles },
        programs: gl.info.programs?.length ?? 0,
      });
    }
  }, [gl, view]);
  return null;
}

/** Vekker rendreren ved relevante 3D-endringer i demand-modus uten React-rerender. */
function isSceneStateChange(a: ReturnType<typeof useApp.getState>, b: ReturnType<typeof useApp.getState>) {
  return (
    a.homeId !== b.homeId ||
    a.versionId !== b.versionId ||
    a.view !== b.view ||
    a.levelId !== b.levelId ||
    a.wallMode !== b.wallMode ||
    a.showDims !== b.showDims ||
    a.showFurniture !== b.showFurniture ||
    a.showAnnotations !== b.showAnnotations ||
    a.showLabels !== b.showLabels ||
    a.lightsOn !== b.lightsOn ||
    a.date !== b.date ||
    a.minutes !== b.minutes ||
    a.quality !== b.quality ||
    a.selection !== b.selection ||
    a.annotations !== b.annotations ||
    a.povRequest !== b.povRequest ||
    a.focusRequest !== b.focusRequest ||
    a.galleryCategory !== b.galleryCategory ||
    a.viewpoint !== b.viewpoint ||
    a.cam !== b.cam ||
    a.measureMode !== b.measureMode
  );
}

function InvalidateOnState() {
  const { invalidate } = useThree();
  const dataGen = useData((s) => s.dataGeneration);
  const propGen = useData((s) => s.propGeneration);
  useEffect(() => {
    let raf = 0;
    const kick = () => {
      invalidate();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => invalidate());
    };
    const unsub = useApp.subscribe((cur, prev) => {
      if (isSceneStateChange(cur, prev)) kick();
    });
    return () => {
      unsub();
      cancelAnimationFrame(raf);
    };
  }, [invalidate]);
  useEffect(() => {
    invalidate();
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [invalidate, dataGen, propGen]);
  return null;
}

export function Scene() {
  const view = useApp((s) => s.view);
  const quality = useApp((s) => s.quality);
  const playing = useApp((s) => s.playing);
  const homeId = useApp((s) => s.homeId);
  const dataGen = useData((s) => s.dataGeneration);
  const propGen = useData((s) => s.propGeneration);
  const set = useApp((s) => s.set);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const [active, setActive] = useState(true);
  const prevHomeRef = useRef(homeId);

  // Frigjør forrige boligs prop-geometrier, materialer og teksturer før ny bolig bygges
  if (homeId && prevHomeRef.current && prevHomeRef.current !== homeId) {
    clearPropCache();
    clearMaterialCache();
  }
  prevHomeRef.current = homeId;

  useEffect(() => {
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const wake = (ms = 750) => {
      setActive(true);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setActive(false), ms);
    };
    // Gi første oppstart tid til ReadySignal + evt. kamera-animasjon
    wake(1400);
    const inCanvas = (e: Event) => {
      const t = e.target as HTMLElement | null;
      return !t || Boolean(t.closest(".scene-canvas"));
    };
    const onCanvasInput = (e: Event) => {
      if (inCanvas(e)) wake(750);
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons !== 0 && inCanvas(e)) wake(750);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "p") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, dialog")) return;
      wake(750);
    };
    const onResize = () => wake(750);
    const onVis = () => {
      setHidden(document.hidden);
      if (!document.hidden) wake(750);
    };
    const unsub = useApp.subscribe((cur, prev) => {
      if (isSceneStateChange(cur, prev)) wake(800);
    });
    window.addEventListener("pointerdown", onCanvasInput, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("wheel", onCanvasInput, { passive: true });
    window.addEventListener("keydown", onKey, { passive: true });
    window.addEventListener("touchstart", onCanvasInput, { passive: true });
    window.addEventListener("touchmove", onCanvasInput, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(idleTimer);
      unsub();
      window.removeEventListener("pointerdown", onCanvasInput);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("wheel", onCanvasInput);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onCanvasInput);
      window.removeEventListener("touchmove", onCanvasInput);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [homeId, view, dataGen, propGen]);

  let frameloop: "always" | "demand" | "never" = "demand";
  if (hidden) frameloop = "never";
  else if (active || playing) frameloop = "always";

  const glProps = useMemo(
    () => ({ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.AgXToneMapping, powerPreference: "high-performance" as const }),
    [],
  );
  return (
    <Canvas
      frameloop={frameloop}
      shadows={{ type: THREE.PCFShadowMap }}
      gl={glProps}
      dpr={quality === "fast" ? 1 : [1, 2]}
      onPointerMissed={() => {
        if (!wasDrag()) set({ selection: null });
      }}
      className="scene-canvas"
    >
      <Exposure />
      <InvalidateOnState />
      <SceneErrorBoundary resetKey={`${dataGen}-${propGen}-${view}`}>
        <Suspense fallback={null}>{view === "gallery" ? <Gallery /> : <Labels><HomeScene key={homeId} settled={!active && !playing} /></Labels>}</Suspense>
      </SceneErrorBoundary>
      <ReadySignal />
      <CenterProbe />
    </Canvas>
  );
}
