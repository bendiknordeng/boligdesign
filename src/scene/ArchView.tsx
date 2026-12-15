import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { Home, Level, TargetRef } from "../model/types";
import { getMaterial } from "../materials/resolve";
import { useApp } from "../state/store";
import { wasDrag } from "./dragGuard";
import { buildLevel, type ArchPiece, type BuildOpts } from "./architecture";
import { sortedLevels } from "./useHome";

export const targetKey = (t: TargetRef) => `${t.kind}:${t.level ?? ""}:${t.id}`;

const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export function select(e: ThreeEvent<MouseEvent>, target: TargetRef) {
  e.stopPropagation();
  if (wasDrag()) return;
  const p = e.point;
  useApp.getState().set({ selection: { ...target, point: [p.x, p.y, p.z] } });
}

function Pieces({ pieces, shadowOnly = false }: { pieces: ArchPiece[]; shadowOnly?: boolean }) {
  useEffect(() => () => pieces.forEach((p) => p.geometry.dispose()), [pieces]);
  const view = useApp((s) => s.view);
  return (
    <>
      {pieces.map((p) => {
        if (shadowOnly) {
          return <mesh key={p.key} geometry={p.geometry} material={SHADOW_ONLY} castShadow={p.castShadow} receiveShadow={false} />;
        }
        const mat = Array.isArray(p.material) ? p.material.map((m) => getMaterial(m)) : getMaterial(p.material);
        return (
          <mesh
            key={p.key}
            name={targetKey(p.target)}
            geometry={p.geometry}
            material={mat}
            castShadow={false}
            receiveShadow={p.role !== "glass"}
            userData={{ target: p.target, role: p.role }}
            onClick={view === "pov" ? undefined : (e) => select(e, p.target)}
            renderOrder={p.role === "glass" ? 2 : 0}
          />
        );
      })}
    </>
  );
}

/** Usynlig, men skyggekastende fullt bygg – slik at sollyset alltid stemmer, uansett visning. */
export function ShadowShell({ home }: { home: Home }) {
  const levels = sortedLevels(home);
  const hideInteriorDoors = useApp((s) => s.view === "pov");
  const pieces = useMemo(
    () =>
      levels.flatMap((l, i) =>
        buildLevel(home, l, levels.slice(i + 1), { includeCeilings: false, includeRoof: true, includeWalls: true, includeOpenings: true, hideInteriorDoors }).filter(
          (p) => p.castShadow && p.role !== "sill",
        ),
      ),
    [home, hideInteriorDoors],
  );
  return <Pieces pieces={pieces} shadowOnly />;
}

export function LevelArchitecture({ home, level, levelsAbove, opts }: { home: Home; level: Level; levelsAbove: Level[]; opts: BuildOpts }) {
  const key = JSON.stringify(opts);
  const pieces = useMemo(() => buildLevel(home, level, levelsAbove, opts), [home, level, levelsAbove, key]);
  return <Pieces pieces={pieces} />;
}
