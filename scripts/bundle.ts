/**
 * Pakking og utpakking av bærbare .bolig-filer (ZIP) for deling av boliger
 * inkludert versjoner, hjem-spesifikke props, nabolag (site.ts) og assets.
 * Ingen eksterne avhengigheter – bruker kun node:zlib og node:fs.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const BUNDLE_FORMAT = "boligdesign-home";
export const BUNDLE_VERSION = 1;
export const HOME_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

const MAX_FILES = 1000;
const MAX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const SKIP_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);
const TEXT_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".svg", ".txt"]);
const CODE_EXTS = new Set([".ts", ".tsx", ".js", ".mjs"]);

export interface HomeBundleManifest {
  format: typeof BUNDLE_FORMAT;
  version: typeof BUNDLE_VERSION;
  homeId: string;
  name: string;
  exportedAt: string;
  versions: string[];
  hasProps: boolean;
  hasSite: boolean;
  assetCount: number;
  sharedFrom?: string[];
}

export interface ExportOptions {
  includeAnnotations?: boolean;
}

export interface ImportOptions {
  targetId?: string;
  overwrite?: boolean;
}

export interface ImportResult {
  homeId: string;
  renamedFrom?: string;
  name: string;
  versions: string[];
  hasProps: boolean;
  hasSite: boolean;
  assetCount: number;
  fileCount: number;
}

// ── Minimal ZIP (Store + Deflate, UTF-8) ────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodeZip(entries: { name: string; data: Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const crc = crc32(entry.data);
    const deflated = zlib.deflateRawSync(entry.data, { level: 6 });
    const useDeflate = deflated.length < entry.data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : entry.data;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function decodeZip(buf: Buffer): Map<string, Buffer> {
  if (buf.length < 22) throw new Error("Ugyldig .bolig-fil (for kort arkiv)");

  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Ugyldig .bolig-fil (mangler ZIP-signatur)");

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > MAX_FILES) throw new Error(`For mange filer i arkivet (maks ${MAX_FILES})`);
  if (cdOffset + cdSize > eocdOffset) throw new Error("Korrupt ZIP-indeks");

  const out = new Map<string, Buffer>();
  let totalBytes = 0;
  let pos = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > cdOffset + cdSize || buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error("Korrupt oppføring i ZIP-indeks");
    }
    const method = buf.readUInt16LE(pos + 10);
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compSize = buf.readUInt32LE(pos + 20);
    const uncompSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const extAttrs = buf.readUInt32LE(pos + 38);
    const localOffset = buf.readUInt32LE(pos + 42);

    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;

    // Avvis symlenker (Unix S_IFLNK = 0120000)
    if (((extAttrs >>> 16) & 0xf000) === 0xa000) {
      throw new Error(`Symlenker er ikke tillatt i .bolig-filer: ${name}`);
    }
    if (name.endsWith("/")) continue;

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Korrupt filoppføring: ${name}`);
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) throw new Error(`Avkuttet fil i arkivet: ${name}`);

    totalBytes += uncompSize;
    if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
      throw new Error(`Pakken er for stor (maks ${Math.round(MAX_UNCOMPRESSED_BYTES / 1024 / 1024)} MB utpakket)`);
    }

    const raw = buf.subarray(dataStart, dataEnd);
    let data: Buffer;
    if (method === 0) {
      data = Buffer.from(raw);
    } else if (method === 8) {
      data = zlib.inflateRawSync(raw, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
    } else {
      throw new Error(`Ustøttet ZIP-komprimering (${method}) for ${name}`);
    }
    if (data.length !== uncompSize || crc32(data) !== expectedCrc) {
      throw new Error(`Sjekksumfeil for ${name}`);
    }
    out.set(name, data);
  }
  return out;
}

// ── Hjelpere for filsti, imports og metadata ────────────────────────────────

function validateRelativeFilePath(rel: string): string {
  if (!rel || rel.includes("\0") || rel.includes("\\") || rel.startsWith("/")) {
    throw new Error(`Ugyldig filsti i pakken: ${rel}`);
  }
  const norm = path.posix.normalize(rel);
  if (norm === "." || norm === ".." || norm.startsWith("../") || norm.startsWith("/")) {
    throw new Error(`Ugyldig relativ filsti i pakken: ${rel}`);
  }
  return norm;
}

function collectFiles(rootDir: string, includeAnnotations: boolean): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  function walk(dir: string, prefix: string) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_NAMES.has(ent.name)) continue;
      if (ent.isSymbolicLink()) continue;
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      if (!includeAnnotations && rel === "annotations.json") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, rel);
      else if (ent.isFile()) files.set(rel, fs.readFileSync(full));
    }
  }
  walk(rootDir, "");
  return files;
}

function extractHomeName(homeTs: string | undefined, fallback: string): string {
  if (!homeTs) return fallback;
  const m = homeTs.match(/\bname\s*:\s*(?:"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)')/);
  if (!m) return fallback;
  const raw = m[1] ?? m[2] ?? fallback;
  return raw.replace(/\\"/g, '"').replace(/\\'/g, "'");
}

function resolveModuleFile(baseDir: string, spec: string): string | null {
  const base = path.resolve(baseDir, spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.json`, path.join(base, "index.ts")];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

const IMPORT_RE = /((?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?|import\s*\(\s*)(['"])([^'"]+)\2/g;

function toRelativeSpecifier(fromFilePosix: string, toFilePosix: string): string {
  let rel = path.posix.relative(path.posix.dirname(fromFilePosix), toFilePosix);
  rel = rel.replace(/\.(ts|tsx)$/, "");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

/**
 * Følger relative imports som krysser til en annen bolig (f.eks. `../obg20/tekstiler`)
 * og legger dem inn under `_shared/<otherHome>/...` slik at pakken blir 100 % selvforsynt.
 */
