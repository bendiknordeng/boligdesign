import * as THREE from "three";
import type { MaterialRef, MaterialSpec } from "../model/types";
import { DEFAULT_TEXTURE_SCALE, MATERIALS } from "./library";
import { PAINTS } from "./paints";
import { patternGeometry } from "./pattern";
import { DEFAULT_ROTATION, RUG_TEXTURES, TEXTURE_ASPECT, clearAllTextures, makeTexture } from "./textures";

/** Alle navngitte materialer (bibliotek + malingspalett). */
export const allMaterials = (): Record<string, MaterialSpec> => ({ ...MATERIALS, ...PAINTS });

const FALLBACK: MaterialSpec = { color: "#ff00ff", roughness: 0.8 };

/** Slå opp et materiale til full spesifikasjon (med arv via `base`). */
export function resolveSpec(ref: MaterialRef | undefined, fallback: MaterialRef = "white-paint"): MaterialSpec {
  const r = ref ?? fallback;
  if (typeof r === "string") {
    if (r.startsWith("#") || r.startsWith("rgb")) return { color: r, roughness: 0.7 };
    const lib = MATERIALS[r] ?? PAINTS[r];
    if (!lib) {
      console.warn(`[boligdesign] Ukjent materiale "${r}"`);
      return FALLBACK;
    }
    return lib.base ? { ...resolveSpec(lib.base), ...lib, base: undefined } : lib;
  }
  if (r.base) return { ...resolveSpec(r.base), ...r, base: undefined };
  return r;
}

export const materialKey = (ref: MaterialRef | undefined): string => (typeof ref === "string" ? ref : JSON.stringify(ref ?? null));

export interface UVParams {
  /** Meter per tekstur-flis. 0 = ingen tekstur. */
  scale: number;
  rotation: number;
  aspect: number;
  /** Tekstur skal strekkes over hele flaten (tepper). */
  fit: boolean;
}

export function uvParams(ref: MaterialRef | undefined): UVParams {
  const s = resolveSpec(ref);
  if (s.pattern) {
    const g = patternGeometry(s.pattern);
    return { scale: g.px, rotation: s.textureRotation ?? g.rotation, aspect: g.px / g.py, fit: false };
  }
  if (s.image && !s.texture) {
    return { scale: s.textureScale ?? 1, rotation: s.textureRotation ?? 0, aspect: 1, fit: s.textureScale === undefined };
  }
  if (!s.texture) return { scale: 0, rotation: 0, aspect: 1, fit: false };
  return {
    scale: s.textureScale ?? DEFAULT_TEXTURE_SCALE[s.texture] ?? 1,
    rotation: s.textureRotation ?? DEFAULT_ROTATION[s.texture] ?? 0,
    aspect: TEXTURE_ASPECT[s.texture] ?? 1,
    fit: RUG_TEXTURES.has(s.texture),
  };
}

const matCache = new Map<string, THREE.Material>();
const outdoorMatCache = new Map<string, THREE.Material>();
const imgCache = new Map<string, THREE.Texture>();
const loader = typeof document !== "undefined" ? new THREE.TextureLoader() : null;

function loadImage(url: string, repeat: boolean): THREE.Texture | null {
  if (!loader) return null;
  const key = `${url}|${repeat ? "r" : "c"}`;
  const hit = imgCache.get(key);
  if (hit) return hit;
  const tex = loader.load(url, undefined, undefined, () => console.warn(`[boligdesign] Fant ikke bilde ${url}`));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  imgCache.set(key, tex);
  return tex;
}

