/**
 * Boligdesign – datamodell.
 *
 * Koordinatsystem (plan):
 *   - Enhet: meter.
 *   - x peker mot høyre på tegningen, y peker opp på tegningen.
 *   - `Home.northAngle` sier hvilken kompassretning tegningens "opp" (+y) peker mot.
 *     0 = opp er nord, 90 = opp er øst, 180 = opp er sør, 270 = opp er vest.
 *   - Høyde (z i virkeligheten) angis separat som `elevation`/`height`.
 *
 * Rotasjon av møbler (`Item.facing`):
 *   - Et props "front" (der man sitter, skuffer, dører) peker NED på tegningen (-y) ved 0.
 *   - Tall = grader mot klokka på tegningen. 90 = front mot høyre, 180 = front opp, 270 = front mot venstre.
 *   - Eller bruk 'down' | 'up' | 'left' | 'right'.
 */

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

// ─── Materialer ────────────────────────────────────────────────────────────────

export type TextureKind =
  | "planks"
  | "herringbone"
  | "chevron"
  | "wood"
  | "tiles"
  | "hex-tiles"
  | "zellige"
  | "marble"
  | "terrazzo"
  | "concrete"
  | "microcement"
  | "fabric"
  | "boucle"
  | "linen"
  | "carpet"
  | "rug-stripes"
  | "rug-berber"
  | "rug-persian"
  | "rug-checker"
  | "grass"
  | "decking"
  | "brick"
  | "cladding"
  | "gravel"
  | "stone-slabs"
  | "rattan"
  | "plaster"
  | "limewash"
  | "wallpaper-stripes"
  | "wallpaper-dots"
  | "wallpaper-diamond"
  | "wallpaper-leaves"
  | "wallpaper-grid"
  | "fluted"
  | "beadboard"
  | "facade-grid"
  | "noise";

/**
 * Parametrisk legging av fliser/planker. Brukes for gulv, flisvegger, terrasse osv.
 * Lag enklest med hjelperne `tiles()`, `parquet()` og `mosaic()` i src/model/define.ts.
 */
export interface PatternSpec {
  /** [lengde, bredde] i meter (lengde langs x / leggeretning). Tall = kvadrat / diameter for hex & penny. */
  size: [number, number] | number;
  /** Legging: rett (grid), forskjøvet ½ (running), forskjøvet ⅓ (third), fiskebein, chevron, flettverk, diagonal. */
  layout?: "grid" | "running" | "third" | "herringbone" | "chevron" | "basketweave" | "diagonal";
  /** Flisform. */
  shape?: "rect" | "hex" | "penny";
  /** Fugebredde (m). Default 0.003 for fliser, 0.001 for tre. */
  grout?: number;
  groutColor?: string;
  /** Overflate-look per flis/planke. */
  look?: "ceramic" | "zellige" | "wood" | "stone" | "marble" | "terrazzo" | "matte";
  /** Fargevariasjon mellom fliser (0–1). */
  variation?: number;
  /** Flere flisfarger: blandes tilfeldig eller i sjakkmønster. */
  colors?: string[];
  mix?: "random" | "checker";
}

export interface MaterialSpec {
  /** Arv fra et navngitt materiale i biblioteket og overstyr felter. */
  base?: string;
  /** Hovedfarge (#hex eller CSS-navn). */
  color?: string;
  /** Sekundærfarge for mønster (fuge, mønsterfarge, årer). */
  color2?: string;
  roughness?: number;
  metalness?: number;
  texture?: TextureKind;
  /** Parametrisk flis-/plankelegging (overstyrer `texture`). */
  pattern?: PatternSpec;
  /** Meter per tekstur-flis (størrelse på planker/fliser). Default avhenger av tekstur. */
  textureScale?: number;
  /** Rotasjon av mønster i grader. */
  textureRotation?: number;
  opacity?: number;
  /** 0–1, for glass. */
  transmission?: number;
  emissive?: string;
  emissiveIntensity?: number;
  /** Stoff-glans (0–1). */
  sheen?: number;
  clearcoat?: number;
  /** Styrke på relieff (fuger/planker). Default 1. */
  bump?: number;
  doubleSided?: boolean;
  /**
   * Bildefil som tekstur (maleri, foto, plakat, tapet). Legg filen i homes/<id>/assets/
   * og referer som "/homes/<id>/assets/fil.jpg". Strekkes over flaten (uv "fit") på props.
   */
  image?: string;
  /** Lydløs video i sløyfe i POV. Bruk image som stillbilde i øvrige visninger. */
  video?: string;
}

