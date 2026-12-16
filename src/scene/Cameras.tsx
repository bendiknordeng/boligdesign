import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MapControls, OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import type { Home, Level, Vec2 } from "../model/types";
import { useApp } from "../state/store";
import { homeBounds, levelHeight, openingDefaults, wallFrame, wallThickness } from "./architecture";
import { bounds, distanceToSegment, facingToDeg, interiorPoint } from "../model/geometry";
import { useGestures } from "./gestures";
import { buildingInfo, galleryRailSegments } from "./Site";
import { resolveItem } from "./Items";
import { buildProp, type PropDef } from "../props/engine";
import { useData } from "../state/data";
import { wasDrag } from "./dragGuard";
import { pressed } from "./keys";
import { recall, remember } from "./cameraMemory";
import { parseOrbitCam, parsePlanCam, parsePovCam, registerCameraProbe } from "./capture";
import { pointInPolygon } from "../model/geometry";
type OrbitControlsImpl = { target: THREE.Vector3; update: () => void };

// Samme grenser som i styles.css. Sentrer i den frie flaten mellom menyene.
function frame(width: number, height: number) {
  const compact = width <= 900 || height <= 640;
  const landscape = height <= 500 && width >= 600;
  const side = compact ? 12 : 76;
  const top = compact && !landscape ? 112 : 90;
  let bottom = compact ? 120 : 140;
  if (landscape) bottom = 84;
  return {
    width: Math.max(100, width - side * 2),
    height: Math.max(100, height - top - bottom),
    y: (top - bottom) / 2,
  };
}

function framingBounds(home: Home, all: boolean) {
  const b = homeBounds(home);
  const building = all && buildingInfo(home);
  if (!building) return b;
  return { ...bounds(building.footprint), bottom: building.ground, top: Math.max(b.top, building.topOfBuilding) };
}

// ─── Plan (ortografisk ovenfra) ──────────────────────────────────────────────

