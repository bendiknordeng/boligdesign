/**
 * Arkitekt-lasteskjerm ved bytte av bolig: tegner innkommende boligs faktiske
 * plantegning som levende blåkopi på varmt tegnepapir mens 3D-scenen lastes.
 */
import { useEffect, useMemo, useState } from "react";
import { useSceneLoad, type SceneLoadInfo } from "../state/sceneLoad";
import { useActiveHome } from "../scene/useHome";
import { deriveCriteria } from "../search/criteria";
import type { Home } from "../model/types";

interface BlueprintData {
  viewBox: string;
  wMeters: number;
  hMeters: number;
  rooms: { d: string; outdoor: boolean }[];
  walls: { x1: number; y1: number; x2: number; y2: number; thick: boolean; delay: number }[];
  openings: { x1: number; y1: number; x2: number; y2: number }[];
  northAngle: number;
}

function buildBlueprint(home: Home): BlueprintData | null {
  const level = home.levels[0];
  if (!level) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  const rawWalls = level.walls ?? [];
  for (const r of level.rooms) {
    for (const [x, y] of r.polygon) grow(x, -y);
  }
  for (const w of rawWalls) {
    grow(w.from[0], -w.from[1]);
    grow(w.to[0], -w.to[1]);
  }
  if (!Number.isFinite(minX)) return null;

  const wMeters = Math.max(0.5, maxX - minX);
  const hMeters = Math.max(0.5, maxY - minY);
  const pad = Math.max(wMeters, hMeters) * 0.14;
  const viewBox = `${(minX - pad).toFixed(3)} ${(minY - pad).toFixed(3)} ${(wMeters + pad * 2).toFixed(3)} ${(hMeters + pad * 2).toFixed(3)}`;

  const rooms = level.rooms
    .filter((r) => r.polygon.length >= 3)
    .map((r) => ({
      d: r.polygon.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(3)} ${(-y).toFixed(3)}`).join(" ") + " Z",
      outdoor: !!r.outdoor,
    }));

  const walls = rawWalls.map((w, idx) => ({
    x1: w.from[0],
    y1: -w.from[1],
    x2: w.to[0],
    y2: -w.to[1],
    thick: (w.thickness ?? 0.12) >= 0.22,
    delay: Math.min(260, idx * 14),
  }));

  const openings: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (const w of rawWalls) {
    if (!w.openings?.length) continue;
    const dx = w.to[0] - w.from[0];
    const dy = w.to[1] - w.from[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    const ux = dx / len;
    const uy = dy / len;
    for (const op of w.openings) {
      const half = op.width / 2;
      const s0 = Math.max(0, op.at - half);
      const s1 = Math.min(len, op.at + half);
      openings.push({
        x1: w.from[0] + ux * s0,
        y1: -(w.from[1] + uy * s0),
        x2: w.from[0] + ux * s1,
        y2: -(w.from[1] + uy * s1),
      });
    }
  }

  return {
    viewBox,
    wMeters,
    hMeters,
    rooms,
    walls,
    openings,
    northAngle: home.northAngle ?? 0,
  };
}

export function HomeLoader() {
  const loading = useSceneLoad((s) => s.loading);
  const { entry, version, home } = useActiveHome();
  const [snapshot, setSnapshot] = useState<SceneLoadInfo | null>(null);
  const [fading, setFading] = useState(false);

  const activeSwitch = loading?.isSwitch ? loading : null;

  useEffect(() => {
    if (activeSwitch) {
      setSnapshot(activeSwitch);
      setFading(false);
      return;
    }
    if (!snapshot) return;
    // Myk uttoning som å løfte kalkerpapir av modellen
    setFading(true);
    const t = setTimeout(() => {
      setSnapshot(null);
      setFading(false);
    }, 240);
    return () => clearTimeout(t);
  }, [activeSwitch, snapshot]);

  const blueprint = useMemo(() => (home ? buildBlueprint(home) : null), [home]);
  const metaLine = useMemo(() => {
    if (!home) return "";
    const facts = deriveCriteria(home);
    const parts: string[] = [];
    if (version?.id) parts.push(version.id);
    parts.push(`${facts.area} m² ${home.braI ? "BRA-i" : "inne"}`);
    if (home.levels.length > 1) parts.push(`${home.levels.length} etasjer`);
    else if (home.levels[0]?.name) parts.push(home.levels[0].name);
    return parts.join(" · ");
  }, [home, version?.id]);

  if (!snapshot) return null;
  const pct = fading ? 100 : Math.max(8, Math.min(100, Math.round(snapshot.progress * 100)));
  const title = snapshot.name || entry?.meta.name || snapshot.homeId;
  const strokeUnit = blueprint ? Math.max(blueprint.wMeters, blueprint.hMeters) * 0.011 : 0.1;

  return (
    <div className={`home-loader ${fading ? "out" : ""}`} role="status" aria-live="polite">
      <div className="home-loader-inner">
        {blueprint && (
          <div className="home-loader-plan" key={snapshot.homeId}>
            <svg viewBox={blueprint.viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              {blueprint.rooms.map((r, i) => (
                <path
                  key={i}
                  d={r.d}
                  className={r.outdoor ? "bp-room outdoor" : "bp-room"}
                  style={{ animationDelay: `${60 + i * 25}ms` }}
                />
              ))}
              {blueprint.walls.map((w, i) => (
                <line
                  key={i}
                  x1={w.x1}
                  y1={w.y1}
                  x2={w.x2}
                  y2={w.y2}
                  pathLength={1}
                  className="bp-wall"
                  strokeWidth={w.thick ? strokeUnit * 1.45 : strokeUnit * 0.85}
                  style={{ animationDelay: `${w.delay}ms` }}
                />
              ))}
              {blueprint.openings.map((o, i) => (
                <line
                  key={i}
                  x1={o.x1}
                  y1={o.y1}
                  x2={o.x2}
                  y2={o.y2}
                  className="bp-opening"
                  strokeWidth={strokeUnit * 1.6}
                />
              ))}
            </svg>
            <div className="mono home-loader-dims">
              {blueprint.wMeters.toFixed(1)} × {blueprint.hMeters.toFixed(1)} m
            </div>
          </div>
        )}

        <div className="home-loader-copy">
          {metaLine && <div className="eyebrow home-loader-meta">{metaLine}</div>}
          <h2 className="home-loader-title">{title}</h2>
          <div className="home-loader-progress">
            <div className="home-loader-track">
              <div className="home-loader-bar" style={{ width: `${pct}%` }} />
            </div>
            <span className="mono home-loader-stage">{fading ? "Klar" : snapshot.stage}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