function bundleCrossHomeDependencies(homesDir: string, homeId: string, files: Map<string, Buffer>): string[] {
  const sharedFrom = new Set<string>();
  const sharedFilesAdded = new Set<string>(); // key: "<otherHome>/<rel>"
  const assetHomesNeeded = new Set<string>();

  const rewriteCode = (relInHome: string, sourceAbsPath: string, source: string, originHomeId: string): string => {
    let text = source;

    // 1) Følg imports som peker ut av hjemmet (til en annen bolig) eller inn i src/ (juster dybde for _shared/)
    text = text.replace(IMPORT_RE, (full, prefix: string, quote: string, spec: string) => {
      if (!spec.startsWith(".")) return full;
      const targetAbs = resolveModuleFile(path.dirname(sourceAbsPath), spec);
      if (!targetAbs) return full;

      const relFromHomes = path.relative(homesDir, targetAbs).split(path.sep).join("/");
      const repoRoot = path.dirname(homesDir);
      const relFromRepo = path.relative(repoRoot, targetAbs).split(path.sep).join("/");

      // Import til repoets src/ – beregn eksakt ny relativ dybde fra filens plassering i eksportert bolig
      if (relFromRepo.startsWith("src/")) {
        const exportedAbsPosix = `homes/${homeId}/${relInHome}`;
        const newSpec = toRelativeSpecifier(exportedAbsPosix, relFromRepo);
        return `${prefix}${quote}${newSpec}${quote}`;
      }

      // Import til en fil i en annen bolig under homes/<otherHome>/...
      if (!relFromHomes.startsWith("../") && !relFromHomes.startsWith("/")) {
        const slash = relFromHomes.indexOf("/");
        if (slash > 0) {
          const targetHome = relFromHomes.slice(0, slash);
          const targetRel = relFromHomes.slice(slash + 1);
          if (targetHome !== homeId) {
            sharedFrom.add(targetHome);
            const destRel = `_shared/${targetHome}/${targetRel}`;
            queueSharedFile(targetHome, targetRel, targetAbs);
            const newSpec = toRelativeSpecifier(relInHome, destRel);
            return `${prefix}${quote}${newSpec}${quote}`;
          }
        }
      }

      return full;
    });

    // 2) Hvis delt fil fra annen bolig refererer /homes/<otherHome>/assets/, kopier og skriv om
    if (originHomeId !== homeId) {
      const assetPrefix = `/homes/${originHomeId}/assets/`;
      if (text.includes(assetPrefix)) {
        assetHomesNeeded.add(originHomeId);
        text = text.split(assetPrefix).join(`/homes/${homeId}/assets/_shared/${originHomeId}/`);
      }
    }

    return text;
  };

  const queue: { otherHome: string; rel: string; absPath: string }[] = [];
  function queueSharedFile(otherHome: string, rel: string, absPath: string) {
    const key = `${otherHome}/${rel}`;
    if (sharedFilesAdded.has(key)) return;
    sharedFilesAdded.add(key);
    queue.push({ otherHome, rel, absPath });
  }

  // Skann eksisterende kodefiler i hjemmet først
  for (const [rel, buf] of [...files.entries()]) {
    if (!CODE_EXTS.has(path.posix.extname(rel))) continue;
    const absPath = path.join(homesDir, homeId, rel);
    const updated = rewriteCode(rel, absPath, buf.toString("utf8"), homeId);
    if (updated !== buf.toString("utf8")) {
      files.set(rel, Buffer.from(updated, "utf8"));
    }
  }

  // Prosesser kø av delte moduler fra andre boliger transitivt
  while (queue.length > 0) {
    const item = queue.shift()!;
    const destRel = `_shared/${item.otherHome}/${item.rel}`;
    const raw = fs.readFileSync(item.absPath);
    if (CODE_EXTS.has(path.posix.extname(item.rel))) {
      const updated = rewriteCode(destRel, item.absPath, raw.toString("utf8"), item.otherHome);
      files.set(destRel, Buffer.from(updated, "utf8"));
    } else {
      files.set(destRel, raw);
    }
  }

  // Kopier delte assets for eventuelle delte moduler som brukte /homes/<otherHome>/assets/
  for (const otherHome of assetHomesNeeded) {
    const otherAssetsDir = path.join(homesDir, otherHome, "assets");
    if (!fs.existsSync(otherAssetsDir)) continue;
    for (const [assetRel, assetBuf] of collectFiles(otherAssetsDir, false)) {
      if (assetRel === ".gitkeep" || assetRel === "kilder.md") continue;
      files.set(`assets/_shared/${otherHome}/${assetRel}`, assetBuf);
    }
  }

  return [...sharedFrom].sort();
}