export function PlanCamera({ home, homeKey, level }: { home: Home; homeKey: string; level: Level | undefined }) {
  const cam = useRef<THREE.OrthographicCamera>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  const { size, camera } = useThree();
  const focus = useApp((s) => s.focusRequest);
  const camParam = useApp((s) => s.cam);
  const all = useApp((s) => s.levelId === "all");
  const b = useMemo(() => framingBounds(home, all), [home, all]);
  const ready = useRef(false);

  useEffect(() => registerCameraProbe(() => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl) return null;
    return { view: "plan", x: ctl.target.x, y: -ctl.target.z, zoom: c.zoom };
  }), []);

  const fit = (cx: number, cy: number, w: number, h: number) => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl) return;
    const f = frame(size.width, size.height);
    const pad = 1.2;
    c.zoom = Math.min(f.width / (w + pad * 2), f.height / (h + pad * 2));
    const tx = cx;
    const ty = cy + f.y / c.zoom;
    c.position.set(tx, 200, -ty);
    c.up.set(0, 0, -1);
    c.lookAt(tx, 0, -ty);
    ctl.target.set(tx, 0, -ty);
    c.updateProjectionMatrix();
    ctl.update();
  };

  useEffect(() => {
    // Drei kobler kontrollene til standardkameraet etter første rendering.
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl || camera !== c) return;
    const m = recall("plan");
    const first = !ready.current;
    ready.current = true;
    const explicit = first ? parsePlanCam(camParam) : null;
    const room = level?.rooms.find((r) => r.id === focus?.room);
    if (explicit) {
      c.zoom = explicit.zoom;
      c.position.set(explicit.x, 200, -explicit.y);
      c.up.set(0, 0, -1);
      c.lookAt(explicit.x, 0, -explicit.y);
      ctl.target.set(explicit.x, 0, -explicit.y);
      c.updateProjectionMatrix();
      ctl.update();
    } else if (room) {
      const r = bounds(room.polygon);
      fit(r.cx, r.cy, r.w, r.h);
    } else if (first && !focus && m?.homeKey === homeKey && m.width === size.width && m.height === size.height && m.all === all) {
      c.zoom = m.zoom;
      c.position.set(m.x, 200, m.z);
      ctl.target.set(m.x, 0, m.z);
      c.updateProjectionMatrix();
      ctl.update();
    } else {
      fit(b.cx, b.cy, b.w, b.h);
    }
  }, [camera, size.width, size.height, homeKey, all, focus?.nonce]);

  const { gl } = useThree();
  const surface = gl.domElement.parentElement!;
  const ndc = (x: number, y: number) => {
    const r = gl.domElement.getBoundingClientRect();
    return new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0);
  };
  const pan = (dx: number, dy: number) => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl) return;
    const d = new THREE.Vector3(-dx / c.zoom, 0, -dy / c.zoom);
    c.position.add(d);
    ctl.target.add(d);
    ctl.update();
  };
  useGestures(surface, {
    onMove: pan,
    onTrackpad: (dx, dy) => pan(-dx, -dy),
    onZoom: (f, x, y) => {
      const c = cam.current;
      const ctl = controls.current;
      if (!c || !ctl) return;
      const area = frame(size.width, size.height);
      const mouse = ndc(x ?? size.width / 2, y ?? size.height / 2 + area.y);
      c.updateMatrixWorld();
      const before = mouse.clone().unproject(c);
      c.zoom = THREE.MathUtils.clamp(c.zoom * f, 4, 800);
      c.updateProjectionMatrix();
      const after = mouse.unproject(c);
      const d = before.sub(after);
      d.y = 0;
      c.position.add(d);
      ctl.target.add(d);
      ctl.update();
    },
  });

  const lastSave = useRef(0);
  useFrame((st, dt) => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl || !ready.current) return;
    if (st.clock.elapsedTime - lastSave.current > 0.5) {
      lastSave.current = st.clock.elapsedTime;
      remember("plan", { homeKey, width: size.width, height: size.height, all, x: ctl.target.x, z: ctl.target.z, zoom: c.zoom });
    }
    const v = (600 * Math.min(dt, 0.05)) / c.zoom;
    const d = new THREE.Vector3();
    if (pressed.has("arrowleft")) d.x -= v;
    if (pressed.has("arrowright")) d.x += v;
    if (pressed.has("arrowup")) d.z -= v;
    if (pressed.has("arrowdown")) d.z += v;
    if (d.lengthSq() === 0) return;
    c.position.add(d);
    ctl.target.add(d);
    ctl.update();
    st.invalidate();
  });

  return (
    <>
      <OrthographicCamera ref={cam} makeDefault near={0.1} far={1000} position={[b.cx, 200, -b.cy]} up={[0, 0, -1]} zoom={30} />
      <MapControls
        ref={controls as never} domElement={surface}
        mouseButtons={{ LEFT: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN }}
        enableRotate={false} minZoom={4} maxZoom={800} screenSpacePanning enableDamping={false}
      />
    </>
  );
}

// ─── Skrå / 3D-orbit ─────────────────────────────────────────────────────────


