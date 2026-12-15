import { useEffect, useMemo, useRef } from "react";
import { useSun } from "../scene/Sun";
import { useApp, usePanel } from "../state/store";
import { fmtMinutes, PRESET_DATES, sunAltitude, todayOslo } from "../sun/sun";
import { useActiveHome } from "../scene/useHome";
import { Icon } from "./icons";

const COMPASS = ["nord", "nordøst", "øst", "sørøst", "sør", "sørvest", "vest", "nordvest"];
const compass = (b: number) => COMPASS[Math.round(b / 45) % 8];
const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

const W = 1000;
const H = 56;
const ALT_MIN = -25;
const ALT_MAX = 60;
const yOf = (alt: number) => H - ((Math.max(ALT_MIN, Math.min(ALT_MAX, alt)) - ALT_MIN) / (ALT_MAX - ALT_MIN)) * H;

/** Soltidslinje: solbanekurve for valgt dato, dra for å endre klokkeslett. */
export function Timeline() {
  const s = useApp();
  const { home } = useActiveHome();
  const sun = useSun(home);
  const { open: dateOpen, toggle } = usePanel("date");
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const curve = useMemo(() => {
    const pts: [number, number][] = [];
    for (let m = 0; m <= 1440; m += 10) pts.push([(m / 1440) * W, yOf(sunAltitude(s.date, m, home?.location))]);
    const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
    return { line, area: `${line}L${W},${H}L0,${H}Z` };
  }, [s.date, home?.location]);
  const horizon = yOf(0);

  // Avspilling
  useEffect(() => {
    if (!s.playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      const st = useApp.getState();
      st.set({ minutes: (st.minutes + dt * 60) % 1440 });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.playing]);

  const scrub = (clientX: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const m = Math.round((((clientX - r.left) / r.width) * 1440) / 5) * 5;
    s.set({ minutes: Math.max(0, Math.min(1435, m)), playing: false });
  };

  const [, mm, dd] = s.date.split("-").map(Number);
  const year = s.date.slice(0, 4);
  const x = (s.minutes / 1440) * W;
  const up = sun.altitude > 0;

  return (
    <footer className="timeline">
      <div className="tl-date" data-panel="date">
        <button className="date-trigger" onClick={toggle} aria-expanded={dateOpen} title="Velg dato og klokkeslett">
          {dd}. {MONTHS[mm - 1]}
          <span className="mono dim">{year} <Icon.chevron /></span>
        </button>
        {dateOpen && (
          <div className="popover date-pop">
            <input aria-label="Velg dato" type="date" value={s.date} onChange={(e) => e.target.value && s.set({ date: e.target.value })} />
            <input type="time" aria-label="Klokkeslett" value={fmtMinutes(s.minutes)} onChange={(e) => {
              if (e.target.value) s.set({ minutes: e.target.valueAsNumber / 60000, playing: false });
            }} />
            <div className="eyebrow">Hurtigvalg</div>
            {PRESET_DATES.map((p) => (
              <button key={p.md} className={`pop-row ${s.date.endsWith(p.md) ? "on" : ""}`} onClick={() => s.set({ date: `${year}-${p.md}`, panel: null })}>
                <span>{p.label}</span>
                <span className="mono dim">
                  {Number(p.md.slice(3))}.{Number(p.md.slice(0, 2))}.
                </span>
              </button>
            ))}
            <button className="pop-row" onClick={() => s.set({ date: todayOslo(), panel: null })}>
              <span>I dag</span>
            </button>
          </div>
        )}
      </div>

      <button className="tl-play" onClick={() => s.set({ playing: !s.playing })} aria-label={s.playing ? "Pause" : "Spill av dagen"}>
        {s.playing ? <Icon.pause /> : <Icon.play />}
      </button>

      <div className="tl-track">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            scrub(e.clientX);
          }}
          onPointerMove={(e) => dragging.current && scrub(e.clientX)}
          onLostPointerCapture={() => (dragging.current = false)}
        >
          <defs>
            <linearGradient id="sunfill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--sun)" stopOpacity="0.35" />
              <stop offset="1" stopColor="var(--sun)" stopOpacity="0.02" />
            </linearGradient>
            <clipPath id="above">
              <rect x="0" y="0" width={W} height={horizon} />
            </clipPath>
          </defs>
          <rect x="0" y={horizon} width={W} height={H - horizon} className="tl-night" />
          <path d={curve.area} fill="url(#sunfill)" clipPath="url(#above)" />
          <path d={curve.line} className="tl-curve" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2={W} y1={horizon} y2={horizon} className="tl-horizon" vectorEffect="non-scaling-stroke" />
          {[3, 6, 9, 12, 15, 18, 21].map((h) => (
            <line key={h} x1={(h / 24) * W} x2={(h / 24) * W} y1={H - 5} y2={H} className="tl-tick" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={x} x2={x} y1="0" y2={H} className="tl-now" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="tl-sun" style={{ left: `${(s.minutes / 1440) * 100}%`, top: `${(yOf(sun.altitude) / H) * 100}%` }} data-up={up} />
        <div className="tl-hours mono">
          {[0, 6, 12, 18, 24].map((h) => (
            <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
      </div>

      <div className="tl-readout">
        <div className="tl-time">{fmtMinutes(s.minutes)}</div>
        <div className="mono dim tl-meta">
          {up ? `${sun.altitude.toFixed(0)}° fra ${compass(sun.bearing)}` : "sola er nede"}
          <br />↑ {sun.sunrise !== null ? fmtMinutes(sun.sunrise) : "—"} ↓ {sun.sunset !== null ? fmtMinutes(sun.sunset) : "—"}
        </div>
      </div>
    </footer>
  );
}
