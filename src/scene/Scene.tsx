import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, SMAA } from "@react-three/postprocessing";
import { SMAAPreset } from "postprocessing";
import * as THREE from "three";
import { useApp } from "../state/store";
import { useSceneLoad } from "../state/sceneLoad";
import { useActiveHome, useActiveLevel, useProps } from "./useHome";
import { pruneHomeMaterials } from "../materials/resolve";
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

/** Signaliserer til skjermbilde-skriptet at scenen har rendret ferdig (inkl. progressiv lasting). */
function ReadySignal() {
  const frames = useRef(0);
  const loading = useSceneLoad((s) => s.loading !== null);
  useFrame((st) => {
    if (loading) {
      frames.current = 0;
      st.invalidate();
      return;
    }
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

type LoadStage = "arch" | "items" | "site" | "ready";

function HomeScene({ homeId, settled, isSwitch }: { homeId: string; settled: boolean; isSwitch: boolean }) {
  const { entry, version, home } = useActiveHome(homeId);
  const { level: active, all, levels } = useActiveLevel(home);
  const view = useApp((s) => s.view);
  const wallMode = useApp((s) => s.wallMode);
  const showFurniture = useApp((s) => s.showFurniture);
  const showDims = useApp((s) => s.showDims);
  const showLabels = useApp((s) => s.showLabels);
  const showAnnotations = useApp((s) => s.showAnnotations);
  const quality = useApp((s) => s.quality);
  const props = useProps(entry?.id);
  const { invalidate } = useThree();

  const [stage, setStage] = useState<LoadStage>("arch");
  const levelProgressRef = useRef(new Map<string, { loaded: number; total: number }>());

  const pov = view === "pov";
  const activeLevel = active ?? levels[levels.length - 1];
  const visible = useMemo(
    () => (pov || all ? levels : levels.filter((l) => l.elevation <= (activeLevel?.elevation ?? 0) + 1e-6)),
    [pov, all, levels, activeLevel],
  );
  const totalVisibleItems = useMemo(
    () => (showFurniture ? visible.reduce((sum, l) => sum + (l.items?.length ?? 0), 0) : 0),
    [showFurniture, visible],
  );

  // Trinnvis montering: arkitektur → møbler (tidsdelt) → nabolag → ferdig
  useEffect(() => {
    if (!entry) return;
    if (stage === "arch") {
      useSceneLoad.getState().setLoading({
        homeId: entry.id,
        name: entry.meta.name,
        stage: "Arkitektur",
        progress: 0.22,
        switching: false,
        isSwitch,
      });
      const id = requestAnimationFrame(() => {
        setStage(totalVisibleItems > 0 ? "items" : "site");
        invalidate();
      });
      return () => cancelAnimationFrame(id);
    }
    if (stage === "items") {
      if (totalVisibleItems === 0) {
        setStage("site");
        return;
      }
      useSceneLoad.getState().setLoading({
        homeId: entry.id,
        name: entry.meta.name,
        stage: "Møbler",
        progress: 0.3,
        switching: false,
        isSwitch,
      });
      return;
    }
    if (stage === "site") {
      useSceneLoad.getState().setLoading({
        homeId: entry.id,
        name: entry.meta.name,
        stage: "Nabolag",
        progress: 0.92,
        switching: false,
        isSwitch,
      });
      const id = requestAnimationFrame(() => {
        setStage("ready");
        invalidate();
      });
      return () => cancelAnimationFrame(id);
    }
    useSceneLoad.getState().setLoading(null);
    invalidate();
  }, [stage, entry, totalVisibleItems, invalidate, isSwitch]);

  const onLevelProgress = useCallback(
    (levelId: string, loaded: number, total: number) => {
      if (!entry) return;
      levelProgressRef.current.set(levelId, { loaded, total });
      let sumLoaded = 0;
      let sumTotal = 0;
      let allDone = true;
      for (const l of visible) {
        const expected = l.items?.length ?? 0;
        if (expected === 0) continue;
        const rec = levelProgressRef.current.get(l.id);
        sumTotal += expected;
        if (rec) {
          sumLoaded += Math.min(rec.loaded, expected);
          if (rec.loaded < expected) allDone = false;
        } else {
          allDone = false;
        }
      }
      if (stage === "items") {
        const ratio = sumTotal > 0 ? sumLoaded / sumTotal : 1;
        useSceneLoad.getState().setLoading({
          homeId: entry.id,
          name: entry.meta.name,
          stage: "Møbler",
          progress: 0.28 + ratio * 0.6,
          switching: false,
          isSwitch,
        });
        if (allDone) {
          requestAnimationFrame(() => {
            setStage((cur) => (cur === "items" ? "site" : cur));
            invalidate();
          });
        }
      }
    },
    [entry, visible, stage, invalidate, isSwitch],
  );

  if (!home || !entry || !version) return null;

  const showItemsNow = showFurniture && stage !== "arch";
  const showSiteNow = stage === "site" || stage === "ready";

  const optsFor = (isActive: boolean): BuildOpts => {
    if (pov) return { hideInteriorDoors: true, includeCeilings: true, includeRoof: true, includeWalls: true, includeOpenings: true };
    if (all) return { includeCeilings: false, includeRoof: true, includeWalls: true, includeOpenings: true };
    if (!isActive) return { includeCeilings: false, includeRoof: false, includeWalls: true, includeOpenings: true };
    const cut = wallMode === "cut" ? 1.2 : undefined;
    return { includeCeilings: false, includeRoof: false, includeWalls: wallMode !== "none", includeOpenings: wallMode !== "none", cutHeight: cut };
  };

  const homeKey = `${entry.id}/${version.id}`;
  const povLevel = activeLevel ?? levels[0];

  const hq = stage === "ready" && (quality === "ultra" || (quality === "high" && settled));

  return (
    <>
      <SunLighting home={home} />
      {showSiteNow && <Site home={home} />}
      <ShadowShell home={home} />
      {visible.map((l) => {
        const idx = levels.indexOf(l);
        return (
          <group key={l.id}>
            <LevelArchitecture home={home} level={l} levelsAbove={levels.slice(idx + 1)} opts={optsFor(l === activeLevel)} />
            {showItemsNow && (
              <LevelItems
                home={home}
                level={l}
                props={props}
                onProgress={(loaded, total) => onLevelProgress(l.id, loaded, total)}
              />
            )}
          </group>
        );
      })}
      {!pov && !all && activeLevel && showLabels && <RoomLabels home={home} level={activeLevel} showDims={showDims} />}
      {!pov && !all && activeLevel && showLabels && Math.abs(activeLevel.elevation) < 0.05 && <AccessLabels home={home} />}
      {view === "plan" && !all && activeLevel && showDims && <PlanDimensions home={home} level={activeLevel} />}
      {showAnnotations && <AnnotationPins home={home} />}
      <SelectionBox home={home} props={props} />
      <MeasureTool level={activeLevel} />
      <CompassProbe northAngle={home.northAngle ?? 0} />
      {view === "plan" && <PlanCamera home={home} homeKey={homeKey} level={activeLevel} />}
      {view === "orbit" && <OrbitCamera home={home} homeKey={homeKey} level={activeLevel} />}
      {pov && povLevel && <PovCamera home={home} homeKey={homeKey} level={povLevel} props={props} />}
      {stage === "ready" && quality !== "fast" && view !== "plan" && (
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
  const homes = useData((s) => s.homes);
  const dataGen = useData((s) => s.dataGeneration);
  const propGen = useData((s) => s.propGeneration);
  const set = useApp((s) => s.set);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const [active, setActive] = useState(true);
  const [committedHomeId, setCommittedHomeId] = useState(() => homeId || homes[0]?.id || "");
  const [isSwitchLoad, setIsSwitchLoad] = useState(false);

  // Optimistisk boligbytte: la UI lukke meny og tegne blåkopi-lasteskjerm før ny 3D-scene monteres.
  useEffect(() => {
    const targetId = homeId || homes[0]?.id || "";
    if (!targetId) return;
    if (!committedHomeId) {
      setCommittedHomeId(targetId);
      return;
    }
    if (targetId === committedHomeId) {
      if (useSceneLoad.getState().loading?.switching) useSceneLoad.getState().setLoading(null);
      return;
    }
    const nextEntry = homes.find((h) => h.id === targetId);
    useSceneLoad.getState().setLoading({
      homeId: targetId,
      name: nextEntry?.meta.name ?? targetId,
      stage: "Arkitektur",
      progress: 0.1,
      switching: true,
      isSwitch: true,
    });
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        pruneHomeMaterials(targetId);
        setIsSwitchLoad(true);
        setCommittedHomeId(targetId);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [homeId, committedHomeId, homes]);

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
  const isSwitching = Boolean(homeId && committedHomeId && homeId !== committedHomeId);
  return (
    <Canvas
      frameloop={frameloop}
      shadows={{ type: THREE.PCFShadowMap }}
      gl={glProps}
      dpr={quality === "fast" ? 1 : [1, 2]}
      onPointerMissed={() => {
        if (!wasDrag()) set({ selection: null });
      }}
      className={`scene-canvas ${isSwitching ? "switching" : ""}`}
    >
      <Exposure />
      <InvalidateOnState />
      <SceneErrorBoundary resetKey={`${dataGen}-${propGen}-${view}-${committedHomeId}`}>
        <Suspense fallback={null}>
          {view === "gallery" ? (
            <Gallery />
          ) : (
            <Labels>
              <HomeScene key={committedHomeId} homeId={committedHomeId} settled={!active && !playing} isSwitch={isSwitchLoad} />
            </Labels>
          )}
        </Suspense>
      </SceneErrorBoundary>
      <ReadySignal />
      <CenterProbe />
    </Canvas>
  );
}
