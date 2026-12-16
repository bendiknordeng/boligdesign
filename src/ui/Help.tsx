import { useEffect, useRef } from "react";
import { useApp } from "../state/store";

const KEYS: [string, string][] = [
  ["⌘ + dra", "Flytt tegningen eller gå rundt inne."],
  ["⌥ + dra", "Roter og vipp i 3D eller se rundt inne."],
  ["⌘ + hjul", "Zoom i alle visninger."],
  ["⌥ + hjul", "Drei kameraet. Hold også Shift for å vippe."],
  ["1 / 2 / 3", "Plan · 3D · Inne"],
  [", / .", "Forrige / neste bolig"],
  ["B (så 1–9)", "Åpne boligmeny og hopp direkte til bolig"],
  ["K", "Åpne nabolagskart med butikker og kollektiv (når adresse finnes)"],
  ["H", "Skjul / vis grensesnittet (Esc viser det også)"],
  ["Piltaster", "Vipp og snu kameraet (plan: panorer)"],
  ["V", "Vegger: hele → kuttet → ingen"],
  ["M · F · L · N", "Mål · Møbler · Romnavn · Notater"],
  ["I · R", "Måloversikt (alle rom og møbler) · Målebånd (klikk to punkt)"],
  ["Mellomrom", "Spill av solens gang"],
  ["[ / ]", "Tid −/+ 15 min"],
  ["P", "Lagre bilde + kopier kontekst til chat (Shift+P: kun bilde)"],
  ["Esc", "Fjern valg"],
  ["+ / − / 0", "Zoom inn · zoom ut · tilpass utsnitt"],
  ["Plan", "Dra for å flytte tegningen."],
  ["3D", "Dra for å rotere. Høyre- eller midtknapp flytter. Dobbeltklikk for å gå nærmere."],
  ["Inne", "Dra for å se rundt. Gå med høyre museknapp, WASD eller dobbeltklikk på gulvet."],
];

export function Help() {
  const trackpad = useApp((s) => s.trackpad);
  const open = useApp((s) => s.helpOpen);
  const set = useApp((s) => s.set);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={dialog} className="help-backdrop" aria-label="Hjelp" onCancel={() => set({ helpOpen: false })} onClick={() => set({ helpOpen: false })}>
      <div className="help" onClick={(e) => e.stopPropagation()}>
        <h2>Navigasjon og snarveier</h2>
        <div className="input-mode" role="group" aria-label="Navigasjon">
          <button aria-pressed={!trackpad} onClick={() => set({ trackpad: false })}>Mus</button>
          <button aria-pressed={trackpad} onClick={() => set({ trackpad: true })}>Styreflate</button>
        </div>
        <p>{trackpad
          ? "Flytt med to fingre og knip for å zoome. Hold Shift for å rotere i 3D. Inne ser du rundt med to fingre og går med Shift."
          : "Musehjulet zoomer mot pekeren. Inne går du frem og tilbake med hjulet. Knappene nederst velger hva venstre museknapp gjør."}</p>
        <p>Klikk på et element for å se detaljer, kopiere en referanse til chatten eller skrive et notat.</p>
        <div className="keys">
          {KEYS.map(([k, v]) => (
            <div key={k} className="key-row">
              <kbd>{k}</kbd>
              <span>{v}</span>
            </div>
          ))}
        </div>
        <button className="primary" onClick={() => set({ helpOpen: false })}>
          Lukk
        </button>
      </div>
    </dialog>
  );
}
