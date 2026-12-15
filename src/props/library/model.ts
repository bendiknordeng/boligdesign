import { box, defineProp } from "../engine";

/**
 * Ekstern 3D-modell (.glb / .gltf) fra `homes/<id>/assets/` eller `public/`.
 * Selve meshen lastes i `src/scene/Items.tsx`; build() gir kun plassholder-boks for check/bounds.
 */
const model = defineProp({
  id: "model",
  name: "3D-modell (GLB)",
  category: "custom",
  description: "Laster en lokal .glb/.gltf-fil (f.eks. fra Poly Haven eller 3D-generator) og skalerer automatisk til gulvnivå.",
  params: {
    src: "",
    height: 0,
    width: 0,
    depth: 0,
    rotY: 0,
  },
  docs: {
    src: "Sti til .glb/.gltf-fil, f.eks. '/homes/_demo/assets/stol.glb'",
    height: "Ønsket høyde i meter (skalerer uniformt; 0 = bruk modellens egen størrelse eller width/depth)",
    width: "Ønsket bredde i meter hvis height=0",
    depth: "Ønsket dybde i meter hvis height=0 og width=0",
    rotY: "Ekstra rotasjon i grader rundt Y hvis modellens front ikke peker mot +z",
  },
  build: (p) => {
    const w = p.width > 0 ? p.width : 0.6;
    const h = p.height > 0 ? p.height : 0.8;
    const d = p.depth > 0 ? p.depth : 0.6;
    return [box([w, h, d], "#d4d4d8")];
  },
});

export default [model];