function validateSafeImports(relInHome: string, source: string) {
  const virtualPath = `homes/x/${relInHome}`;
  for (const m of source.matchAll(IMPORT_RE)) {
    const spec = m[3];
    if (!spec.startsWith(".")) {
      if (spec === "three" || spec.startsWith("three/")) continue;
      throw new Error(`Ikke-tillatt ekstern import "${spec}" i ${relInHome}`);
    }
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(virtualPath), spec));
    const allowed = resolved.startsWith("homes/x/") || resolved.startsWith("src/");
    if (!allowed) {
      throw new Error(`Import utenfor bolig/src er ikke tillatt: "${spec}" i ${relInHome}`);
    }
  }
}

export function suggestUniqueHomeId(homesDir: string, baseId: string): string {
  if (!fs.existsSync(path.join(homesDir, baseId))) return baseId;
  let n = 2;
  while (fs.existsSync(path.join(homesDir, `${baseId}-${n}`))) n++;
  return `${baseId}-${n}`;
}

// ── Offentlig API: export / inspect / import ────────────────────────────────

export function exportHomeBundle(
  homesDir: string,
  homeId: string,
  opts: ExportOptions = {},
): { buffer: Buffer; manifest: HomeBundleManifest } {
  if (!HOME_ID_RE.test(homeId) && homeId !== "_demo") {
    throw new Error(`Ugyldig bolig-ID: ${homeId}`);
  }
  const homeDir = path.join(homesDir, homeId);
  if (!fs.existsSync(homeDir) || !fs.statSync(homeDir).isDirectory()) {
    throw new Error(`Fant ikke boligen "${homeId}"`);
  }

  const files = collectFiles(homeDir, !!opts.includeAnnotations);
  const versions = [...files.keys()]
    .filter((k) => /^versions\/[^/]+\.ts$/.test(k))
    .map((k) => k.slice("versions/".length, -".ts".length))
    .sort((a, b) => a.localeCompare(b, "nb", { numeric: true }));

  if (versions.length === 0) {
    throw new Error(`Boligen "${homeId}" har ingen versjoner i versions/`);
  }

  const sharedFrom = bundleCrossHomeDependencies(homesDir, homeId, files);
  const name = extractHomeName(files.get("home.ts")?.toString("utf8"), homeId);
  const assetCount = [...files.keys()].filter((k) => k.startsWith("assets/") && !k.endsWith("/.gitkeep") && k !== "assets/.gitkeep").length;

  const manifest: HomeBundleManifest = {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    homeId,
    name,
    exportedAt: new Date().toISOString(),
    versions,
    hasProps: files.has("props.ts"),
    hasSite: files.has("site.ts"),
    assetCount,
    ...(sharedFrom.length > 0 ? { sharedFrom } : {}),
  };

  const zipEntries: { name: string; data: Buffer }[] = [
    { name: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8") },
  ];
  for (const rel of [...files.keys()].sort()) {
    zipEntries.push({ name: `files/${rel}`, data: files.get(rel)! });
  }

  return { buffer: encodeZip(zipEntries), manifest };
}

function parseManifest(entries: Map<string, Buffer>): HomeBundleManifest {
  const raw = entries.get("manifest.json");
  if (!raw) throw new Error("Ugyldig .bolig-fil (mangler manifest.json)");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new Error("Ugyldig manifest.json i .bolig-fil");
  }
  const m = parsed as Partial<HomeBundleManifest>;
  if (m.format !== BUNDLE_FORMAT || m.version !== BUNDLE_VERSION) {
    throw new Error(`Ustøttet pakkeformat (${String(m.format)} v${String(m.version)})`);
  }
  if (!m.homeId || (!HOME_ID_RE.test(m.homeId) && m.homeId !== "_demo")) {
    throw new Error(`Ugyldig bolig-ID i manifest: ${String(m.homeId)}`);
  }
  if (!Array.isArray(m.versions) || m.versions.length === 0) {
    throw new Error("Pakken inneholder ingen versjoner");
  }
  return m as HomeBundleManifest;
}