export function getMaterial(ref: MaterialRef | undefined, fallback: MaterialRef = "white-paint"): THREE.Material {
  const key = materialKey(ref ?? fallback);
  const hit = matCache.get(key);
  if (hit) return hit;
  const s = resolveSpec(ref, fallback);
  const tex = s.image ? loadImage(s.image, s.textureScale !== undefined) : makeTexture(s);
  const physical = (s.sheen ?? 0) > 0 || (s.clearcoat ?? 0) > 0;
  const params: THREE.MeshPhysicalMaterialParameters = {
    color: tex ? 0xffffff : new THREE.Color(s.color ?? "#cccccc"),
    roughness: s.roughness ?? 0.7,
    metalness: s.metalness ?? 0,
    map: tex ?? null,
    side: s.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  };
  if (tex && !s.image && (s.bump ?? 1) > 0) {
    params.bumpMap = tex;
    params.bumpScale = 0.6 * (s.bump ?? 1);
  }
  if (s.opacity !== undefined && s.opacity < 1) {
    params.transparent = true;
    params.opacity = s.opacity;
    params.depthWrite = false;
  }
  if (s.emissive) {
    params.emissive = new THREE.Color(s.emissive);
    params.emissiveIntensity = s.emissiveIntensity ?? 1;
  }
  let mat: THREE.Material;
  if (physical) {
    mat = new THREE.MeshPhysicalMaterial({
      ...params,
      sheen: s.sheen ?? 0,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color(s.color ?? "#ffffff"),
      clearcoat: s.clearcoat ?? 0,
      clearcoatRoughness: 0.3,
    });
  } else {
    mat = new THREE.MeshStandardMaterial(params);
  }
  mat.name = key;
  matCache.set(key, mat);
  return mat;
}

/** Lettvekts Lambert-materiale for utendørs nabolag (ingen tung PBR/IBL/bump-beregning ut av vinduet). */
export function getOutdoorMaterial(ref: MaterialRef | undefined, fallback: MaterialRef = "#c8c4bc"): THREE.Material {
  const key = materialKey(ref ?? fallback);
  const hit = outdoorMatCache.get(key);
  if (hit) return hit;
  const s = resolveSpec(ref, fallback);
  const tex = s.image ? loadImage(s.image, s.textureScale !== undefined) : makeTexture(s);
  const mat = new THREE.MeshLambertMaterial({
    color: tex ? 0xffffff : new THREE.Color(s.color ?? "#c8c4bc"),
    map: tex ?? null,
    side: THREE.FrontSide,
  });
  mat.name = `out:${key}`;
  outdoorMatCache.set(key, mat);
  return mat;
}

export const isTransparent = (ref: MaterialRef | undefined) => {
  const s = resolveSpec(ref);
  return s.opacity !== undefined && s.opacity < 1;
};

/** Frigjør bildematerialer/-teksturer som tilhører andre boliger, men behold delte prosedyriske materialer. */
export function pruneHomeMaterials(keepHomeId: string | undefined) {
  const keepPrefix = keepHomeId ? `/homes/${keepHomeId}/` : "";
  const isForeignImage = (key: string) => key.includes("/homes/") && (!keepPrefix || !key.includes(keepPrefix));
  for (const [key, tex] of imgCache) {
    if (isForeignImage(key)) {
      tex.dispose();
      imgCache.delete(key);
    }
  }
  for (const [key, mat] of matCache) {
    if (isForeignImage(key)) {
      mat.dispose();
      matCache.delete(key);
    }
  }
  for (const [key, mat] of outdoorMatCache) {
    if (isForeignImage(key)) {
      mat.dispose();
      outdoorMatCache.delete(key);
    }
  }
}

/** Frigjør alle teksturer og materialer (f.eks. full reset). */
export function clearMaterialCache() {
  for (const tex of imgCache.values()) tex.dispose();
  imgCache.clear();
  for (const mat of matCache.values()) mat.dispose();
  matCache.clear();
  for (const mat of outdoorMatCache.values()) mat.dispose();
  outdoorMatCache.clear();
  clearAllTextures();
}

/** Farge som CSS-streng (for UI-swatches og plan-farger). */
export const swatch = (ref: MaterialRef | undefined) => resolveSpec(ref).color ?? "#ccc";
