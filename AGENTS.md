# Boligdesign – instruksjoner for AI-agenter (Claude Code, Codex, Gemini)

Boligdesign er en 3D-app for å designe boliger **via chat**. Brukeren beskriver hva hen vil ha; du redigerer
TypeScript-filer under `homes/`; appen (Vite + React Three Fiber) oppdaterer scenen umiddelbart med HMR.
Appen har bevisst ingen avanserte redigeringsverktøy – **du er redigeringsverktøyet**.

## Rask iterasjon (fra `P`-utklipp)

Når brukeren trykker `P` i appen og limer inn et utklipp som:
```text
[Boligdesign shot=.../shots/captures/...png file=homes/_demo/versions/v1.ts home=_demo v=v1 view=pov level=1 room=stue sun=2026-12-15T14:00]
[Kontekst cam=3.42,5.18,142.0,-5.0,80.0 sel=item:sofa(prop=sofa,at=2.4,2.2) center=wall:iv-stue@3.1,4.2,h=1.25 verify="pnpm check _demo v1 && pnpm shot latest"]
```
Følg denne korte loopen:
1. **Les bildet (`shot=...`) og versjonsfila (`file=...`)** direkte — ikke let etter andre filer. (`shots/captures/latest.json` har også full kontekst.)
2. **Gjør endringen** i versjonsfila. Bruk `pnpm props <id>` / `pnpm materials <søk>` kun hvis du mangler et konkret navn/parameter.
3. **Verifiser med én kommando:** kjør `verify`-kommandoen (`pnpm check <home> <v> && pnpm shot latest`). Den gjenskaper **eksakt samme kameravinkel** til `shots/captures/latest-after.png`.
4. **Les `shots/captures/latest-after.png`**, sammenlign med `shot=...`, og svar kort.

## Arbeidsflyt (generell)

1. **Les konteksten.** Finn riktig bolig og versjon (`homes/<id>/versions/vN.ts`). Les `homes/<id>/annotations.json`
   eller kjør `pnpm check <id>` – den lister **åpne annotasjoner** brukeren har lagt igjen i appen.
2. **Gjør endringen** i versjonsfila. Bruk `pnpm props` / `pnpm props <id>` for props og parametre,
   `pnpm materials [søk]` for materialer og maling.
3. **Valider:** `pnpm check <id> <versjon>` (typesjekk + modellvalidering). Fiks alle feil.
4. **Se på resultatet:** `pnpm shot home=<id> v=<versjon> view=orbit` (og `view=plan` / `view=pov vp=<viewpoint>`).
   Les PNG-en (shots/…) og vurder den kritisk: proporsjoner, kollisjoner, stil. Iterer til det ser riktig ut.
5. **Svar kort:** hva som er endret, og hvilken visning brukeren bør se på. Annotasjoner du har løst: sett
   `status: "done"` og `resolvedNote` i `annotations.json`.

