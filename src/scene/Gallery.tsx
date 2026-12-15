import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Html, OrbitControls, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { useApp } from "../state/store";
import { useData } from "../state/data";
import { buildProp, type PropDef } from "../props/engine";
import { getMaterial } from "../materials/resolve";

/** Prop-katalog: alle props i et rutenett. `?view=gallery&cat=plants&prop=plant` */
export function Gallery() {
  const globalProps = useData((s) => s.globalProps);
  const gen = useData((s) => s.propGeneration);
  const cat = useApp((s) => s.galleryCategory);
  const params = new URLSearchParams(location.search);
  const only = params.get("prop");
  const variants = params.get("variants"); // f.eks. variants=species  → én instans per verdi i docs

  const layout = useMemo(() => {
    let list: { def: PropDef; params?: Record<string, unknown>; label: string }[] = globalProps
      .filter((p) => cat === "all" || p.category === cat)
      .filter((p) => !only || p.id === only)
      .map((def) => ({ def, label: def.name }));
    if (only && variants && list[0]) {
      const def = list[0].def;
      const values = String(params.get("values") ?? "").split(",").filter(Boolean);
      list = values.map((v) => ({ def, params: { [variants]: v }, label: v }));
    }
    const built = list.map((x) => ({ ...x, built: buildProp(x.def, x.params, gen) }));
    const cols = Math.max(1, Math.ceil(Math.sqrt(built.length * 1.6)));
    let x = 0;
    let z = 0;
    let rowDepth = 0;
    let col = 0;
    let maxX = 0;
    const placed = built.map((b) => {
      const size = b.built.box.getSize(new THREE.Vector3());
      const w = Math.max(size.x, 0.4) + 0.8;
      const d = Math.max(size.z, 0.4) + 1.0;
      if (col >= cols) {
        col = 0;
        x = 0;
        z += rowDepth;
        rowDepth = 0;
      }
      const pos = new THREE.Vector3(x + w / 2, 0, z + d / 2);
      x += w;
      maxX = Math.max(maxX, x);
      rowDepth = Math.max(rowDepth, d);
      col++;
      return { ...b, pos, size };
    });
    return { placed, w: maxX, d: z + rowDepth };
  }, [globalProps, gen, cat, only, variants]);

  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.5;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  const cx = layout.w / 2;
  const cz = layout.d / 2;
  const dist = Math.max(layout.w, layout.d) * 0.9 + 3;

  return (
    <>
      <color attach="background" args={["#e9e6e0"]} />
      <hemisphereLight args={["#ffffff", "#b8ab98", 1.2]} />
      <directionalLight
        position={[cx + 8, 14, cz + 10]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-dist}
        shadow-camera-right={dist}
        shadow-camera-top={dist}
        shadow-camera-bottom={-dist}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      >
        <object3D attach="target" position={[cx, 0, cz]} />
      </directionalLight>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} receiveShadow>
        <planeGeometry args={[layout.w + 20, layout.d + 20]} />
        <meshStandardMaterial color="#e4e0d8" roughness={1} />
      </mesh>
      {layout.placed.map((p, i) => (
        <group key={i} position={p.pos}>
          {p.built.meshes.map((m, j) => (
            <mesh key={j} geometry={m.geometry} material={getMaterial(m.material)} castShadow={m.castShadow} receiveShadow />
          ))}
          <Html position={[0, 0, p.size.z / 2 + 0.25]} center zIndexRange={[5, 0]}>
            <div className="gallery-label">
              <b>{p.label}</b>
              <span>{p.def.id}</span>
            </div>
          </Html>
        </group>
      ))}
      <PerspectiveCamera makeDefault fov={35} position={[cx, dist * 0.75, cz + dist]} near={0.05} far={1000} />
      <OrbitControls target={[cx, 0.4, cz]} enableDamping maxPolarAngle={Math.PI * 0.49} />
    </>
  );
}