export function OrbitCamera({ home, homeKey, level }: { home: Home; homeKey: string; level: Level | undefined }) {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  const focus = useApp((s) => s.focusRequest);
  const camParam = useApp((s) => s.cam);
  const all = useApp((s) => s.levelId === "all");
  const b = useMemo(() => framingBounds(home, all), [home, all]);
  const ready = useRef(false);
  const anim = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; t: number } | null>(null);

  const { camera, size } = useThree();

  useEffect(() => registerCameraProbe(() => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl) return null;
    return { view: "orbit", pos: [c.position.x, c.position.y, c.position.z], target: [ctl.target.x, ctl.target.y, ctl.target.z] };
  }), []);

  useEffect(() => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl || camera !== c) return;
    const f = frame(size.width, size.height);
    if (ready.current && focus?.room && c.view?.width === size.width && c.view?.height === size.height) return;
    c.setViewOffset(size.width, size.height, 0, -f.y, size.width, size.height);
    const first = !ready.current;
    ready.current = true;
    anim.current = null;
    const m = recall("orbit");
    const explicit = first ? parseOrbitCam(camParam) : null;
    if (explicit) {
      c.position.set(...explicit.pos);
      ctl.target.set(...explicit.target);
    } else if (first && !focus && m?.homeKey === homeKey && m.all === all && m.width === size.width && m.height === size.height) {
      c.position.set(...m.pos);
      ctl.target.set(...m.target);
    } else {
      const y = all ? (b.top + b.bottom) / 2 : (level?.elevation ?? 0) + 1;
      const span = b.w * 0.81 + b.h * 0.59;
      const depth = b.w * 0.59 + b.h * 0.81;
      const height = all ? b.top - b.bottom : 2.8;
      const scale = size.height / (2 * Math.tan(THREE.MathUtils.degToRad(c.fov / 2)));
      const distance = scale * Math.max(span / f.width, (depth * 0.72 + height * 0.7) / f.height) + depth * 0.24;
      ctl.target.set(b.cx, y, -b.cy);
      c.position.set(0.55, 0.98, 0.75).setLength(distance).add(ctl.target);
    }
    ctl.update();
  }, [camera, size.width, size.height, homeKey, all, level?.id, focus?.nonce]);

  useEffect(() => {
    if (camera !== cam.current || !focus?.room || !level || !controls.current) return;
    const r = level.rooms.find((x) => x.id === focus.room);
    if (!r) return;
    const p = interiorPoint(r.polygon);
    const room = bounds(r.polygon);
    const f = frame(size.width, size.height);
    const d = Math.max(room.w, room.h) * 1.5 * Math.max(1, size.height / f.width) + 3;
    const target = new THREE.Vector3(p[0], level.elevation + 0.6, -p[1]);
    const dir = cam.current.position.clone().sub(controls.current.target).normalize();
    if (dir.y < 0.5) dir.set(dir.x, 0.8, dir.z).normalize();
    anim.current = { target, pos: target.clone().add(dir.multiplyScalar(d)), t: 0 };
  }, [camera, focus?.nonce, size.width, size.height]);

  const { gl, scene } = useThree();
  const surface = gl.domElement.parentElement!;
  const move = useApp((s) => s.moveView === "orbit");
  const groundHit = (x: number, y: number) => {
    const c = cam.current!;
    const r = gl.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), c);
    const hits = ray.intersectObjects(scene.children, true).filter((h) => (h.object as THREE.Mesh).isMesh && h.object.visible);
    const solid = hits.find((h) => {
      const m = (h.object as THREE.Mesh).material as THREE.Material;
      return m && m.colorWrite !== false && !m.transparent;
    });
    if (solid) return solid.point;
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -controls.current!.target.y), p) ?? controls.current!.target.clone();
  };
  const pan = (dx: number, dy: number) => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl) return;
    anim.current = null;
    const metersPerPixel = 2 * c.position.distanceTo(ctl.target) * Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) / size.height;
    const d = new THREE.Vector3(-dx, dy, 0).applyQuaternion(c.quaternion).multiplyScalar(metersPerPixel);
    c.position.add(d);
    ctl.target.add(d);
    ctl.update();
  };
  const rotate = (dx: number, dy: number) => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl) return;
    anim.current = null;
    const sph = new THREE.Spherical().setFromVector3(c.position.clone().sub(ctl.target));
    const speed = 2 * Math.PI * 0.55 / size.height;
    sph.theta -= dx * speed;
    sph.phi = THREE.MathUtils.clamp(sph.phi - dy * speed, 0.05, Math.PI * 0.495);
    c.position.copy(ctl.target).add(new THREE.Vector3().setFromSpherical(sph));
    ctl.update();
  };
  useGestures(surface, {
    onMove: pan,
    onLook: rotate,
    onTrackpad: (dx, dy, shift) => {
      if (shift) rotate(dx, dy);
      else pan(-dx, -dy);
    },
    onZoom: (f, x, y) => {
      const c = cam.current;
      const ctl = controls.current;
      if (!c || !ctl) return;
      anim.current = null;
      // Bruk samme dybde som rotasjonssenteret. Tak, bakke og naboer
      // bak pekeren skal ikke gi hopp i hastighet eller rotasjonspunkt.
      const distance = c.position.distanceTo(ctl.target);
      const next = THREE.MathUtils.clamp(distance / f, 0.5, 600);
      const anchor = ctl.target.clone();
      if (x !== undefined && y !== undefined) {
        c.updateMatrixWorld();
        const r = surface.getBoundingClientRect();
        anchor.project(c);
        anchor.x = ((x - r.left) / r.width) * 2 - 1;
        anchor.y = 1 - ((y - r.top) / r.height) * 2;
        anchor.unproject(c);
      }
      c.position.lerp(anchor, 1 - next / distance);
      ctl.target.lerp(anchor, 1 - next / distance);
      ctl.update();
    },
    onRotate: (deg) => {
      const c = cam.current;
      const ctl = controls.current;
      if (!c || !ctl) return;
      const offset = c.position.clone().sub(ctl.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), (-deg * Math.PI) / 180);
      c.position.copy(ctl.target).add(offset);
      ctl.update();
    },
  });

  // Dobbeltklikk: fly til punktet
  useEffect(() => {
    const el = surface;
    const dbl = (e: MouseEvent) => {
      if (wasDrag()) return;
      const c = cam.current;
      const ctl = controls.current;
      if (!c || !ctl) return;
      const p = groundHit(e.clientX, e.clientY);
      const offset = c.position.clone().sub(ctl.target).multiplyScalar(0.6);
      anim.current = { target: p.clone(), pos: p.clone().add(offset), t: 0 };
    };
    el.addEventListener("dblclick", dbl);
    return () => el.removeEventListener("dblclick", dbl);
  }, [surface]);

  const lastSave = useRef(0);
  useFrame((st, dt) => {
    const c0 = cam.current;
    const ctl0 = controls.current;
    if (ready.current && c0 && ctl0 && st.clock.elapsedTime - lastSave.current > 0.5) {
      lastSave.current = st.clock.elapsedTime;
      remember("orbit", { homeKey, width: size.width, height: size.height, all, pos: c0.position.toArray() as [number, number, number], target: ctl0.target.toArray() as [number, number, number] });
    }
    if (c0 && ctl0) {
      const k = Math.min(dt, 0.05);
      let dTheta = 0;
      let dPhi = 0;
      if (pressed.has("arrowleft")) dTheta += 1.4 * k;
      if (pressed.has("arrowright")) dTheta -= 1.4 * k;
      if (pressed.has("arrowup")) dPhi -= 1.0 * k;
      if (pressed.has("arrowdown")) dPhi += 1.0 * k;
      if (dTheta || dPhi) {
        anim.current = null;
        const sph = new THREE.Spherical().setFromVector3(c0.position.clone().sub(ctl0.target));
        sph.theta += dTheta;
        sph.phi = THREE.MathUtils.clamp(sph.phi + dPhi, 0.05, Math.PI * 0.495);
        c0.position.copy(ctl0.target).add(new THREE.Vector3().setFromSpherical(sph));
        ctl0.update();
        st.invalidate();
      }
    }
    const a = anim.current;
    if (!a || !cam.current || !controls.current) return;
    a.t = Math.min(1, a.t + dt * 2.2);
    const k = 1 - Math.pow(1 - a.t, 3);
    cam.current.position.lerp(a.pos, k * 0.35);
    controls.current.target.lerp(a.target, k * 0.35);
    controls.current.update();
    if (a.t >= 1) {
      cam.current.position.copy(a.pos);
      controls.current.target.copy(a.target);
      controls.current.update();
      anim.current = null;
    } else {
      st.invalidate();
    }
  });

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault fov={40} near={0.05} far={6000} />
      <OrbitControls
        ref={controls as never} domElement={surface}
        mouseButtons={{
          LEFT: move ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.PAN,
        }}
        touches={{ ONE: move ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        onStart={() => { anim.current = null; }}
        enableDamping={false} maxPolarAngle={Math.PI * 0.495} minDistance={0.5}
        maxDistance={600} screenSpacePanning rotateSpeed={0.55}
      />
    </>
  );
}

