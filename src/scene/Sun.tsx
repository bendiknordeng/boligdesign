import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Home } from "../model/types";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import { sunColor, sunState, sunTimes } from "../sun/sun";
import { homeBounds } from "./architecture";

/** Lettvekts himmelkuppel (erstatter tung Preetham Sky-shader og sparer GPU når man ser ut av vinduet). */
function FastSky({ sunDir, day, altitude }: { sunDir: THREE.Vector3; day: number; altitude: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color("#6e9fd4") },
          uHorizon: { value: new THREE.Color("#dde6ee") },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uSunColor: { value: new THREE.Color("#fff4dc") },
          uSunStrength: { value: 1 },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSunStrength;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
            float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
            col += uSunColor * (pow(sunDot, 14.0) * 0.22 + pow(sunDot, 320.0) * 1.1) * uSunStrength;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => () => mat.dispose(), [mat]);

  useEffect(() => {
    const low = 1 - THREE.MathUtils.smoothstep(altitude, 0, 12);
    const dayTop = new THREE.Color("#6b9cd4").lerp(new THREE.Color("#5b7aa8"), low * 0.6);
    const dayHor = new THREE.Color("#dde6ee").lerp(new THREE.Color("#f0c69c"), low * 0.75);
    const nightTop = new THREE.Color("#091124");
    const nightHor = new THREE.Color("#0d1426");
    mat.uniforms.uTop.value.copy(nightTop).lerp(dayTop, day);
    mat.uniforms.uHorizon.value.copy(nightHor).lerp(dayHor, day);
    mat.uniforms.uSunDir.value.copy(sunDir);
    mat.uniforms.uSunColor.value.set(sunColor(altitude));
    mat.uniforms.uSunStrength.value = THREE.MathUtils.smoothstep(altitude, -2, 6);
  }, [mat, sunDir, day, altitude]);

  return (
    <mesh frustumCulled={false} renderOrder={-100} material={mat}>
      <sphereGeometry args={[900, 16, 12]} />
    </mesh>
  );
}

export function useSun(home: Home | undefined) {
  const date = useApp((s) => s.date);
  const minutes = useApp((s) => s.minutes);
  const times = useMemo(() => sunTimes(date, home?.location), [date, home?.location]);
  return useMemo(() => sunState(date, minutes, home?.northAngle ?? 0, home?.location, times), [date, minutes, home?.northAngle, home?.location, times]);
}

const pmremCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

function getRoomEnvTexture(gl: THREE.WebGLRenderer): THREE.Texture {
  const hit = pmremCache.get(gl);
  if (hit) return hit;
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const rt = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  pmremCache.set(gl, rt.texture);
  return rt.texture;
}

const SKY_DAY = new THREE.Color("#bcd3ea");
const SKY_NIGHT = new THREE.Color("#0b1630");
const GND_DAY = new THREE.Color("#8a7d6a");
const GND_NIGHT = new THREE.Color("#0a0a10");
const FOG_DAY = new THREE.Color("#dde6ee");
const FOG_NIGHT = new THREE.Color("#0d1426");

/** Sol (retningslys med skygger), himmel og fyllys. */
export function SunLighting({ home }: { home: Home }) {
  const sun = useSun(home);
  const view = useApp((s) => s.view);
  const quality = useApp((s) => s.quality);
  const levelId = useApp((s) => s.levelId);
  const wallMode = useApp((s) => s.wallMode);
  const showFurniture = useApp((s) => s.showFurniture);
  const dataGen = useData((s) => s.dataGeneration);
  const propGen = useData((s) => s.propGeneration);
  const light = useRef<THREE.DirectionalLight>(null);
  const { scene, gl } = useThree();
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
  const skyColor = useMemo(() => SKY_DAY.clone().lerp(SKY_NIGHT, 1 - day), [day]);
  const groundColor = useMemo(() => GND_DAY.clone().lerp(GND_NIGHT, 1 - day), [day]);
  const background = useMemo(() => {
    if (view === "plan") return new THREE.Color("#ecebe7");
    return new THREE.Color("#0d1426");
  }, [view]);

  const fogRef = useRef<THREE.Fog | null>(null);
  useEffect(() => {
    if (view === "plan") {
      scene.background = background;
      scene.fog = null;
      return;
    }
    scene.background = day < 0.02 ? background : null;
    if (!fogRef.current) fogRef.current = new THREE.Fog("#dde6ee", 65, 240);
    fogRef.current.color.copy(FOG_DAY).lerp(FOG_NIGHT, 1 - day);
    if (scene.fog !== fogRef.current) scene.fog = fogRef.current;
  }, [scene, background, view, day]);

  useEffect(() => () => {
    scene.fog = null;
  }, [scene]);

  let shadowSize = 2048;
  if (quality === "ultra") shadowSize = 4096;
  else if (quality === "fast") shadowSize = 1024;

  // Oppdater kun skyggekartet når sol eller geometri faktisk endres (ikke 60 ganger/sek)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const id = requestAnimationFrame(() => {
      gl.shadowMap.needsUpdate = true;
    });
    return () => cancelAnimationFrame(id);
  }, [gl, pos, home, view, levelId, wallMode, showFurniture, shadowSize, dataGen, propGen]);

  // Nøytralt IBL-miljø (caches per WebGLRenderer så boligbytte er øyeblikkelig uten PMREM-lekkasje)
  useEffect(() => {
    scene.environment = getRoomEnvTexture(gl);
    return () => {
      scene.environment = null;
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
      {view !== "plan" && <FastSky sunDir={sun.direction} day={day} altitude={sun.altitude} />}
    </>
  );
}
