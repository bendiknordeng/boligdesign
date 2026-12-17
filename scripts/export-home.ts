/**
 * Eksporter bolig med versjoner, egne props, nabolag og assets til én .bolig-fil.
 * Bruk: `pnpm export-home <id> [utfil.bolig] [--with-annotations]`
 */
import fs from "node:fs";
import path from "node:path";
import { exportHomeBundle } from "./bundle";

const args = process.argv.slice(2);
const includeAnnotations = args.includes("--with-annotations");
const positional = args.filter((a) => !a.startsWith("--"));
const [homeId, outArg] = positional;

const HOMES = path.resolve(import.meta.dirname, "..", "homes");

if (!homeId) {
  const available = fs
    .readdirSync(HOMES, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();
  console.error("Bruk: pnpm export-home <bolig-id> [utfil.bolig] [--with-annotations]");
  if (available.length > 0) console.error(`Tilgjengelige boliger: ${available.join(", ")}`);
  process.exit(1);
}

const outPath = path.resolve(outArg || `${homeId}.bolig`);
const { buffer, manifest } = exportHomeBundle(HOMES, homeId, { includeAnnotations });
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, buffer);

const sizeKb = (buffer.length / 1024).toFixed(buffer.length >= 1024 * 1024 ? 0 : 1);
const sizeLabel = buffer.length >= 1024 * 1024 ? `${(buffer.length / 1024 / 1024).toFixed(2)} MB` : `${sizeKb} kB`;
const parts = [
  `${manifest.versions.length} ${manifest.versions.length === 1 ? "versjon" : "versjoner"}`,
  manifest.hasProps ? "egne props" : null,
  manifest.hasSite ? "nabolag" : null,
  manifest.assetCount > 0 ? `${manifest.assetCount} assets` : null,
  manifest.sharedFrom?.length ? `delte moduler fra ${manifest.sharedFrom.join(", ")}` : null,
].filter(Boolean);

console.log(`✓ Eksporterte ${manifest.name} (${manifest.homeId}) → ${outPath} (${sizeLabel})`);
console.log(`  Innhold: ${parts.join(" · ")}`);