// ─── POV (førsteperson) ──────────────────────────────────────────────────────

const EYE = 1.62;
const POV_FOV = 80;
const POV_REF_ASPECT = 1.5;
const RADIUS = 0.22;

/** Behold bredt horisontalt synsfelt i POV også når vinduet er smalt (f.eks. split-screen). */
function effectivePovFov(baseFov: number, width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= POV_REF_ASPECT) return baseFov;
  const half = THREE.MathUtils.degToRad(baseFov / 2);
  const vRad = 2 * Math.atan((Math.tan(half) * POV_REF_ASPECT) / Math.max(0.45, aspect));
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vRad), baseFov, 112);
}

interface Segment {
  a: Vec2;
  b: Vec2;
}

/** Kollisjonssegmenter: vegger minus dør-/gangåpninger, pluss rekkverk. */
function collisionSegments(home: Home, level: Level): Segment[] {
  const segs: Segment[] = [];
  const H = levelHeight(home, level);
  for (const w of level.walls ?? []) {
    const f = wallFrame(w, 0);
    const t = wallThickness(w, home, level);
    const passable = (w.openings ?? [])
      .filter((o) => {
        if (o.type === "window" || o.type === "glassWall") return false;
        if (o.doorUse === "closet" || o.doorUse === "entrance") return false;
        return openingDefaults(o, H).sill < 0.3;
      })
      .map((o) => [o.at - o.width / 2 + 0.05, o.at + o.width / 2 - 0.05] as [number, number])
      .sort((x, y) => x[0] - y[0]);
    let s = 0;
    const pt = (d: number, side: number): Vec2 => [w.from[0] + f.dir[0] * d + f.left[0] * side, w.from[1] + f.dir[1] * d + f.left[1] * side];
    const pushRange = (s0: number, s1: number) => {
      if (s1 - s0 < 0.01) return;
      for (const side of [t / 2, -t / 2]) segs.push({ a: pt(s0, side), b: pt(s1, side) });
    };
    for (const [a, b] of passable) {
      pushRange(s, a);
      s = Math.max(s, b);
    }
    pushRange(s, f.L);
  }
  for (const r of level.railings ?? []) for (let i = 0; i < r.path.length - 1; i++) segs.push({ a: r.path[i], b: r.path[i + 1] });
  if (Math.abs(level.elevation) < 0.05) segs.push(...galleryRailSegments(home));
  return segs;
}

