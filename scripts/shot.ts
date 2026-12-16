/**
 * Skjermbilde av appen (headless Chromium) – slik at AI-agenter kan SE resultatet.
 *
 *   pnpm shot latest                                       → gjenskaper siste P-capture til shots/captures/latest-after.png
 *   pnpm shot home=_demo view=orbit                        → shots/_demo-orbit.png
 *   pnpm shot home=_demo view=plan + view=orbit            → flere bilder i én nettleser-oppstart (`+` eller `--`)
 *   pnpm shot home=_demo view=pov cam=3.4,5.2,142,-5,80    → eksakt kameravinkel
 *   pnpm shot home=_demo view=orbit room=stue walls=cut    (fokus på et rom)
 *   pnpm shot view=gallery prop=plant variants=species values=monstera,olive-tree
 *
 * Alle nøkkel=verdi-par blir URL-parametre (home, v, view, level, walls, cam, date, time, room, vp,
 * furniture=0, dims=0, labels=0, chrome=0, q=fast). Ekstra: out=<fil>, size=1600x1000, wait=<ms>.
 * Bruker kjørende dev-server på :5199 hvis den finnes, ellers startes en midlertidig.
 */
import { chromium } from "playwright";
import { createServer } from "vite";
import fs from "node:fs";
import path from "node:path";

const LATEST_JSON = path.resolve(import.meta.dirname, "..", "shots", "captures", "latest.json");
const INHERIT_KEYS = ["home", "v", "date", "time", "q", "chrome", "size", "wait"] as const;

interface ShotJob {
  params: Record<string, string>;
  out: string;
  width: number;
  height: number;
  wait: number;
  before?: string;
}

function parseGroup(tokens: string[]): Record<string, string> {
  const rec: Record<string, string> = {};
  for (const a of tokens) {
    const i = a.indexOf("=");
    if (i < 0) rec[a] = "1";
    else rec[a.slice(0, i)] = a.slice(i + 1);
  }
  return rec;
}

function splitGroups(argv: string[]): string[][] {
  const groups: string[][] = [];
  let cur: string[] = [];
  for (const a of argv) {
    if (a === "+" || a === "--") {
      if (cur.length) groups.push(cur);
      cur = [];
      continue;
    }
    cur.push(a);
  }
  if (cur.length) groups.push(cur);
  return groups.length ? groups : [[]];
}

function expandLatest(raw: Record<string, string>): { params: Record<string, string>; before?: string } {
  if (!("latest" in raw)) return { params: raw };
  if (!fs.existsSync(LATEST_JSON)) {
    console.error("Fant ingen shots/captures/latest.json – trykk P i appen først.");
    process.exit(1);
  }
  const latest = JSON.parse(fs.readFileSync(LATEST_JSON, "utf8")) as {
    shotParams?: Record<string, string>;
    shot?: string;
  };
  const overrides = { ...raw };
  delete overrides.latest;
  const merged = { ...(latest.shotParams ?? {}), ...overrides };
  if (!merged.out) merged.out = "shots/captures/latest-after.png";
  return { params: merged, before: latest.shot ?? "shots/captures/latest.png" };
}

function buildJobs(argv: string[]): ShotJob[] {
  const groups = splitGroups(argv).map(parseGroup);
  const first = groups[0] ?? {};
  const shared: Record<string, string> = {};
  for (const k of INHERIT_KEYS) if (k in first) shared[k] = first[k];

  return groups.map((g, idx) => {
    const base = idx === 0 ? g : { ...shared, ...g };
    const { params: args, before } = expandLatest(base);
    const out =
      args.out ??
      `shots/${[args.home ?? "home", args.view ?? "orbit", args.vp ?? args.room ?? args.cat ?? args.prop ?? "", idx > 0 ? String(idx + 1) : ""].filter(Boolean).join("-")}.png`;
    const [width, height] = (args.size ?? "1600x1000").split("x").map(Number);
    const wait = Number(args.wait ?? 250);
    for (const k of ["out", "size", "wait"]) delete args[k];
    if (!("chrome" in args) && args.view !== "gallery") args.chrome = "1";
    if (!("q" in args)) args.q = "ultra";
    return { params: args, out, width, height, wait, before };
  });
}

async function serverUrl(): Promise<{ url: string; close?: () => Promise<void> }> {
  try {
    const r = await fetch("http://localhost:5199/", { signal: AbortSignal.timeout(800) });
    if (r.ok) return { url: "http://localhost:5199" };
  } catch {
    /* ikke kjørende */
  }
  const server = await createServer({ server: { port: 5299, strictPort: false }, logLevel: "error" });
  await server.listen();
  const addr = server.resolvedUrls?.local[0] ?? "http://localhost:5299/";
  return { url: addr.replace(/\/$/, ""), close: () => server.close() };
}

const jobs = buildJobs(process.argv.slice(2));
const { url, close } = await serverUrl();
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: jobs[0].width, height: jobs[0].height }, deviceScaleFactor: 1 });
const errors: string[] = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") errors.push(`[${m.type()}] ${m.text()}`);
});
page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));

let curW = jobs[0].width;
let curH = jobs[0].height;
for (const job of jobs) {
  if (job.width !== curW || job.height !== curH) {
    await page.setViewportSize({ width: job.width, height: job.height });
    curW = job.width;
    curH = job.height;
  }
  const query = new URLSearchParams(job.params).toString();
  await page.goto(`${url}/?${query}`, { waitUntil: "load" });
  try {
    await page.waitForFunction(() => window.__boligdesignReady === true, null, { timeout: 60000 });
  } catch {
    errors.push(`[timeout] scenen ble ikke klar innen 60 s (${job.out})`);
  }
  if (job.wait > 0) await page.waitForTimeout(job.wait);
  fs.mkdirSync(path.dirname(path.resolve(job.out)), { recursive: true });
  await page.screenshot({ path: job.out });
  console.log(job.before ? `📸 ${job.out} (før: ${job.before})` : `📸 ${job.out}`);
}

await browser.close();
await close?.();
const relevant = errors.filter(
  (e) => !/GPU stall|ReadPixels|WebGL: INVALID|THREE\.WebGLRenderer: Context Lost|THREE\.Clock: This module has been deprecated/.test(e),
);
if (relevant.length) console.log(relevant.slice(0, 20).join("\n"));