Dev-server: `pnpm dev` (http://localhost:5199). `pnpm shot` bruker den hvis den kjører, ellers starter den en selv.

### Versjoner

- **Små justeringer** («flytt sofaen», «mørkere vegg») → rediger gjeldende (siste) versjon.
- **Alternativer eller større grep** («prøv kjøkkenet mot vest», «ny versjon med …») → `pnpm new-version <id> <fra> <til> "Navn"`,
  rediger så den nye fila og oppdater `notes` med hva som er annerledes.
- **Ny bolig** → `pnpm new-home <id> "Navn"`. Id-er: små bokstaver, tall, bindestrek.
- **Dele / importere bolig** → `pnpm export-home <id> [utfil.bolig]` (pakker versjoner, egne props, delte moduler, `site.ts` og `assets/` uten annotasjoner) og `pnpm import-home <fil.bolig> [ny-id] [--force]` (også tilgjengelig i boligmenyen og via dra-og-slipp i appen).
- Brukeren kan bytte bolig og versjon i menyen. Ikke slett versjoner uten at brukeren ber om det.

## Datamodell (src/model/types.ts er fasiten)

**Koordinater:** meter. Plan: `x` → høyre, `y` → opp på tegningen. `northAngle` = kompassretning tegningens
«opp» peker mot (0 = nord). Sola beregnes for Oslo (`location` kan overstyres) med valgt dato/klokkeslett.

```ts
export default defineVersion({
  name: "Første utkast", notes: "…", createdAt: "2026-12-14",
  home: {
    northAngle: 0,
    defaults: { exteriorWallThickness: 0.3, wallThickness: 0.12, wallHeight: 2.6, slabThickness: 0.3,
                facadeMaterial: "cladding-natural", floorMaterial: "oak-planks",
                wallFinish: { paint: "paint-egg-white", skirting: { height: 0.08, material: "trim-white" } } },
    site: { ground: "grass", buildings: [...], trees: [...], hostBuilding?: {...}, groundElevation?: -12 },
    levels: [{ id: "1", name: "Hovedetasje", elevation: 0, height: 2.6,
               rooms: [...], walls: [...], items: [...], railings: [...], voids: [...] }],
    viewpoints: [{ id, name, level, at: [x, y], look: "down" | grader }],
  },
});
```

- **Rom** (`rooms`): `polygon` (bruk `rect(x, y, w, h)`), `floor`, `ceiling` (materiale eller `false` = åpent/dobbel høyde),
  `ceilingHeight`, `outdoor: true` (balkong/terrasse), `walls` (veggfinish for rommet), `wallMaterial` (kortform for maling).
  Rom styrer gulv, tak, arealer og hvilken side av en vegg som er inne/ute.
- **Oppgitte arealer** fra målsatt tegning eller salgsoppgave kan legges inn i `home.braI` og `room.reportedArea`.
  Oppdater eller fjern oppgitte arealer ved ombygging. Inspektøren viser også beregnet gulvflate.
- **Vegger** (`walls`): enkeltsegmenter `from` → `to`. Bruk `chain("yv", punkter, { closed: true, align: "outer", thickness: 0.3, openings: { 0: [...] } })`
  for yttervegger — `align: "outer"` skyver ytterveggen utover med `thickness / 2` så innsiden flukter med rompolygonene og fullt BRA-i / gulvareal beholdes (åpningenes `at` måles fortsatt fra innside-hjørnet). Tykkelse autodetekteres (ytter/inner) men kan settes. Hjørner skjøtes automatisk.
  «Venstre» side = venstre når du går fra `from` til `to`.
- **Åpninger** (`openings` i en vegg): `type`: `window | door | slidingDoor | doubleDoor | pocketDoor | opening | glassWall`.
  `at` = avstand fra veggens `from` til **midten** av åpningen. `width`, `height`, `sill` (brystning), `divisions: [kol, rader]`,
  `frame`, `leaf`, `doorStyle: flush | panel | glass | ribbed`, `hinge`, `swing`, `openAngle`.
- **Rekkverk** (`railings`): `path`, `height` (1.1), `style: glass | bars | solid | cable | planter`.
- **Hull i dekke** (`voids`): polygoner (trappeåpning, dobbel takhøyde) – fjerner gulv her og tak i etasjen under.
- **Etasjer:** `elevation` = gulvhøyde. Normalt `elevation(n+1) = elevation(n) + height + slabThickness`.
  Takterrasse = eget nivå med `outdoor`-rom og rekkverk; `roof: false` hvis nivået ikke skal ha tak.
- **Trapper:** prop `stairs` (parametre `rise`, `going`, `width`, `type`). Man går opp fra fronten (+z) mot baksiden.
  Lag `voids` i etasjen over der trappa kommer opp, og sørg for repos på toppen. I «Inne» kan man gå opp/ned trappa –
  etasjen byttes automatisk. Sjekk at trappa ikke blokkerer dører/åpninger.

### Leilighet i bygård (`home.building`)

Det meste vi lager er leiligheter. Sett `building` så rendres bygården rundt boligen (etasjer under/over, naboleiligheter,
fasade med vinduer) og kaster riktig skygge, og etasjevelgeren viser hele bygget med dine etasjer markert:

```ts
building: { floors: 6, unitFloor: 4, floorHeight: 3.0, margin: [venstre, høyre, foran, bak], facade: "facade-apartment-brick", name: "Bygården" }
```

Svalgang (yttergang), heis og trappetårn:

```ts
building: { …, gallery: { side: "up", depth: 1.8, railing: "bars" }, elevator: { at: 14.5, style: "glass" }, stairTower: { at: -7 } }
```

`side` = hvilken side av bygget på tegningen (up = +y). `at` = posisjon langs svalgangen (plan-x for up/down).
Inngangsdøra til leiligheten bør ligge i ytterveggen mot svalgangen. Svalgangen er gåbar i «Inne».

Boligens `elevation: 0` = gulvet i `unitFloor`. Bakken legges automatisk på riktig høyde. Gi etasjene navn som «4. etasje».
`margin` = hvor langt bygget fortsetter forbi leiligheten (0 på siden der leiligheten har fasade). Gi gjerne
`defaults.facadeMaterial` en farge som matcher bygget. Naboer over gata: `site.buildings`.

### Møbler og objekter (`items`)

```ts
{ id: "sofa", prop: "sofa", at: [2.4, 2.2], facing: "right", params: { width: 2.6, chaise: "left", fabric: "boucle-sand" } }
{ id: "maleri", prop: "art", mount: { wall: "iv-stue", at: 2.2, center: 1.5, room: "stue" }, params: { width: 1.2, height: 0.9 } }
{ id: "pendel", prop: "pendant", at: [3, 6], elevation: 2.6 }   // takmontert: elevation = takhøyde
```

- `at` = senter av fotavtrykket. `facing` = retningen **fronten** peker: `down | up | left | right` eller grader
  mot klokka fra «ned» (90 = høyre, 180 = opp, 270 = venstre). Sofa med `facing: "right"` ser mot høyre.
- **Inntil vegg / veggmontering** (`mount`): legger propens bakkant flatt mot veggflaten (bruker propens faktiske mål,
  så det fungerer for alle props). `wall`, `at` (langs veggen, til midten), `center` (senterhøyde – malerier ~1.45–1.6)
  eller `height` (underkant, `0` for gulvstående), `room` (hvilken side), `offset` (luft mot veggen).
  **Bruk `mount` for alt som skal stå inntil en vegg**: seng (hodeenden), sofa, skap, bokhylle, garderobe, kjøkkenrekke,
  servant, toalett, malerier, speil, TV, vegglamper. Bruk `at` bare for frittstående ting (spisebord, sofabord, planter).
- `elevation` = høyde over gulvet. `scale` = uniform skalering (bruk heller params).
- **Alltid sjekk parametrene** med `pnpm props <id>` – ukjente parametre gir advarsel i `pnpm check`.

### Veggfinish – maling, panel, fliser, tapet, lister

`WallFinish = { paint, lower?: { material, height, style: flat|panel|boards|fluted, rail }, skirting?, cornice? }`.
Arves og overstyres felt for felt: `defaults.wallFinish` → `room.walls` → `wall.finish` → `wall.finishes[romId]` →
`wall.leftFinish/rightFinish`. **Hvert rom har sine egne veggflater:** en vegg som grenser mot flere rom (f.eks. en lang
yttervegg langs soverom og bad) får automatisk riktig finish per rom langs veggen.

- Hele rommet grønt: `rooms: [{ id: "stue", walls: { paint: "paint-sage" } }]`
- Aksentvegg kun mot stua: `{ id: "iv-stue", …, finishes: { stue: { paint: "paint-forest" } } }`
- Brystpanel: `walls: { paint: "paint-dusty-blue", lower: { material: "beadboard-white", height: 1.05, style: "boards" } }`
- Fliser til 1,3 m på bad: `walls: { paint: "paint-chalk-white", lower: { material: "tiles-green-zellige", height: 1.3, rail: false } }`
- Tapet: `paint: "wallpaper-leaves"` · Kalkmaling: `paint: "limewash-clay"` · Taklist: `cornice: { height: 0.1 }`
- Fasaden styres av `defaults.facadeMaterial` (eller `left`/`right` på en vegg for unntak).

### Gulv og fliser (type, størrelse, form, legging)

Bruk hjelperne fra `src/model/define.ts` – de gir et materiale som kan brukes som `floor`, `walls.paint`,
`walls.lower.material` eller hvor som helst ellers:

```ts
floor: parquet({ wood: "oak", size: [0.6, 0.1], layout: "herringbone" })        // fiskebein
floor: parquet({ wood: "oak-white", size: [2.2, 0.22], layout: "third" })       // brede planker, ⅓-forskjøvet
floor: parquet({ wood: "walnut", size: [0.6, 0.12], layout: "chevron" })        // fransk fiskebein
floor: tiles({ size: [0.6, 0.3], layout: "running", color: "#d9d2c4", look: "stone", grout: 0.003, groutColor: "#a59c8c" })
floor: tiles({ size: 0.2, shape: "hex", color: "#e8e4dc" })                      // sekskant
floor: tiles({ size: 0.6, layout: "diagonal" })                                  // diagonal
floor: tiles({ size: 0.4, colors: ["#efe9df", "#2b2b2b"], mix: "checker" })     // sjakkmønster
floor: mosaic({ size: 0.025, shape: "penny", colors: ["#fff", "#e6e1d8"] })      // mosaikk
lower: { material: tiles({ size: [0.3, 0.075], layout: "running", look: "zellige", color: "#4f7a64" }), height: 1.3 }
```

- `size`: [lengde, bredde] i meter (tall = kvadrat/diameter). `layout`: `grid | running | third | herringbone | chevron | basketweave | diagonal`.
- `shape`: `rect | hex | penny`. `look`: `ceramic | zellige | stone | marble | terrazzo | wood | matte`. `grout`/`groutColor`, `variation`, `rotation`.
- `parquet({ wood })`: `oak, oak-light, oak-white, oak-smoked, walnut, ash, pine, teak, black-oak` (eller egen `color`).
- Teppegulv/betong o.l.: navngitte materialer (`carpet-beige`, `microcement`, `concrete-floor`, `terrazzo`).

### Lamper og lys

Lamper er props med ekte lyskilder som tennes når det er mørkt (eller via lampe-knappen). Viktige:
- `ceiling-spot` – downlights/spotter med lyskjegle: `style: recessed | surface | gimbal | track`, `cols`/`rows`/`spacing`
  (et helt rutenett i én item), `beam` (grader), `tilt` (vinkle mot vegg/kunst), `kelvin`, `intensity`. Plasser med `elevation` = takhøyde.
- `pendant` (globe, dome, cone, cluster, paper-lantern, linear – `elevation` = takhøyde, `drop` = lengde),
  `floor-lamp`, `table-lamp`, `wall-sconce` (veggmontert med `mount`), `string-lights`.
- I egne props: `light({ at, intensity, kelvin, spot: true, angle, penumbra, aim })`. `intensity` 1 ≈ 800 lumen.
- Sjekk lyssettingen med et kveldsbilde: `pnpm shot … view=pov vp=… time=21:00 date=2026-12-14`.

### Materialer

`MaterialRef` = navn (`"oak"`, `"paint-sage"`), `"#hex"`, eller inline `{ base: "oak", color: "#b58a5a", roughness: 0.4 }`.
Teksturer er prosedyriske (`texture: planks | herringbone | tiles | zellige | marble | terrazzo | …`, `textureScale` = meter per flis).
**Egne bilder:** legg filen i `homes/<id>/assets/` og bruk `{ image: "/homes/<id>/assets/fil.jpg" }` – f.eks.
`params: { image: "/homes/<id>/assets/maleri.jpg" }` på `art`/`poster`/`photo-frame`, som teppe, eller som tapet
(legg til `textureScale: 0.6` for sømløs gjentagelse i stedet for strekk over hele flaten).
Nye navngitte materialer: `src/materials/library.ts` (generelt) eller `src/materials/paints.ts` (maling/belegg).

### Props – lage nye

Props er parametriske og gjenbrukbare. Finnes ikke det brukeren vil ha, **lag en ny prop**:
- Bolig-spesifikk: `homes/<id>/props.ts` → `export default [defineProp({...})]` (overstyrer globale med samme id).
- Gjenbrukbar: `src/props/library/<kategori>.ts`.
- **Ekstern 3D-modell (`.glb`/`.gltf`):** legg filen i `homes/<id>/assets/` og bruk `prop: "model"` med `params: { src: "/homes/<id>/assets/stol.glb", height: 0.85 }` (sentreres på gulvet og skaleres automatisk; bruk `rotY` i grader hvis fronten ikke peker `+z`).
- API: `src/props/engine.ts` – `box`, `cyl`, `sphere`, `lathe`, `extrude`, `tube`, `plane`, `leaf`, `group`, `light`, `rep`, `seeded`.
  Lokalt rom: x = bredde, y = opp, z = mot fronten. Origo = senter av fotavtrykket på gulvet.
  **Veggmonterte props:** origo nederst i midten, bakside på z = 0.
- Gi alltid `docs` til parametrene (norsk) og materialslots som parametre (`fabric`, `top`, `frame` …).
- Se resultatet: `pnpm shot view=gallery prop=<id>` eller varianter:
  `pnpm shot view=gallery prop=plant variants=species values=monstera,olive-tree,snake-plant`.

### Boligsøk og nabolagskart (`src/search/`)

- **Boligsøk:** lager direkte søkelenker til FINN og hjem.no ut fra boligen (Oslo-bydeler, areal, totalpris/prisant., felleskostnader, soverom, boligtype, etasje, fasiliteter). Vi åpner bare søk i brukerens nettleser; **ingen automatisk innhenting av annonser**. Romtype utledes fra romnavn; sett `kind` på rom hvis navnet er tvetydig.
- **Nabolagskart (`K` / «Kart»):** vises automatisk kun når `home.location` er satt. Viser Kartverket/flyfoto + nærliggende hotspots (dagligvare, kollektiv, kafé, park, skole/barnehage, apotek).
- **Ekte 3D-nabolag (`pnpm site <id>`):** henter ekte nabobygg, gater, parker og trær fra OpenStreetMap rundt `home.location` og skriver `homes/<id>/site.ts` (flettes automatisk inn i alle versjoner av boligen).

### Annotasjoner (notater fra appen)

Brukeren klikker et element i appen og skriver et notat → lagres i `homes/<id>/annotations.json`:
`{ id, version, target: { kind, level, id, parent? }, point, text, status: "open" | "done", resolvedNote? }`.
Når du har gjort det notatet ber om: sett `status: "done"` og en kort `resolvedNote`. Appen oppdaterer seg selv.
Brukeren kan også lime inn en referanse fra appen, f.eks. `[Boligdesign bolig=_demo versjon=v1 etasje=1 item=sofa prop=sofa]`.

## Skjermbilder (`pnpm shot`)

| Hva | Kommando |
| --- | --- |
| Gjenskap siste `P`-bilde | `pnpm shot latest` (lagrer `shots/captures/latest-after.png`, eksakt samme kamera) |
| Flere vinkler i ett kall | `pnpm shot home=<id> v=<v> view=plan + view=orbit + view=pov vp=<id>` (`+` deler én Chromium) |
| Eksakt kameraposisjon | `pnpm shot home=<id> v=<v> view=pov cam=x,y,look,pitch,fov` (eller `view=orbit cam=px,py,pz,tx,ty,tz` / `view=plan cam=x,y,zoom`) |
| 3D skrått | `pnpm shot home=<id> v=<v> view=orbit` |
| Fokus på rom | `pnpm shot home=<id> view=orbit room=<romId> walls=cut` |
| Plan med mål | `pnpm shot home=<id> view=plan level=<etasje>` |
| Fasade/eksteriør | `pnpm shot home=<id> view=orbit level=all` |
| Innvendig POV | `pnpm shot home=<id> view=pov vp=<viewpointId>` (legg til viewpoints for viktige blikk) |
| Prop-sjekk | `pnpm shot view=gallery prop=<id>` (katalog finnes bare for skjermbilder, ikke i UI-et) |
| Sollys | legg til `date=2026-12-21 time=13:00` |
| Raskere / uten UI | `q=fast` · `chrome=0` · `size=1920x1080` · `out=shots/x.png` |

Konsoll-feil fra siden skrives ut etter bildet – les dem.

## Konvensjoner

- All brukerrettet tekst på norsk (romnavn, prop-navn, docs). Id-er i kebab-case.
- Ikke nest ternary-uttrykk. Ikke lag tester. Hold filene ryddige – versjonsfila er brukerens «tegning».
- Ikke gjett mål når brukeren har oppgitt dem; spør hvis noe vesentlig er uklart (f.eks. himmelretning eller etasjehøyde),
  ellers velg fornuftige standarder og si hva du antok.
- Typiske mål: takhøyde 2,4–2,7 m, dør 0,9 × 2,1, vindusbrystning 0,8 (0,4 for lave/franske vinduer), kjøkkenbenk 0,9 høy / 0,62 dyp,
  gangsone ≥ 0,9 m, avstand sofa–sofabord ~0,45 m, spisebord 0,75 høyt (~0,6 m bredde per person), seng 1,8 × 2,0.
- Arkitektur-kode: `src/scene/architecture.ts`. Visninger: `src/scene/*`. UI: `src/ui/*`.
