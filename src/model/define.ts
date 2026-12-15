import type { HomeMeta, HomeVersion, MaterialSpec, Opening, PatternSpec, Vec2, Wall } from "./types";
import { polygonArea } from "./geometry";

/** Typesjekket hjelper for versjonsfiler: `export default defineVersion({...})`. */
export const defineVersion = (v: HomeVersion): HomeVersion => v;

/** Typesjekket hjelper for homes/<id>/home.ts. */
export const defineHomeMeta = (m: HomeMeta): HomeMeta => m;

/** Rektangel som polygon. `rect(x, y, w, h)` – (x, y) er nedre venstre hjørne i plan. */
export const rect = (x: number, y: number, w: number, h: number): Vec2[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

type ChainOpts = Omit<Wall, "id" | "from" | "to" | "openings"> & {
  /** Åpninger per segment-indeks (målt fra innside-hjørnet også når `align: "outer"`). */
  openings?: Record<number, Opening[]>;
  closed?: boolean;
  /**
   * "center" (default): veggsenteret følger punktene.
   * "outer" (krever `closed: true`): skyver veggen `thickness / 2` utover slik at innsiden
   * ligger nøyaktig på rompolygonet og fullt BRA-i / gulvareal beholdes.
   */
  align?: "center" | "outer";
};

function offsetClosedOuter(pts: Vec2[], d: number): Vec2[] {
  const n = pts.length;
  const ccw = polygonArea(pts) >= 0;
  const dirs: Vec2[] = [];
  const norms: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    dirs.push([ux, uy]);
    norms.push(ccw ? [uy, -ux] : [-uy, ux]);
  }
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = (i + n - 1) % n;
    const u0 = dirs[prev];
    const n0 = norms[prev];
    const u1 = dirs[i];
    const n1 = norms[i];
    const denom = u0[0] * u1[1] - u0[1] * u1[0];
    if (Math.abs(denom) < 1e-6) {
      out.push([pts[i][0] + d * n1[0], pts[i][1] + d * n1[1]]);
    } else {
      const raw = (d * ((n1[0] - n0[0]) * u1[1] - (n1[1] - n0[1]) * u1[0])) / denom;
      const t = Math.max(-4 * d, Math.min(4 * d, raw));
      out.push([pts[i][0] + d * n0[0] + t * u0[0], pts[i][1] + d * n0[1] + t * u0[1]]);
    }
  }
  return out;
}

/**
 * Lag sammenhengende vegger langs en polylinje. Id-er blir `${prefix}-0`, `${prefix}-1`, ...
 * Eks: chain("yv", [[0,0],[10,0],[10,8],[0,8]], { closed: true, align: "outer", thickness: 0.3, openings: { 0: [...] } })
 */
export function chain(prefix: string, points: Vec2[], opts: ChainOpts = {}): Wall[] {
  const { openings, closed, align = "center", ...rest } = opts;
  const outer = align === "outer" && closed && points.length >= 3;
  const halfT = (rest.thickness ?? 0.3) / 2;
  const pts = outer ? offsetClosedOuter(points, halfT) : points;
  const walls: Wall[] = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const rawFrom = points[i];
    const rawTo = points[(i + 1) % points.length];
    const from = pts[i];
    const to = pts[(i + 1) % pts.length];
    let ops = openings?.[i] ?? [];
    if (outer && ops.length) {
      const dx = rawTo[0] - rawFrom[0];
      const dy = rawTo[1] - rawFrom[1];
      const len = Math.hypot(dx, dy) || 1;
      const shift = ((rawFrom[0] - from[0]) * dx + (rawFrom[1] - from[1]) * dy) / len;
      ops = ops.map((o) => ({ ...o, at: Number((o.at + shift).toFixed(4)) }));
    }
    walls.push({
      id: `${prefix}-${i}`,
      from,
      to,
      ...rest,
      openings: ops,
    });
  }
  return walls;
}

// ─── Gulv og fliser ───────────────────────────────────────────────────────────

type TileOpts = Omit<PatternSpec, "size" | "look"> & {
  /** [lengde, bredde] i meter, eller ett tall for kvadrat. Eks: [0.6, 0.3]. */
  size: PatternSpec["size"];
  color?: string;
  look?: PatternSpec["look"];
  roughness?: number;
  /** Rotasjon av hele mønsteret (grader). */
  rotation?: number;
};

/**
 * Fliser: `tiles({ size: [0.6, 0.3], layout: "running", color: "#e9e5de", grout: 0.003, groutColor: "#bdb6ab" })`
 * Sekskant: `tiles({ size: 0.2, shape: "hex", color: "#2f4a3c" })` · Zellige: `look: "zellige"`.
 */
export function tiles(o: TileOpts): MaterialSpec {
  const { color, roughness, rotation, look, ...pattern } = o;
  const glossy = look === "zellige" || look === "ceramic" || look === undefined;
  return {
    color: color ?? "#ece9e3",
    roughness: roughness ?? (glossy ? 0.25 : 0.6),
    clearcoat: look === "zellige" ? 0.4 : undefined,
    textureRotation: rotation,
    pattern: { look: look ?? "ceramic", ...pattern },
  };
}

/** Mosaikk (små fliser, gjerne flere farger): `mosaic({ size: 0.025, colors: ["#fff", "#ddd"] })`. */
export const mosaic = (o: TileOpts): MaterialSpec => tiles({ grout: 0.0015, variation: 0.08, ...o });

const WOODS: Record<string, [string, string]> = {
  oak: ["#c9a070", "#8f6a45"],
  "oak-light": ["#dcc29a", "#a88a64"],
  "oak-white": ["#e4d6bf", "#b5a283"],
  "oak-smoked": ["#7a5a3c", "#4a3523"],
  walnut: ["#6b4a33", "#3d281a"],
  ash: ["#e0cdab", "#b09a78"],
  pine: ["#ddb985", "#a37c4f"],
  teak: ["#9a6a3f", "#5f3f22"],
  "black-oak": ["#2e2925", "#151210"],
};

/**
 * Tregulv: `parquet({ wood: "oak", size: [0.6, 0.1], layout: "herringbone" })`
 * Planker: `parquet({ wood: "oak-white", size: [2.2, 0.22], layout: "third" })`.
 */
export function parquet(o: Partial<TileOpts> & { wood?: keyof typeof WOODS | string } = {}): MaterialSpec {
  const [c1, c2] = WOODS[o.wood ?? "oak"] ?? [o.color ?? "#c9a070", "#8f6a45"];
  const { wood: _w, color, roughness, rotation, ...rest } = o;
  return {
    color: color ?? c1,
    color2: c2,
    roughness: roughness ?? 0.5,
    textureRotation: rotation,
    pattern: { size: [1.8, 0.18], layout: "third", look: "wood", ...rest },
  };
}