/** Navn fra materialbiblioteket ("oak", "boucle-cream"), "#hex" eller inline spesifikasjon. */
export type MaterialRef = string | MaterialSpec;

// ─── Bolig ─────────────────────────────────────────────────────────────────────

export interface HomeMeta {
  /** Visningsnavn i menyen. */
  name: string;
  description?: string;
  /** Valgfri lenke til boligens salgsannonse, felles for alle versjoner. */
  finnUrl?: `https://www.finn.no/${string}`;
  /** Hvilken versjon som åpnes som standard. */
  defaultVersion?: string;
}

export interface HomeVersion {
  /** Kort navn, vises i versjonsmenyen. */
  name: string;
  /** Hva som er endret / tanken bak versjonen. */
  notes?: string;
  createdAt?: string;
  home: Home;
}

/**
 * Leilighet i en bygård/blokk. Boligens nivå 0 (elevation 0) er gulvet i `unitFloor`.
 * Bygget rendres rundt (etasjer under/over, naboleiligheter) og kaster skygge.
 */
export interface Building {
  /** Totalt antall etasjer i bygget. */
  floors: number;
  /** Etasjen leiligheten ligger i (1 = gateplan). */
  unitFloor: number;
  /** Etasjehøyde gulv-til-gulv (m). Default 3.0. */
  floorHeight?: number;
  /** Byggets fotavtrykk i plan. Default: leilighetens omriss + `margin`. */
  footprint?: Vec2[];
  /** Leilighetens ytterkontur når utsparingen i bygget har en annen form enn et rektangel. */
  unitFootprint?: Vec2[];
  /** Hvor mye bygget strekker seg forbi leiligheten når footprint mangler: [venstre, høyre, foran(-y), bak(+y)] (m). */
  margin?: [number, number, number, number];
  /** Tilbaketrukket toppetasje uten naboleiligheter på samme plan. */
  penthouse?: boolean;
  facade?: MaterialRef;
  /** Navn på bygget, vises i etasjevelgeren. */
  name?: string;
  /** Svalgang (yttergang) langs én fasade, i alle etasjer. */
  gallery?: GalleryAccess;
  /** Heistårn (vanligvis ved svalgangen). */
  elevator?: ElevatorTower;
  /** Trappetårn ved siden av heisen. */
  stairTower?: { at: number; size?: Vec2; material?: MaterialRef };
}

export interface GalleryAccess {
  /** Brannbalkonger er utvendig bygningskontekst utenfor leilighetens plantegning. */
  fireEscape?: boolean;
  /** Hvilken side av bygget (sett på tegningen): up = +y, down = −y, left = −x, right = +x. */
  side: "up" | "down" | "left" | "right";
  /** Dybde på svalgangen (m). Default 1.8. */
  depth?: number;
  railing?: "bars" | "glass" | "solid" | "cable";
  floor?: MaterialRef;
  /** Fra og med etasje (default 2 – gateplan har ofte ingen svalgang). */
  fromFloor?: number;
}

export interface ElevatorTower {
  /** Posisjon langs svalgangen: plan-x for up/down, plan-y for left/right (senter av tårnet). */
  at: number;
  /** [bredde, dybde] (m). Default [2.4, 2.4]. */
  size?: Vec2;
  /** Glass- eller betongsjakt. */
  style?: "glass" | "concrete";
  material?: MaterialRef;
}