export function inspectHomeBundle(buffer: Buffer): HomeBundleManifest {
  const entries = decodeZip(buffer);
  return parseManifest(entries);
}

export function importHomeBundle(
  homesDir: string,
  buffer: Buffer,
  opts: ImportOptions = {},
): ImportResult {
  const entries = decodeZip(buffer);
  const manifest = parseManifest(entries);

  const requestedId = (opts.targetId?.trim() || manifest.homeId).toLowerCase();
  if (!HOME_ID_RE.test(requestedId) || requestedId === "_demo") {
    throw new Error(`Ugyldig bolig-ID "${requestedId}" (bruk små bokstaver, tall og bindestrek, ikke _demo)`);
  }

  const destDir = path.join(homesDir, requestedId);
  if (fs.existsSync(destDir) && !opts.overwrite) {
    throw new Error(`Boligen "${requestedId}" finnes allerede`);
  }

  const extracted = new Map<string, Buffer>();
  for (const [entryName, data] of entries) {
    if (entryName === "manifest.json") continue;
    if (!entryName.startsWith("files/")) {
      throw new Error(`Uventet fil utenfor files/: ${entryName}`);
    }
    const rel = validateRelativeFilePath(entryName.slice("files/".length));
    if (SKIP_NAMES.has(path.posix.basename(rel))) continue;
    extracted.set(rel, data);
  }

  const versions = [...extracted.keys()]
    .filter((k) => /^versions\/[^/]+\.ts$/.test(k))
    .map((k) => k.slice("versions/".length, -".ts".length))
    .sort((a, b) => a.localeCompare(b, "nb", { numeric: true }));
  if (versions.length === 0) {
    throw new Error("Pakken mangler versjonsfiler i versions/");
  }

  const renamed = requestedId !== manifest.homeId;
  const oldAssetPrefix = `/homes/${manifest.homeId}/assets/`;
  const newAssetPrefix = `/homes/${requestedId}/assets/`;

  // Valider imports og oppdater asset-stier hvis boligen får nytt ID
  for (const [rel, data] of extracted) {
    const ext = path.posix.extname(rel).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    let text = data.toString("utf8");
    if (CODE_EXTS.has(ext)) {
      validateSafeImports(rel, text);
    }
    if (renamed && text.includes(oldAssetPrefix)) {
      text = text.split(oldAssetPrefix).join(newAssetPrefix);
      extracted.set(rel, Buffer.from(text, "utf8"));
    }
  }

  if (!extracted.has("annotations.json")) {
    extracted.set("annotations.json", Buffer.from("[]\n", "utf8"));
  }

  // Skriv atomisk til midlertidig mappe før flytting på plass
  const stagingDir = path.join(homesDir, `.import-${requestedId}-${Date.now()}`);
  try {
    fs.mkdirSync(path.join(stagingDir, "assets"), { recursive: true });
    for (const [rel, data] of extracted) {
      const targetPath = path.join(stagingDir, ...rel.split("/"));
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, data);
    }
    const gitkeep = path.join(stagingDir, "assets", ".gitkeep");
    if (!fs.existsSync(gitkeep)) fs.writeFileSync(gitkeep, "");

    if (fs.existsSync(destDir)) {
      fs.rmSync(destDir, { recursive: true, force: true });
    }
    fs.renameSync(stagingDir, destDir);
  } catch (err) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    throw err;
  }

  const assetCount = [...extracted.keys()].filter((k) => k.startsWith("assets/") && k !== "assets/.gitkeep").length;
  return {
    homeId: requestedId,
    ...(renamed ? { renamedFrom: manifest.homeId } : {}),
    name: manifest.name,
    versions,
    hasProps: extracted.has("props.ts"),
    hasSite: extracted.has("site.ts"),
    assetCount,
    fileCount: extracted.size,
  };
}
