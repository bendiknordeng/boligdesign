# <img src="public/boligdesign.svg" width="32" alt="" /> Boligdesign

Design boligen din i 3D – via chat. Beskriv boligen til Claude Code, Codex eller Gemini; de redigerer
boligfilene og appen oppdaterer seg live.

- **Visninger:** planløsning (med/uten vegger, mål og arealer), skrå 3D, fasade, og *Gå inn* (førsteperson, 360°, gå mellom rom)
- **Sol for Oslo:** velg dato og klokkeslett, se skygger og sollys gjennom vinduene (inkl. naboer og trær)
- **Alt er data:** rom, vegger, vinduer, dører, maling/tapet/panel/fliser, møbler, planter, tepper, kunst, uteområder
- **Prop-motor:** parametriske møbler og planter som kan gjenbrukes og lages nye av (sofaer, hyller, kjøkken, …)
- **Versjoner:** flere boliger, flere versjoner per bolig, enkel meny for å bytte
- **Annotasjoner:** klikk på et element, skriv et notat – AI-en leser det og fikser

## Kom i gang

```bash
pnpm install
pnpm dev          # http://localhost:5199
```

Så, i Claude Code / Codex / Gemini i denne mappa: *«Lag en ny bolig: 3-roms leilighet på Grünerløkka, 4. etasje, stue mot vest …»*

## Nyttige kommandoer

| Kommando | Hva |
| --- | --- |
| `pnpm check [bolig] [versjon]` | Typesjekk + validering + åpne annotasjoner |
| `pnpm shot home=… view=orbit\|plan\|pov` | Skjermbilde (headless Chromium) |
| `pnpm props [id]` · `pnpm materials [søk]` | Katalog over props og materialer |
| `pnpm new-home <id> "Navn"` | Ny bolig |
| `pnpm new-version <bolig> <fra> <til> "Navn"` | Ny versjon |
| `pnpm export-home <bolig> [utfil.bolig]` | Pakk bolig med versjoner, egne props, nabolag og assets til delbar `.bolig`-fil |
| `pnpm import-home <fil.bolig> [ny-id] [--force]` | Importer delt `.bolig`-fil inn i `homes/` (kan også dras rett inn i appen) |

Se `AGENTS.md` for datamodell og arbeidsflyt.

## Teknologi

Vite · React 19 · Three.js · React Three Fiber · drei · postprocessing (N8AO) · suncalc · zustand.
Valgt fordi endringer vises på under ett sekund (HMR), økosystemet for 3D på web er modent, og AI-agenter skriver TypeScript svært godt.
