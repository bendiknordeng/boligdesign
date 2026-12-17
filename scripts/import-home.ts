/**
 * Importer en delt .bolig-fil inn i homes/<id>/.
 * Bruk: `pnpm import-home <fil.bolig> [ny-id] [--force]`
 */
import fs from "node:fs";
import path from "node:path";
import { importHomeBundle, inspectHomeBundle, suggestUniqueHomeId } from "./bundle";

const args = process.argv.slice(2);
const overwrite = args.includes("--force");
const positional = args.filter((a) => !a.startsWith("--"));
const [fileArg, targetIdArg] = positional;

if (!fileArg) {
  console.error("Bruk: pnpm import-home <fil.bolig> [ny-id] [--force]");
  process.exit(1);
}

const HOMES = path.resolve(import.meta.dirname, "..", "homes");
const filePath = path.resolve(fileArg);
if (!fs.existsSync(filePath)) {
  console.error(`Fant ikke filen: ${filePath}`);
  process.exit(1);
}

const buffer = fs.readFileSync(filePath);
const manifest = inspectHomeBundle(buffer);
const targetId = targetIdArg || manifest.homeId;

if (!overwrite && fs.existsSync(path.join(HOMES, targetId))) {
  const suggested = suggestUniqueHomeId(HOMES, targetId);
  console.error(`Boligen "${targetId}" finnes allerede i homes/.`);
  console.error(`  Importer med nytt navn: pnpm import-home ${fileArg} ${suggested}`);
  console.error(`  Eller overskriv:        pnpm import-home ${fileArg} --force`);
  process.exit(1);
}

const res = importHomeBundle(HOMES, buffer, { targetId, overwrite });
const details = [
  `${res.versions.length} ${res.versions.length === 1 ? "versjon" : "versjoner"} (${res.versions.join(", ")})`,
  res.hasProps ? "egne props" : null,
  res.hasSite ? "nabolag" : null,
  res.assetCount > 0 ? `${res.assetCount} assets` : null,
].filter(Boolean);

console.log(`✓ Importerte ${res.name} → homes/${res.homeId}/`);
if (res.renamedFrom) console.log(`  Omdøpt fra "${res.renamedFrom}" (asset-stier oppdatert automatisk)`);
console.log(`  Innhold: ${details.join(" · ")}`);
console.log(`  Verifiser: pnpm check ${res.homeId}`);