function collide(p: Vec2, segs: Segment[]): Vec2 {
  let q: Vec2 = [p[0], p[1]];
  for (let iter = 0; iter < 3; iter++) {
    for (const s of segs) {
      const d = distanceToSegment(q, s.a, s.b);
      if (d >= RADIUS) continue;
      const dx = s.b[0] - s.a[0];
      const dy = s.b[1] - s.a[1];
      const len2 = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((q[0] - s.a[0]) * dx + (q[1] - s.a[1]) * dy) / len2));
      const cx = s.a[0] + t * dx;
      const cy = s.a[1] + t * dy;
      let nx = q[0] - cx;
      let ny = q[1] - cy;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      q = [cx + nx * RADIUS, cy + ny * RADIUS];
    }
  }
  return q;
}

interface StairInfo {
  levelId: string;
  elevation: number;
  rise: number;
  inv: THREE.Matrix4;
  box: THREE.Box3;
}

/** Alle trapper i boligen (props med `rise`-parameter). */
function collectStairs(home: Home, props: Map<string, PropDef>, gen: number): StairInfo[] {
  const out: StairInfo[] = [];
  for (const l of home.levels)
    for (const it of l.items ?? []) {
      const def = props.get(it.prop);
      if (!def || !("rise" in def.params)) continue;
      const r = resolveItem(home, l, it, def, gen);
      const params = { ...def.params, ...(it.params ?? {}) } as { rise: number };
      const m = new THREE.Matrix4().compose(r.position, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.rotationY), new THREE.Vector3(r.scale, r.scale, r.scale));
      out.push({ levelId: l.id, elevation: l.elevation, rise: params.rise, inv: m.clone().invert(), box: buildProp(def, it.params, gen).box });
    }
  return out;
}

