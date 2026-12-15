/**
 * Ny versjon som kopi av en eksisterende: `pnpm new-version <bolig> <fra> <til> ["Navn"]`
 * Eks: pnpm new-version _demo v1 v2 "Større kjøkken"
 */
import fs from "node:fs";
import path from "node:path";

const [home, from, to, ...nameParts] = process.argv.slice(2);
if (!home || !from || !to) {
  console.error('Bruk: pnpm new-version <bolig> <fra> <til> ["Navn"]');
  process.exit(1);
}
const dir = path.resolve(import.meta.dirname, "..", "homes", home, "versions");
const src = path.join(dir, `${from}.ts`);
const dst = path.join(dir, `${to}.ts`);
if (!fs.existsSync(src)) throw new Error(`Finner ikke ${src}`);
if (fs.existsSync(dst)) throw new Error(`${dst} finnes allerede`);
let s = fs.readFileSync(src, "utf8");
const today = new Date().toISOString().slice(0, 10);
const name = nameParts.join(" ") || `Kopi av ${from}`;
s = s.replace(/(defineVersion\(\{\s*\n\s*name:\s*)"[^"]*"/, `$1${JSON.stringify(name)}`);
s = s.replace(/(\n\s*notes:\s*)"[^"]*"/, `$1${JSON.stringify(`Basert på ${from}.`)}`);
s = s.replace(/(\n\s*createdAt:\s*)"[^"]*"/, `$1"${today}"`);
fs.writeFileSync(dst, s);
console.log(`✓ homes/${home}/versions/${to}.ts (fra ${from})`);
