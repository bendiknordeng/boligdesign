import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Home } from "../model/types";
import { useApp } from "../state/store";
import { sunColor, sunState, sunTimes } from "../sun/sun";
import { homeBounds } from "./architecture";

export function useSun(home: Home | undefined) {
  const date = useApp((s) => s.date);
  const minutes = useApp((s) => s.minutes);
  const times = useMemo(() => sunTimes(date, home?.location), [date, home?.location]);
  return useMemo(() => sunState(date, minutes, home?.northAngle ?? 0, home?.location, times), [date, minutes, home?.northAngle, home?.location, times]);
}

/** Sol (retningslys med skygger), himmel og fyllys. */
export function SunLighting({ home }: { home: Home }) {
  const sun = useSun(home);
  const view = useApp((s) => s.view);
  const quality = useApp((s) => s.quality);
  const light = useRef<THREE.DirectionalLight>(null);
  const { scene } = useThree();
  const b = useMemo(() => homeBounds(home), [home]);
  const center = useMemo(() => new THREE.Vector3(b.cx, (b.bottom + b.top) / 2, -b.cy), [b]);
  const radius = Math.max(b.w, b.h) / 2 + 24;

  const day = sun.daylight;
  const sunIntensity = 3.2 * THREE.MathUtils.smoothstep(sun.altitude, -1, 6);
  const color = sunColor(sun.altitude);

  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.copy(center);
    l.target.updateMatrixWorld();
    scene.add(l.target);
    const cam = l.shadow.camera;
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.near = 1;
    cam.far = 400;
    cam.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
    return () => {
      scene.remove(l.target);
    };
  }, [center, radius, scene]);

  const pos = useMemo(() => center.clone().add(sun.direction.clone().multiplyScalar(150)), [center, sun.direction]);
  const skyColor = new THREE.Color("#bcd3ea").lerp(new THREE.Color("#0b1630"), 1 - day);
  const groundColor = new THREE.Color("#8a7d6a").lerp(new THREE.Color("#0a0a10"), 1 - day);
  const background = useMemo(() => {
    if (view === "plan") return new THREE.Color("#ecebe7");
    return new THREE.Color("#0d1426");
  }, [view]);

  const fogColor = useMemo(
    () => new THREE.Color("#dde6ee").lerp(new THREE.Color("#0d1426"), 1 - day),
    [day],
  );
  useEffect(() => {
    scene.background = view === "plan" ? background : null;
    if (view !== "plan" && day < 0.02) scene.background = background;
    scene.fog = view === "plan" ? null : new THREE.Fog(fogColor, 65, 240);
    return () => {
      scene.fog = null;
    };
  }, [scene, background, fogColor, view, day]);

  const shadowSize = quality === "high" ? 4096 : 2048;
  const { gl } = useThree();

  // Nøytralt IBL-miljø for refleksjoner og myk fyll (styrke følger dagslyset)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  useEffect(() => {
    scene.environmentIntensity = (view === "pov" ? 0.45 : 0.3) * (0.08 + 0.92 * day);
  }, [scene, day, view]);

  return (
    <>
      <directionalLight
        ref={light}
        position={pos}
        intensity={sunIntensity}
        color={color}
        castShadow={sunIntensity > 0.01}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <hemisphereLight args={[skyColor, groundColor, (view === "pov" ? 0.5 : 0.25) + (view === "pov" ? 1.0 : 0.75) * day]} />
      <ambientLight intensity={0.06 + 0.12 * day} color={day > 0.2 ? "#ffffff" : "#6b7aa8"} />
      {view !== "plan" && day > 0.02 && (
        <Sky
          distance={4500}
          sunPosition={sun.direction.clone().multiplyScalar(100)}
          turbidity={6}
          rayleigh={sun.altitude < 8 ? 2.5 : 1.2}
          mieCoefficient={0.005}
          mieDirectionalG={0.85}
        />
      )}
    </>
  );
}