export function PovCamera({ home, homeKey, level, props }: { home: Home; homeKey: string; level: Level; props: Map<string, PropDef> }) {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const { gl, size } = useThree();
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const surface = gl.domElement.parentElement!;
  const req = useApp((s) => s.povRequest);
  const focus = useApp((s) => s.focusRequest);
  const viewpointId = useApp((s) => s.viewpoint);
  const camParam = useApp((s) => s.cam);
  const state = useRef({ x: 0, y: 0, yaw: 0, pitch: -0.05, fov: POV_FOV, keys: new Set<string>(), drag: false, lx: 0, ly: 0, walkTo: null as Vec2 | null, restored: false, lastSave: 0 });

  useEffect(() => registerCameraProbe(() => {
    const s = state.current;
    return { view: "pov", x: s.x, y: s.y, look: yaw2deg(s.yaw), pitch: (s.pitch * 180) / Math.PI, fov: s.fov };
  }), []);
  const segs = useMemo(() => collisionSegments(home, level), [home, level]);
  const segRef = useRef(segs);
  segRef.current = segs;
  const gen = useData((d) => d.propGeneration);
  const stairs = useMemo(() => collectStairs(home, props, gen), [home, props, gen]);
  const skipPlace = useRef(false);
  const eyeY = useRef<number | null>(null);

  /** Høyde på trapp under (x, y), relativt til trappens nivå. */
  const stairAt = (x: number, y: number) => {
    for (const st of stairs) {
      const p = new THREE.Vector3(x, st.elevation, -y).applyMatrix4(st.inv);
      const b = st.box;
      if (p.x < b.min.x - 0.05 || p.x > b.max.x + 0.05 || p.z < b.min.z - 0.05 || p.z > b.max.z + 0.05) continue;
      const t = THREE.MathUtils.clamp((b.max.z - p.z) / (b.max.z - b.min.z || 1), 0, 1);
      return { st, t };
    }
    return null;
  };

  const place = (p: Vec2, yaw?: number) => {
    state.current.x = p[0];
    state.current.y = p[1];
    if (yaw !== undefined) state.current.yaw = yaw;
    state.current.walkTo = null;
  };

  const walk = (forward: number, side: number) => {
    const s = state.current;
    s.walkTo = null;
    const steps = Math.max(1, Math.ceil(Math.hypot(forward, side) / (RADIUS * 0.75)));
    const dx = (Math.sin(s.yaw) * forward + Math.cos(s.yaw) * side) / steps;
    const dy = (Math.cos(s.yaw) * forward - Math.sin(s.yaw) * side) / steps;
    for (let i = 0; i < steps; i++) {
      [s.x, s.y] = collide([s.x + dx, s.y + dy], segRef.current);
    }
  };

  // Startposisjon: viewpoint, valgt rom eller største rom
  useEffect(() => {
    if (skipPlace.current) {
      skipPlace.current = false;
      return;
    }
    eyeY.current = null;
    // Eksakt cam= eller valgt kameravinkel i lenken har forrang over forrige økt.
    const explicit = !state.current.restored ? parsePovCam(camParam) : null;
    if (explicit) {
      state.current.restored = true;
      place([explicit.x, explicit.y], deg2yaw(explicit.look));
      state.current.pitch = THREE.MathUtils.clamp((explicit.pitch * Math.PI) / 180, -1.45, 1.45);
      state.current.fov = THREE.MathUtils.clamp(explicit.fov, 30, 110);
      return;
    }
    const requested = home.viewpoints?.find((v) => v.id === viewpointId && v.level === level.id);
    const m = requested ? undefined : recall("pov");
    if (m && m.homeKey === homeKey && m.levelId === level.id && !state.current.restored) {
      state.current.restored = true;
      const inside = level.rooms.some((r) => pointInPolygon([m.x, m.y], r.polygon));
      if (inside) {
        place([m.x, m.y], m.yaw);
        state.current.pitch = m.pitch;
        // Bruk ny vidvinkel også i økter lagret med den gamle standarden.
        state.current.fov = m.fov === 72 ? POV_FOV : m.fov;
        return;
      }
    }
    state.current.restored = true;
    const vp = requested ?? home.viewpoints?.find((v) => v.level === level.id);
    if (vp) {
      place(vp.at, deg2yaw(facingToDeg(vp.look ?? 0)));
      if (vp.pitch !== undefined) state.current.pitch = (vp.pitch * Math.PI) / 180;
      return;
    }
    const rooms = [...level.rooms].filter((r) => !r.outdoor).sort((a, b) => polyArea(b.polygon) - polyArea(a.polygon));
    const r = rooms[0] ?? level.rooms[0];
    if (r) place(interiorPoint(r.polygon));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeKey, level.id]);

  useEffect(() => {
    if (!focus) return;
    if (!focus.room) {
      const vp = home.viewpoints?.find((v) => v.level === level.id);
      if (!vp && !level.rooms.length) return;
      const start = vp?.at ?? interiorPoint(level.rooms[0].polygon);
      place(start, deg2yaw(facingToDeg(vp?.look ?? 0)));
      state.current.fov = POV_FOV;
      state.current.pitch = vp?.pitch === undefined ? -0.05 : (vp.pitch * Math.PI) / 180;
      return;
    }
    const r = level.rooms.find((x) => x.id === focus.room);
    if (r) place(interiorPoint(r.polygon));
  }, [focus?.nonce]);

  useEffect(() => {
    if (req) {
      place([req.pos[0], -req.pos[2]], req.yaw);
      if (req.pitch !== undefined) state.current.pitch = req.pitch;
    }
  }, [req?.nonce]);

  const lookAround = (dx: number, dy: number) => {
    const s = state.current;
    const k = 0.0032 * (s.fov / POV_FOV);
    s.yaw -= dx * k;
    s.pitch = THREE.MathUtils.clamp(s.pitch - dy * k, -1.45, 1.45);
  };

  useEffect(() => {
    const el = surface;
    const s = state.current;
    let lookDrag = false;
    let capturedId: number | null = null;
    const down = (e: PointerEvent) => {
      s.drag = true;
      capturedId = null;
      const move = useApp.getState().moveView === "pov";
      lookDrag = e.button === 0 && move === e.shiftKey;
      s.walkTo = null;
      s.lx = e.clientX;
      s.ly = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!s.drag) return;
      const dx = e.clientX - s.lx;
      const dy = e.clientY - s.ly;
      if (capturedId === null && Math.hypot(dx, dy) < 4) return;
      if (capturedId === null) {
        capturedId = e.pointerId;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      s.lx = e.clientX;
      s.ly = e.clientY;
      if (lookDrag) {
        lookAround(dx, dy);
        return;
      }
      walk(-dy * 0.01, dx * 0.01);
    };
    const up = () => {
      s.drag = false;
      capturedId = null;
    };
    const kd = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || (e.target as HTMLElement)?.closest?.("input, textarea, select, dialog")) return;
      s.keys.add(e.key.toLowerCase());
    };
    const ku = (e: KeyboardEvent) => s.keys.delete(e.key.toLowerCase());
    const ctx = (e: Event) => e.preventDefault();
    el.addEventListener("contextmenu", ctx);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("lostpointercapture", up);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      el.removeEventListener("contextmenu", ctx);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("lostpointercapture", up);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, [surface]);

  useGestures(surface, {
    onMove: (dx, dy) => walk(-dy * 0.01, dx * 0.01),
    onLook: lookAround,
    onTrackpad: (dx, dy, shift) => {
      if (shift) walk(dy * 0.012, -dx * 0.012);
      else lookAround(-dx, -dy);
    },
    onZoom: (f) => {
      const s = state.current;
      s.fov = THREE.MathUtils.clamp(s.fov / f, 30, 110);
    },
    onMouseWheel: (delta) => {
      const s = state.current;
      walk(-delta * 0.0035, 0);
    },
    onRotate: (deg) => {
      state.current.yaw -= (deg * Math.PI) / 180;
    },
  });

  useFrame((st, dt) => {
    const c = cam.current;
    if (!c) return;
    const s = state.current;
    const k = s.keys;
    const speed = (k.has("shift") ? 3.2 : 1.6) * Math.min(dt, 0.05);
    let fwd = 0;
    let side = 0;
    if (k.has("w")) fwd += 1;
    if (k.has("s")) fwd -= 1;
    if (k.has("arrowup")) s.pitch = Math.max(-1.45, s.pitch - 1.2 * Math.min(dt, 0.05));
    if (k.has("arrowdown")) s.pitch = Math.min(1.45, s.pitch + 1.2 * Math.min(dt, 0.05));
    if (k.has("a")) side -= 1;
    if (k.has("d")) side += 1;
    if (k.has("arrowleft") || k.has("q")) s.yaw -= 1.8 * Math.min(dt, 0.05);
    if (k.has("arrowright") || k.has("e")) s.yaw += 1.8 * Math.min(dt, 0.05);
    // Retning: yaw=0 ser mot plan +y
    const fx = Math.sin(s.yaw);
    const fy = Math.cos(s.yaw);
    let nx = s.x + (fx * fwd + fy * side) * speed;
    let ny = s.y + (fy * fwd - fx * side) * speed;
    if (fwd || side) s.walkTo = null;
    if (s.walkTo) {
      const dx = s.walkTo[0] - s.x;
      const dy = s.walkTo[1] - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.05) s.walkTo = null;
      else {
        const step = Math.min(d, 2.4 * Math.min(dt, 0.05));
        nx = s.x + (dx / d) * step;
        ny = s.y + (dy / d) * step;
      }
    }
    if (nx !== s.x || ny !== s.y) {
      const q = collide([nx, ny], segs);
      s.x = q[0];
      s.y = q[1];
    }
    // Trapper: følg trinnene og bytt etasje på toppen/bunnen
    let floorY = level.elevation;
    const hit = stairAt(s.x, s.y);
    if (hit) {
      const fromBelow = hit.st.levelId === level.id;
      const fromAbove = Math.abs(hit.st.elevation + hit.st.rise - level.elevation) < 0.1;
      if (fromBelow || fromAbove) floorY = hit.st.elevation + hit.t * hit.st.rise;
      const target = home.levels.find((l) => Math.abs(l.elevation - (hit.st.elevation + hit.st.rise)) < 0.1);
      if (fromBelow && hit.t > 0.92 && target) {
        skipPlace.current = true;
        useApp.getState().set({ levelId: target.id });
      } else if (fromAbove && hit.t < 0.5) {
        skipPlace.current = true;
        useApp.getState().set({ levelId: hit.st.levelId });
      }
    }
    const wantY = floorY + EYE;
    eyeY.current = eyeY.current === null ? wantY : THREE.MathUtils.lerp(eyeY.current, wantY, Math.min(1, dt * 12));
    c.position.set(s.x, eyeY.current, -s.y);
    const now = performance.now();
    if (now - s.lastSave > 500) {
      s.lastSave = now;
      remember("pov", { homeKey, levelId: useApp.getState().levelId || level.id, x: s.x, y: s.y, yaw: s.yaw, pitch: s.pitch, fov: s.fov });
    }
    const look = new THREE.Vector3(Math.sin(s.yaw) * Math.cos(s.pitch), -Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch));
    c.lookAt(c.position.clone().add(look));
    const targetFov = effectivePovFov(s.fov, sizeRef.current.width, sizeRef.current.height);
    if (Math.abs(c.fov - targetFov) > 0.01) {
      c.fov = targetFov;
      c.updateProjectionMatrix();
    }
    if (k.size > 0 || s.walkTo !== null || Math.abs(eyeY.current - wantY) > 0.002) {
      st.invalidate();
    }
  });

  // Dobbeltklikk på gulvet: gå dit
  useEffect(() => {
    const el = surface;
    const ray = new THREE.Raycaster();
    const dbl = (e: MouseEvent) => {
      if (wasDrag()) return;
      const c = cam.current;
      if (!c) return;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), c);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level.elevation);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, hit)) state.current.walkTo = [hit.x, -hit.z];
    };
    el.addEventListener("dblclick", dbl);
    return () => el.removeEventListener("dblclick", dbl);
  }, [surface, level.elevation]);

  return <PerspectiveCamera ref={cam} makeDefault fov={POV_FOV} near={0.05} far={6000} />;
}

/** facing-grader (mot klokka fra "ned") → yaw (0 = mot plan +y, med klokka). */
export const deg2yaw = (d: number) => Math.PI - (d * Math.PI) / 180;
export const yaw2deg = (y: number) => (((180 - (y * 180) / Math.PI) % 360) + 360) % 360;

const polyArea = (p: Vec2[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
  return Math.abs(a / 2);
};
