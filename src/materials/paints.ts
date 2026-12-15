import type { MaterialSpec } from "../model/types";

/**
 * Malingspalett og veggbelegg. Navn brukes som materialer: `paint: "paint-sage"`.
 * Egen farge: bruk "#hex" direkte, eller `{ base: "paint-matte", color: "#..." }`.
 * Glans: paint-* er helmatt (glans 5). Bruk `{ base: "paint-sage", roughness: 0.6 }` for halvmatt (glans 20–40).
 */
const paint = (color: string, roughness = 0.92): MaterialSpec => ({ color, roughness });

export const PAINTS: Record<string, MaterialSpec> = {
  "paint-matte": paint("#f4f2ee"),
  // Hvite og lyse
  "paint-chalk-white": paint("#f6f4ef"),
  "paint-egg-white": paint("#f1ebdf"),
  "paint-linen": paint("#e9e0d0"),
  "paint-oat": paint("#ddd1bd"),
  "paint-sand": paint("#d4c2a6"),
  "paint-greige": paint("#cfc6b8"),
  "paint-mushroom": paint("#b8aa98"),
  "paint-warm-grey": paint("#a9a39a"),
  "paint-cool-grey": paint("#a4a8ab"),
  // Grønne
  "paint-sage": paint("#b3bba1"),
  "paint-eucalyptus": paint("#9eae9c"),
  "paint-olive": paint("#8c8a62"),
  "paint-moss": paint("#6f7552"),
  "paint-forest": paint("#3f5244"),
  "paint-bottle-green": paint("#2d4136"),
  // Blå
  "paint-mist-blue": paint("#c3ced3"),
  "paint-dusty-blue": paint("#8fa3b1"),
  "paint-denim": paint("#5d7387"),
  "paint-navy": paint("#2c3a50"),
  "paint-petrol": paint("#33555a"),
  // Varme
  "paint-blush": paint("#e2c4b8"),
  "paint-clay-pink": paint("#c99a88"),
  "paint-terracotta": paint("#b96e50"),
  "paint-rust": paint("#9c5034"),
  "paint-ochre": paint("#c79d4e"),
  "paint-mustard": paint("#b98d2f"),
  "paint-burgundy": paint("#6a2e33"),
  "paint-chocolate": paint("#4e3a30"),
  // Mørke
  "paint-charcoal": paint("#3a3b3d"),
  "paint-soft-black": paint("#262626"),

  // Strukturer og belegg
  "plaster-white": { color: "#efebe4", color2: "#dcd5ca", roughness: 0.85, texture: "plaster", textureScale: 2 },
  "plaster-sand": { color: "#ddcfb9", color2: "#c8b79c", roughness: 0.85, texture: "plaster", textureScale: 2 },
  tadelakt: { color: "#d7c2a5", color2: "#bfa682", roughness: 0.35, texture: "plaster", textureScale: 2, clearcoat: 0.3 },
  "limewash-white": { color: "#ece7dd", color2: "#d6cfc2", roughness: 0.95, texture: "limewash", textureScale: 2.5 },
  "limewash-clay": { color: "#c9a68c", color2: "#b08a70", roughness: 0.95, texture: "limewash", textureScale: 2.5 },
  "limewash-sage": { color: "#b4b9a2", color2: "#9ca288", roughness: 0.95, texture: "limewash", textureScale: 2.5 },
  "limewash-grey": { color: "#bdb9b2", color2: "#a29e97", roughness: 0.95, texture: "limewash", textureScale: 2.5 },

  "wallpaper-stripes-sage": { color: "#e9e4d8", color2: "#a8b39a", roughness: 0.85, texture: "wallpaper-stripes", textureScale: 0.4 },
  "wallpaper-stripes-blue": { color: "#eceae4", color2: "#8ea3b5", roughness: 0.85, texture: "wallpaper-stripes", textureScale: 0.4 },
  "wallpaper-dots": { color: "#efe9dd", color2: "#b5927a", roughness: 0.85, texture: "wallpaper-dots", textureScale: 0.3 },
  "wallpaper-diamond": { color: "#e8e2d4", color2: "#9a8b70", roughness: 0.85, texture: "wallpaper-diamond", textureScale: 0.5 },
  "wallpaper-leaves": { color: "#2f4537", color2: "#7fa07a", roughness: 0.85, texture: "wallpaper-leaves", textureScale: 0.6 },
  "wallpaper-leaves-light": { color: "#efeadf", color2: "#8aa37e", roughness: 0.85, texture: "wallpaper-leaves", textureScale: 0.6 },
  "wallpaper-grid": { color: "#f0ede6", color2: "#c9bfae", roughness: 0.85, texture: "wallpaper-grid", textureScale: 0.4 },

  // Paneler (bruk gjerne som lower.material eller paint)
  "panel-fluted-oak": { color: "#c9a274", color2: "#8a6a48", roughness: 0.6, texture: "fluted", textureScale: 0.3 },
  "panel-fluted-white": { color: "#efede8", color2: "#c9c5bd", roughness: 0.7, texture: "fluted", textureScale: 0.3 },
  "panel-fluted-walnut": { color: "#6a4a34", color2: "#3e2a1d", roughness: 0.55, texture: "fluted", textureScale: 0.3 },
  "beadboard-white": { color: "#f1efea", color2: "#cfcac1", roughness: 0.7, texture: "beadboard", textureScale: 0.6 },
  "beadboard-sage": { color: "#adb59b", color2: "#8a9278", roughness: 0.7, texture: "beadboard", textureScale: 0.6 },
  "beadboard-blue": { color: "#8fa3b1", color2: "#6f8391", roughness: 0.7, texture: "beadboard", textureScale: 0.6 },

  // Lister
  "trim-white": { color: "#f3f2ee", roughness: 0.5 },
  "trim-oak": { base: "oak" },
};
