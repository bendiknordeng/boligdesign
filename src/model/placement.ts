import type { Home, Item, Level, Vec2 } from "./types";
import { facingToDeg } from "./geometry";
import { resolveDefaults, roomAt, wallFrame, wallThickness } from "../scene/architecture";

export interface Placement {
  at: Vec2;
  /** Grader mot klokka fra "ned". */
  facing: number;
  /** Høyde over etasjens gulv for propens origo. Null = beregnes fra `center` og propens høyde. */
  elevation: number;
  /** Ønsket senterhøyde (veggmontering med `center`). */
  center?: number;
  error?: string;
}

/** Plassering av et item i plan – håndterer `mount` (veggmontering). */
export function placeItem(home: Home, level: Level, item: Item): Placement {
  if (!item.mount) {
    return { at: item.at ?? [0, 0], facing: facingToDeg(item.facing), elevation: item.elevation ?? 0 };
  }
  const m = item.mount;
  const wall = (level.walls ?? []).find((w) => w.id === m.wall);
  if (!wall) return { at: item.at ?? [0, 0], facing: 0, elevation: item.elevation ?? 0, error: `Fant ikke vegg "${m.wall}"` };
  const D = resolveDefaults(home);
  const t = wallThickness(wall, home, level, D);
  const f = wallFrame(wall, 0);
  const base: Vec2 = [wall.from[0] + f.dir[0] * m.at, wall.from[1] + f.dir[1] * m.at];
  let sign = 1; // +1 = venstre side
  if (m.side) sign = m.side === "left" ? 1 : -1;
  else {
    const probe = (s: number): Vec2 => [base[0] + f.left[0] * (t / 2 + 0.1) * s, base[1] + f.left[1] * (t / 2 + 0.1) * s];
    const lr = roomAt(level, probe(1), true);
    const rr = roomAt(level, probe(-1), true);
    sign = lr ? 1 : -1;
    if (m.room && lr?.id === m.room) sign = 1;
    else if (m.room && rr?.id === m.room) sign = -1;
  }
  const n: Vec2 = [f.left[0] * sign, f.left[1] * sign];
  const off = t / 2 + (m.offset ?? 0.002);
  const at: Vec2 = [base[0] + n[0] * off, base[1] + n[1] * off];
  const facing = (Math.atan2(n[1], n[0]) * 180) / Math.PI + 90;
  return { at, facing, elevation: m.height ?? item.elevation ?? 0, center: m.center };
}