export interface Home {
  /** Oppgitt internt bruksareal (BRA-i), inkludert innvendige vegger. */
  braI?: number;
  /** Oppgitt eksternt bruksareal (BRA-e), f.eks. ekstern bod. */
  braE?: number;
  /** Oppgitt terrasse- og balkongareal (TBA). */
  tba?: number;
  location?: { lat: number; lon: number; label?: string };
  /** Leilighet i bygård/blokk – se Building. */
  building?: Building;
  /** Kompassretning (grader) for tegningens +y. 0 = opp er nord. */
  northAngle?: number;
  /** Marker usikker himmelretning ved kompasset. */
  northAngleEstimated?: boolean;
  defaults?: HomeDefaults;
  levels: Level[];
  site?: Site;
  viewpoints?: Viewpoint[];
  /** Designnotater fra AI/deg, vises som nåler i 3D. */
  notes?: DesignNote[];
}

// ─── Veggfinish (maling, panel, fliser, lister) ────────────────────────────────

/**
 * Hvordan en veggflate ser ut. Kan settes på bolig (defaults.wallFinish), rom (room.walls),
 * vegg (wall.finish), per rom på en vegg (wall.finishes[roomId]) eller per side (wall.leftFinish/rightFinish).
 * Senere nivå overstyrer tidligere felt for felt.
 */
export interface WallFinish {
  /** Hovedflaten: maling ("paint-sage", "#c8b8a2") eller materiale (tapet, panel, fliser). */
  paint?: MaterialRef;
  /** Nedre sone: tofarget vegg, brystpanel, fliser til en viss høyde. `false` fjerner arvet sone. */
  lower?:
    | {
        material: MaterialRef;
        /** Høyde fra gulv (m). Fliser i bad: f.eks. 1.2 eller full høyde. */
        height: number;
        /** flat = maling/fliser, panel = speilpanel (shaker), boards = staffpanel, fluted = riller. */
        style?: "flat" | "panel" | "boards" | "fluted";
        /** Liste på toppen av sonen (materiale), eller false. */
        rail?: MaterialRef | false;
      }
    | false;
  /** Fotlist. Default 7 cm hvit. `false` = ingen. */
  skirting?: { height?: number; material?: MaterialRef } | false;
  /** Taklist (gesims). Default ingen. */
  cornice?: { height?: number; material?: MaterialRef } | false;
}

export interface HomeDefaults {
  wallThickness?: number; // 0.12
  exteriorWallThickness?: number; // 0.3
  wallHeight?: number; // 2.6 (= takhøyde)
  slabThickness?: number; // 0.3
  wallMaterial?: MaterialRef; // innvendig vegg (= wallFinish.paint)
  /** Standard veggfinish for alle innvendige vegger. */
  wallFinish?: WallFinish;
  facadeMaterial?: MaterialRef; // utvendig fasade
  ceilingMaterial?: MaterialRef;
  floorMaterial?: MaterialRef;
  outdoorFloorMaterial?: MaterialRef;
  windowFrame?: MaterialRef;
  doorMaterial?: MaterialRef;
  /** Farge på snittflate (toppen av kuttede vegger i plan). */
  cutColor?: string;
}

export interface Level {
  id: string;
  name: string;
  /** Høyde på ferdig gulv over terreng (m). */
  elevation: number;
  /** Takhøyde (m). Default `defaults.wallHeight`. */
  height?: number;
  rooms: Room[];
  walls?: Wall[];
  items?: Item[];
  railings?: Railing[];
  /** Hull i dekket (trapp, dobbel takhøyde). Fjernes fra gulv på dette nivået og tak på nivået under. */
  voids?: Vec2[][];
  /** Tak over hele nivået (default true for innerom). Sett false for f.eks. takterrasse-nivå. */
  roof?: boolean;
}

