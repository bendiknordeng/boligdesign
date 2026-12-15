import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { create } from "zustand";
import { useActiveHome } from "../scene/useHome";

/** Kompassretning (grader) for «opp» på skjermen. */
const useScreenBearing = create<{ bearing: number }>(() => ({ bearing: 0 }));

/** Inne i Canvas: måler hvilken kompassretning skjermens «opp» peker mot. */
export function CompassProbe({ northAngle }: { northAngle: number }) {
  const { camera } = useThree();
  const v = useRef(new THREE.Vector3());
  useFrame(() => {
    camera.getWorldDirection(v.current);
    if (camera instanceof THREE.OrthographicCamera) v.current.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const px = v.current.x;
    const py = -v.current.z;
    const rel = (Math.atan2(px, py) * 180) / Math.PI;
    const bearing = (((northAngle + rel) % 360) + 360) % 360;
    if (Math.abs(bearing - useScreenBearing.getState().bearing) > 0.3) useScreenBearing.setState({ bearing });
  });
  return null;
}

export function Compass() {
  const { home } = useActiveHome();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    () => {
      const rotate = ({ bearing }: { bearing: number }) => {
        if (ref.current) ref.current.style.transform = `rotate(${-bearing}deg)`;
      };
      rotate(useScreenBearing.getState());
      return useScreenBearing.subscribe(rotate);
    },
    [],
  );
  return (
    <div className="compass">
      {home?.northAngleEstimated && <span className="compass-estimate">Anslått nord</span>}
      <div ref={ref} className="needle">
        <span className="n">N</span>
        <svg viewBox="0 0 20 40" width="14" height="34">
          <path d="M10 0 L16 20 L10 17 L4 20 Z" fill="#e8641c" />
          <path d="M10 40 L16 20 L10 23 L4 20 Z" fill="#9a948a" />
        </svg>
      </div>
    </div>
  );
}
