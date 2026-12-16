import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/** Bruk stillbildet inntil første videobilde er klart, også ved manglende kodekstøtte. */
export function VideoSurface({ geometry, src, poster }: {
  geometry: THREE.BufferGeometry;
  src: string;
  poster: THREE.Material;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const invalidate = useThree(s => s.invalidate);
  const [material, setMaterial] = useState<THREE.MeshBasicMaterial>();
  const video = useMemo(() => document.createElement("video"), []);
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const inView = useRef(false);

  useEffect(() => {
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = "none";
    video.src = src;
    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    video.onplaying = () => {
      texture.needsUpdate = true;
      setMaterial(screen);
    };

    // Scenen hviler når kameraet står stille. Tegn bare når filmen får en ny ramme.
    let callback = 0;
    const next = () => {
      invalidate();
      callback = video.requestVideoFrameCallback(next);
    };
    if (video.requestVideoFrameCallback) callback = video.requestVideoFrameCallback(next);
    else video.ontimeupdate = () => invalidate();
    return () => {
      inView.current = false;
      if (callback) video.cancelVideoFrameCallback(callback);
      video.onplaying = video.ontimeupdate = null;
      screen.dispose();
      texture.dispose();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [video, src, invalidate]);

  useFrame(({ camera }) => {
    if (!mesh.current) return;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const visible = frustum.intersectsObject(mesh.current) && mesh.current.worldToLocal(eye.copy(camera.position)).z > 0;
    if (visible === inView.current) return;
    inView.current = visible;
    if (visible) void video.play().catch(() => {});
    else video.pause();
  });

  return <mesh ref={mesh} geometry={geometry} material={material ?? poster} />;
}