export interface Room {
  id: string;
  name: string;
  /** Romareal oppgitt i plantegningen. Fjern dette hvis rommets omriss endres. */
  reportedArea?: number;
  /** Polygon i plan (meter). Rekkefølge spiller ingen rolle. */
  polygon: Vec2[];
  floor?: MaterialRef;
  /** Tak-materiale, eller false for ingen himling (åpent mot himmel/dobbel høyde). */
  ceiling?: MaterialRef | false;
  /** Overstyr takhøyde for dette rommet. */
  ceilingHeight?: number;
  /** Kortform for walls.paint: veggfarge på vegger som vender inn mot dette rommet. */
  wallMaterial?: MaterialRef;
  /** Veggfinish for alle vegger som vender inn mot rommet (maling, brystpanel, fliser, lister). */
  walls?: WallFinish;
  /** Uterom (balkong, terrasse): ingen himling, uteflate som default. */
  outdoor?: boolean;
  /** Skjul romnavn i plan. */
  hideLabel?: boolean;
  /** Romtype (brukes til søk/matching). Utledes fra navnet hvis den mangler. */
  kind?: RoomKind;
}

export type RoomKind = "living" | "kitchen" | "dining" | "bedroom" | "bath" | "wc" | "hall" | "storage" | "office" | "laundry" | "outdoor" | "other";

export type OpeningType =
  | "window"
  | "door"
  | "slidingDoor"
  | "doubleDoor"
  | "pocketDoor"
  | "opening"
  | "glassWall";

export interface Opening {
  id: string;
  type: OpeningType;
  /** Avstand (m) langs veggen fra `wall.from` til MIDTEN av åpningen. */
  at: number;
  width: number;
  /** Høyde på åpningen. Default: vindu 1.4, dør 2.1, glassvegg = full høyde. */
  height?: number;
  /** Brystningshøyde over gulv. Default: vindu 0.8, dører 0. */
  sill?: number;
  /** Karm/ramme-materiale. */
  frame?: MaterialRef;
  /** Dørblad-materiale. */
  leaf?: MaterialRef;
  /** Sprosser: [kolonner, rader]. */
  divisions?: [number, number];
  /** Hvilken side dørbladet henger (sett fra veggens venstre side). */
  hinge?: "left" | "right";
  /** Hvilken side av veggen døra slår ut mot. */
  swing?: "left" | "right";
  /** Åpningsgrad i grader (0 = lukket). Default 0, i plan tegnes slagbue uansett. */
  openAngle?: number;
  /** Standard er en innerdør som skjules når man går mellom rom. */
  doorUse?: "interior" | "entrance" | "closet" | "balcony";
  doorStyle?: "flush" | "panel" | "glass" | "ribbed" | "arched";
  /** Vinduets plassering i veggdybden: 0 = midt, + mot venstre side. */
  depthOffset?: number;
}

export interface Wall {
  id: string;
  from: Vec2;
  to: Vec2;
  thickness?: number;
  /** Høyde fra gulv. Default nivåets takhøyde. Lavere = halvvegg/brystning. */
  height?: number;
  /** Overstyr materiale på begge innsider. */
  material?: MaterialRef;
  /** Eksplisitt materiale per side (venstre/høyre sett fra `from` mot `to`). Vinner over alt annet. */
  left?: MaterialRef;
  right?: MaterialRef;
  /** Finish på begge innvendige sider av denne veggen. */
  finish?: WallFinish;
  /** Finish per rom veggen vender mot – f.eks. aksentvegg: `finishes: { stue: { paint: "paint-forest" } }`. */
  finishes?: Record<string, WallFinish>;
  leftFinish?: WallFinish;
  rightFinish?: WallFinish;
  openings?: Opening[];
  /** Ytterveg? Autodetekteres (en side vender mot ingen innerom). */
  exterior?: boolean;
  /** Glassvegg i hele veggen. */
  glass?: boolean;
}

