/**
 * Lister props og materialer for AI-agenter.
 *   pnpm props              → alle props (id, navn, kategori)
 *   pnpm props sofa plant   → full parameterliste med dokumentasjon
 *   pnpm materials [søk]    → materialnavn (bibliotek + maling)
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { PropDef } from "../src/props/engine";
import { MATERIALS } from "../src/materials/library";
import { PAINTS } from "../src/materials/paints";

const ROOT = path.resolve(import.meta.dirname, "..");
const [mode, ...rest] = process.argv.slice(2);

if (mode === "materials") {
  const q = rest.join(" ").toLowerCase();
  const all = { ...MATERIALS, ...PAINTS };
  for (const [k, v] of Object.entries(all)) {
    if (q && !k.includes(q)) continue;
    console.log(`${k.padEnd(28)} ${v.color ?? ""} ${v.texture ? `[${v.texture}]` : ""}`);
  }
  process.exit(0);
}

const defs: PropDef[] = [];
for (const f of fs.readdirSync(path.join(ROOT, "src/props/library")).filter((f) => f.endsWith(".ts"))) {
  const m = await import(pathToFileURL(path.join(ROOT, "src/props/library", f)).href);
  defs.push(...((m.default ?? []) as PropDef[]));
}
for (const h of fs.readdirSync(path.join(ROOT, "homes"))) {
  const p = path.join(ROOT, "homes", h, "props.ts");
  if (fs.existsSync(p)) defs.push(...(((await import(pathToFileURL(p).href)).default ?? []) as PropDef[]).map((d) => ({ ...d, name: `${d.name} [${h}]` })));
}
if (!rest.length) {
  const byCat = new Map<string, PropDef[]>();
  for (const d of defs) byCat.set(d.category, [...(byCat.get(d.category) ?? []), d]);
  for (const [c, list] of byCat) {
    console.log(`\n## ${c}`);
    for (const d of list) console.log(`  ${d.id.padEnd(22)} ${d.name}`);
  }
  console.log(`\n${defs.length} props. Detaljer: pnpm props <id> [<id> …]`);
} else {
  for (const id of rest) {
    const d = defs.find((x) => x.id === id);
    if (!d) {
      console.log(`Ukjent prop: ${id}`);
      continue;
    }
    console.log(`\n# ${d.id} – ${d.name} (${d.category})\n${d.description ?? ""}`);
    for (const [k, v] of Object.entries(d.params)) {
      const doc = (d.docs as Record<string, string> | undefined)?.[k];
      console.log(`  ${k.padEnd(18)} = ${JSON.stringify(v).padEnd(22)} ${doc ?? ""}`);
    }
  }
}
