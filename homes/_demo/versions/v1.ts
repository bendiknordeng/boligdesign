import { chain, defineVersion, parquet, rect, tiles } from "../../../src/model/define";

export default defineVersion({
  name: "Første utkast",
  notes: "Toppleilighet i 4. etasje i boligblokk med svalgang og heis mot nord. Åpen stue/kjøkken mot sør og vest, trapp til privat takterrasse, romslig gang (2 m), soverom og bad mot øst.",
  createdAt: "2026-12-14",
  home: {
    northAngle: 0,
    building: {
      name: "Boligblokka",
      floors: 4,
      unitFloor: 4,
      floorHeight: 2.9,
      margin: [12, 12, 0, 0],
      facade: "facade-apartment",
      gallery: { side: "up", depth: 1.8, railing: "bars" },
      elevator: { at: 14.5, size: [2.4, 2.4], style: "glass" },
      stairTower: { at: -7, size: [3, 4.5] },
    },
    defaults: {
      facadeMaterial: "cladding-natural",
      floorMaterial: parquet({ wood: "oak", size: [1.8, 0.18], layout: "third" }),
      wallFinish: { paint: "paint-egg-white", skirting: { height: 0.08, material: "trim-white" } },
    },
    site: {
      ground: "grass",
      buildings: [
        { id: "blokk-sor", polygon: rect(-14, -34, 40, 11), height: 11.6, material: "facade-apartment-grey" },
        { id: "blokk-nord", polygon: rect(-10, 22, 32, 10), height: 14.5, material: "facade-apartment-brick" },
      ],
      trees: [
        { at: [-4, -14], height: 11, species: "birch" },
        { at: [9, -16], height: 9, species: "maple" },
        { at: [22, -13], height: 12, species: "birch" },
        { at: [4, 17], height: 8, species: "maple" },
      ],
    },
    levels: [
      {
        id: "1",
        name: "4. etasje",
        elevation: 0,
        height: 2.6,
        rooms: [
          { id: "stue", name: "Stue og kjøkken", polygon: rect(0, 0, 7, 9), floor: parquet({ wood: "oak", size: [0.6, 0.1], layout: "herringbone" }) },
          {
            id: "soverom",
            name: "Soverom",
            polygon: rect(7, 0, 5, 4.5),
            floor: parquet({ wood: "oak-white", size: [2.2, 0.22], layout: "third" }),
            walls: { paint: "paint-dusty-blue", lower: { material: "beadboard-white", height: 1.05, style: "boards" } },
          },
          {
            id: "gang",
            name: "Gang",
            polygon: rect(7, 4.5, 2, 4.5),
            floor: tiles({ size: [0.6, 0.3], layout: "running", color: "#d9d2c4", look: "stone", grout: 0.003, groutColor: "#a59c8c" }),
            walls: { paint: "wallpaper-stripes-sage" },
          },
          {
            id: "bad",
            name: "Bad",
            polygon: rect(9, 4.5, 3, 4.5),
            floor: tiles({ size: 0.2, shape: "hex", color: "#e8e4dc", groutColor: "#9b958a" }),
            walls: {
              paint: "paint-chalk-white",
              lower: { material: tiles({ size: [0.3, 0.075], layout: "running", color: "#4f7a64", look: "zellige", groutColor: "#e8e4dc" }), height: 1.3, rail: false },
            },
          },
          { id: "balkong", name: "Balkong", polygon: rect(1, -2, 5, 2), outdoor: true },
        ],
        walls: [
          ...chain("yv", [[0, 0], [12, 0], [12, 9], [0, 9]], {
            closed: true,
            openings: {
              0: [
                { id: "skyvedor-stue", type: "slidingDoor", at: 3.5, width: 2.8 },
                { id: "vindu-sov-sor", type: "window", at: 9.5, width: 1.8, height: 1.5, sill: 0.6 },
              ],
              1: [
                { id: "vindu-sov-ost", type: "window", at: 2.6, width: 1.2, height: 1.4 },
                { id: "vindu-bad", type: "window", at: 6.8, width: 0.9, height: 0.7, sill: 1.5 },
              ],
              2: [
                { id: "inngang", type: "door", at: 4.0, width: 1.0, doorStyle: "panel", leaf: "deep-green-paint" },
                { id: "vindu-kjokken", type: "window", at: 9.0, width: 2.2, height: 1.0, sill: 1.1 },
              ],
              3: [
                { id: "vindu-vest-1", type: "window", at: 2.5, width: 1.6, height: 1.9, sill: 0.4, divisions: [2, 1] },
                { id: "vindu-vest-2", type: "window", at: 6.5, width: 1.6, height: 1.9, sill: 0.4, divisions: [2, 1] },
              ],
            },
          }),
          { id: "iv-stue", from: [7, 0], to: [7, 9], finishes: { stue: { paint: "paint-sage" } }, openings: [{ id: "apning-gang", type: "opening", at: 7.4, width: 1.2 }] },
          { id: "iv-sov", from: [7, 4.5], to: [12, 4.5], openings: [{ id: "dor-sov", type: "door", at: 1.0, width: 0.9, swing: "right" }] },
          { id: "iv-bad", from: [9, 4.5], to: [9, 9], openings: [{ id: "dor-bad", type: "door", at: 1.0, width: 0.8, hinge: "right" }] },
        ],
        railings: [{ id: "rekkverk-balkong", path: [[1, 0], [1, -2], [6, -2], [6, 0]], style: "glass" }],
        items: [
          // Stue
          { id: "sofa", prop: "sofa", at: [1.25, 2.4], facing: "right", params: { width: 2.6, chaise: "right", fabric: "boucle-sand" } },
          { id: "teppe-stue", prop: "rug", at: [2.8, 2.4], facing: "right", params: { width: 2.4, length: 3.0, material: "rug-berber" } },
          { id: "sofabord", prop: "coffee-table", at: [2.75, 2.4], params: { shape: "round", width: 0.9 } },
          { id: "lenestol", prop: "armchair", at: [4.1, 1.3], facing: 250 },
          { id: "buelampe", prop: "floor-lamp", at: [0.5, 3.9], facing: "right", params: { style: "arc" } },
          { id: "monstera", prop: "plant", at: [0.55, 0.55], params: { species: "monstera", height: 1.5 } },
          { id: "olivetre", prop: "plant", at: [5.5, 0.55], params: { species: "olive-tree", height: 1.9 } },
          { id: "bokhylle", prop: "bookshelf", mount: { wall: "yv-3", at: 4.5, height: 0, room: "stue" } },
          { id: "maleri-stue", prop: "art", mount: { wall: "iv-stue", at: 1.9, center: 1.5, room: "stue" }, params: { width: 1.0, height: 1.2 } },
          { id: "trapp", prop: "stairs", at: [6.42, 5.1], facing: "down", params: { width: 0.9, rise: 2.9, going: 0.21, railing: "left", openRisers: true } },
          // Spisestue og kjøkken
          { id: "spisebord", prop: "table", at: [3.0, 6.0], params: { shape: "oval", width: 2.2, depth: 1.0 } },
          ...[2.2, 3.0, 3.8].flatMap((x, i) => [
            { id: `stol-n${i}`, prop: "dining-chair", at: [x, 6.72] as [number, number], facing: "down" as const },
            { id: `stol-s${i}`, prop: "dining-chair", at: [x, 5.28] as [number, number], facing: "up" as const },
          ]),
          { id: "pendel-spis", prop: "pendant", at: [3.0, 6.0], elevation: 2.6, params: { style: "dome" } },
          { id: "kjokken", prop: "kitchen-run", mount: { wall: "yv-2", at: 9.0, height: 0, room: "stue" }, params: { length: 4.2, uppers: "shelf", sinkAt: 2.1, cooktopAt: 3.3 } },
          { id: "spotter-kjokken", prop: "ceiling-spot", at: [3.0, 8.2], elevation: 2.6, params: { cols: 4, spacing: 1.0, beam: 40 } },
          // Gang
          { id: "lober-gang", prop: "rug", at: [8.0, 6.6], facing: "up", params: { shape: "runner", width: 0.8, length: 3.0, material: "rug-stripes" } },
          { id: "skoskap", prop: "shoe-cabinet", mount: { wall: "iv-stue", at: 5.4, height: 0, room: "gang" } },
          { id: "speil-gang", prop: "mirror-wall", mount: { wall: "iv-stue", at: 5.4, center: 1.65, room: "gang" }, params: { shape: "arch" } },
          { id: "knagger", prop: "coat-rack", mount: { wall: "iv-bad", at: 3.5, center: 1.7, room: "gang" }, params: { style: "wall" } },
          { id: "spotter-gang", prop: "ceiling-spot", at: [8.0, 6.75], elevation: 2.6, params: { rows: 3, spacing: 1.4 } },
          // Soverom
          { id: "seng", prop: "bed", mount: { wall: "iv-sov", at: 2.5, height: 0, room: "soverom" }, params: { width: 1.8 } },
          { id: "nattbord-v", prop: "nightstand", mount: { wall: "iv-sov", at: 1.15, height: 0, room: "soverom" } },
          { id: "nattbord-h", prop: "nightstand", mount: { wall: "iv-sov", at: 3.85, height: 0, room: "soverom" } },
          { id: "lampe-v", prop: "wall-sconce", mount: { wall: "iv-sov", at: 1.15, center: 1.25, room: "soverom" } },
          { id: "lampe-h", prop: "wall-sconce", mount: { wall: "iv-sov", at: 3.85, center: 1.25, room: "soverom" } },
          { id: "garderobe", prop: "wardrobe", mount: { wall: "iv-stue", at: 1.6, height: 0, room: "soverom" }, params: { width: 2.0 } },
          // Bad
          { id: "servant", prop: "vanity", mount: { wall: "yv-1", at: 5.6, height: 0, room: "bad" } },
          { id: "speil-bad", prop: "mirror", mount: { wall: "yv-1", at: 5.6, center: 1.55, room: "bad" } },
          { id: "toalett", prop: "toilet", mount: { wall: "iv-bad", at: 3.4, height: 0, room: "bad" } },
          { id: "dusj", prop: "shower", at: [11.4, 8.4] },
          { id: "spotter-bad", prop: "ceiling-spot", at: [10.5, 6.75], elevation: 2.6, params: { cols: 2, rows: 2, spacing: 1.4, kelvin: 3000 } },
        ],
      },
      {
        id: "2",
        name: "Takterrasse",
        elevation: 2.9,
        height: 2.4,
        voids: [rect(5.9, 3.4, 1.05, 3.45)],
        rooms: [
          { id: "trappehus", name: "Trappehus", polygon: rect(5.75, 3.3, 1.4, 5.7) },
          {
            id: "terrasse",
            name: "Takterrasse",
            outdoor: true,
            floor: "decking-grey",
            polygon: [[0, 0], [12, 0], [12, 9], [7.15, 9], [7.15, 3.3], [5.75, 3.3], [5.75, 9], [0, 9]],
          },
        ],
        walls: chain("th", [[5.75, 3.3], [7.15, 3.3], [7.15, 9], [5.75, 9]], {
          closed: true,
          openings: {
            1: [{ id: "dor-terrasse", type: "door", at: 4.4, width: 0.9, doorStyle: "glass" }],
            3: [{ id: "vindu-trappehus", type: "window", at: 3.0, width: 1.0, height: 1.2, sill: 0.9 }],
          },
        }),
        railings: [{ id: "rekkverk-tak", path: [[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]], style: "glass" }],
        items: [
          { id: "uteplanter", prop: "planter-box", at: [3, 0.4], params: { length: 5, fill: "lavender" } },
          { id: "utesofa", prop: "outdoor-sofa", at: [3, 3.6], facing: "down" },
          { id: "parasoll", prop: "parasol", at: [3, 2.2] },
          { id: "solseng-1", prop: "lounge-chair", at: [9.8, 1.6], facing: "down" },
          { id: "solseng-2", prop: "lounge-chair", at: [10.9, 1.6], facing: "down" },
          { id: "utebord", prop: "outdoor-dining-table", at: [10.2, 6.2], params: { chairs: 4 } },
          { id: "lysslynge", prop: "string-lights", at: [10.2, 7.9], params: { length: 3.4 } },
          { id: "lonn", prop: "plant", at: [0.8, 8.2], params: { species: "japanese-maple", height: 2.2 } },
        ],
      },
    ],
    viewpoints: [
      { id: "stue-mot-sor", name: "Stua mot balkongen", level: "1", at: [4.6, 7.4], look: -15 },
      { id: "fra-sofaen", name: "Fra sofaen", level: "1", at: [1.4, 2.4], look: "right" },
      { id: "gangen", name: "Gangen", level: "1", at: [8.0, 8.4], look: "down" },
      { id: "terrassen", name: "Takterrassen", level: "2", at: [3.0, 5.6], look: "down" },
    ],
  },
});
