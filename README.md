# <img src="public/boligdesign.svg" width="32" alt="" /> Boligdesign

Design boligen din i 3D – via chat. Beskriv boligen til Claude Code, Codex eller Gemini; de redigerer
boligfilene og appen oppdaterer seg live.

![Boligdesign 3D-visning](docs/screenshots/hero-3d.png)

## Høydepunkter

- **Visninger:** planløsning (med/uten vegger, netto rommål og arealer), skrå 3D, fasade, og *Gå inn* (førsteperson, 360°, HQ/Foto-modus)
- **Sol for Oslo:** velg dato og klokkeslett, se skygger og sollys gjennom vinduene (inkl. OSM-nabobygg og trær)
- **Mål & NS 3940:** eksakte innvendige vegg-til-vegg-mål, beregnet BRA-i, netto gulvareal, innervegger, TBA og fri passasje rundt møbler
- **Alt er data:** rom, vegger, vinduer, dører, maling/tapet/panel/fliser, møbler, planter, tepper, kunst, speil og uteområder
- **Prop-motor:** parametriske møbler og planter som kan gjenbrukes og lages nye av (sofaer, hyller, kjøkken, …)
- **Versjoner & deling:** flere boliger, søkbar boligmeny (`B`) med versjons-undermeny (`→`/`←`), og deling via `.bolig`-filer
- **Annotasjoner:** klikk på et element, skriv et notat – AI-en leser det og fikser

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/pov-living.png" alt="Førsteperson i stua" />
      <br /><sub><b>Gå inn (POV)</b> – 360° førsteperson med ekte sollys og HQ/Foto-modus</sub>
    </td>
    <td width="50%">
      <img src="docs/screenshots/plan.png" alt="Planløsning med netto mål" />
      <br /><sub><b>Planløsning</b> – målsatte rom, dørslag, møbler og skygger</sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/dimensions.png" alt="Mål og areal etter NS 3940" />
      <br /><sub><b>Mål &amp; møbler (NS 3940)</b> – BRA-i, netto gulvareal, vegger og møbeldimensjoner</sub>
    </td>
    <td width="50%">
      <img src="docs/screenshots/pov-rooftop.png" alt="Takterrasse i kveldssol" />
      <br /><sub><b>Solstudie &amp; uteområder</b> – takterrasse og balkong i kveldssol</sub>
    </td>
  </tr>
</table>

## Kom i gang

```bash
pnpm install
pnpm dev          # http://localhost:5199
```

Så, i Claude Code / Codex / Gemini i denne mappa: *«Lag en ny bolig: 3-roms leilighet på Grünerløkka, 4. etasje, stue mot vest …»*

## Nyttige kommandoer

| Kommando | Hva |
| --- | --- |
| `pnpm check [bolig] [versjon]` | Typesjekk + validering (inkl. NS 3940 BRA-i) + åpne annotasjoner |
| `pnpm shot home=… view=orbit\|plan\|pov` | Skjermbilde (headless Chromium) |
| `pnpm site <bolig>` | Hent ekte OSM-nabobygg, veier og trær rundt boligens koordinater |
| `pnpm props [id]` · `pnpm materials [søk]` | Katalog over props og materialer |
| `pnpm new-home <id> "Navn"` | Ny bolig |
| `pnpm new-version <bolig> <fra> <til> "Navn"` | Ny versjon |
| `pnpm export-home <bolig> [utfil.bolig]` | Pakk bolig med versjoner, egne props, nabolag og assets til delbar `.bolig`-fil |
| `pnpm import-home <fil.bolig> [ny-id] [--force]` | Importer delt `.bolig`-fil inn i `homes/` (kan også dras rett inn i appen) |

Se `AGENTS.md` for datamodell og arbeidsflyt.

## Teknologi

Vite · React 19 · Three.js · React Three Fiber · drei · postprocessing (N8AO) · suncalc · zustand.
Valgt fordi endringer vises på under ett sekund (HMR), økosystemet for 3D på web er modent, og AI-agenter skriver TypeScript svært godt.