export interface Item {
  id: string;
  /** Prop-id fra biblioteket, f.eks. "sofa", "plant", "bookshelf". */
  prop: string;
  /** Senter av fotavtrykket i plan. (Ikke nødvendig når `mount` er satt.) */
  at?: Vec2;
  /** Front-retning. Se toppen av filen. */
  facing?: "down" | "up" | "left" | "right" | number;
  /** Høyde over gulv (m), f.eks. vegghylle eller taklampe-feste. */
  elevation?: number;
  /**
   * Monter på vegg i stedet for `at`/`facing`: propens bakside legges flatt mot veggen.
   * Eks: `mount: { wall: "iv-2", at: 1.4, center: 1.5, room: "stue" }`.
   */
  mount?: WallMount;
  /** Parametre til propen (størrelse, stil, materialer). */
  params?: Record<string, unknown>;
  label?: string;
  /** Skaler hele propen (uniform). Bruk heller params for størrelse. */
  scale?: number;
}

export interface WallMount {
  /** Vegg-id på samme etasje. */
  wall: string;
  /** Avstand (m) fra veggens `from` til midten av objektet. */
  at: number;
  /** Høyde (m) til MIDTEN av objektet (malerier: ~1.45–1.6). */
  center?: number;
  /** Høyde (m) til UNDERKANT av objektet. Brukes hvis `center` ikke er satt. */
  height?: number;
  /** Hvilket rom objektet skal henge i (velger veggside). Alternativ: `side`. */
  room?: string;
  side?: "left" | "right";
  /** Avstand ut fra veggflaten (m). */
  offset?: number;
}

export interface Railing {
  id: string;
  path: Vec2[];
  height?: number; // 1.1
  style?: "glass" | "bars" | "solid" | "cable" | "planter";
  material?: MaterialRef;
}

export interface Site {
  /** Bakke-materiale rundt boligen. */
  ground?: MaterialRef;
  /** Størrelse på bakken (m). */
  groundSize?: number;
  /** Høyde på bakken relativt til nivå 0 (for leiligheter i høyden: f.eks. -12). */
  groundElevation?: number;
  /** Bakkesoner: park, plen, bakgård, vann, torg. */
  zones?: SiteZone[];
  /** Gater, gangveier og stier. */
  roads?: SiteRoad[];
  /** Naboer som kaster skygge. */
  buildings?: ContextBuilding[];
  trees?: ContextTree[];
  /** Fasade-volum som boligen ligger i (leilighet i blokk). */
  hostBuilding?: { polygon: Vec2[]; bottom: number; top: number; material?: MaterialRef };
}

export interface SiteZone {
  id?: string;
  polygon: Vec2[];
  material: MaterialRef;
  /** Ekstra løft over bakken (m) for å styre lagrekkefølge. */
  elevation?: number;
}

export interface SiteRoad {
  id?: string;
  path: Vec2[];
  width: number;
  material?: MaterialRef;
}

export interface ContextBuilding {
  id?: string;
  polygon: Vec2[];
  height: number;
  base?: number;
  material?: MaterialRef;
  roof?: "flat" | "gable";
  label?: string;
}

export interface ContextTree {
  at: Vec2;
  height: number;
  crown?: number;
  species?: "birch" | "pine" | "spruce" | "maple" | "oak";
}

export interface Viewpoint {
  id: string;
  name: string;
  level: string;
  at: Vec2;
  /** Blikkretning i plan, grader mot klokka fra "ned". Samme konvensjon som facing. */
  look?: number | "down" | "up" | "left" | "right";
  pitch?: number;
}

export interface DesignNote {
  id: string;
  level?: string;
  at: Vec2;
  height?: number;
  text: string;
}

// ─── Annotasjoner (lagres fra appen i homes/<id>/annotations.json) ─────────────

export interface Annotation {
  id: string;
  version: string;
  target: TargetRef;
  /** Punkt i verdensrom (x, høyde, z-plan = -y). */
  point: Vec3;
  text: string;
  status: "open" | "done";
  createdAt: string;
  resolvedNote?: string;
}

export type TargetKind = "wall" | "opening" | "room" | "item" | "railing" | "ground" | "note";

export interface TargetRef {
  kind: TargetKind;
  level?: string;
  id: string;
  /** For åpninger: veggen de sitter i. */
  parent?: string;
}
