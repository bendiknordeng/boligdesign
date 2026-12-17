import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { exportHomeBundle, HOME_ID_RE, importHomeBundle, inspectHomeBundle, suggestUniqueHomeId } from "./scripts/bundle";

const HOMES = path.resolve(import.meta.dirname, "homes");
const CAPTURES = path.resolve(import.meta.dirname, "shots", "captures");
const MAX_CAPTURES = 40;

function pruneCaptures() {
  if (!fs.existsSync(CAPTURES)) return;
  const pngs = fs.readdirSync(CAPTURES)
    .filter((f) => f.endsWith(".png") && !f.startsWith("latest"))
    .sort();
  if (pngs.length <= MAX_CAPTURES) return;
  for (const old of pngs.slice(0, pngs.length - MAX_CAPTURES)) {
    fs.rmSync(path.join(CAPTURES, old), { force: true });
    fs.rmSync(path.join(CAPTURES, old.replace(/\.png$/, ".json")), { force: true });
  }
}

/** Lokal API: lagre/lese annotasjoner fra appen til homes/<id>/annotations.json. */
function annotationsApi(): Plugin {
  return {
    name: "boligdesign-annotations",
    configureServer(server) {
      server.middlewares.use("/api/annotations", (req, res) => {
        const url = new URL(req.url ?? "", "http://x");
        const home = url.searchParams.get("home") ?? "";
        if (!/^[\w-]+$/.test(home) || !fs.existsSync(path.join(HOMES, home))) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: "ukjent bolig" }));
          return;
        }
        const file = path.join(HOMES, home, "annotations.json");
        if (req.method === "GET") {
          res.setHeader("content-type", "application/json");
          res.end(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "[]");
          return;
        }
        if (req.method === "PUT" || req.method === "POST") {
          let body = "";
          req.on("data", (c) => (body += c));
          req.on("end", () => {
            try {
              const payload = JSON.parse(body);
              const append = req.method === "POST";
              let data = payload;
              if (append) {
                // Behold notater og statusendringer som er kommet siden siste synk.
                if (!payload?.id || !payload.target?.id || !payload.version || !payload.text?.trim() || !Array.isArray(payload.point)) {
                  throw new Error("ugyldig notat");
                }
                data = JSON.parse(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "[]");
                if (!data.some((note: { id: string }) => note.id === payload.id)) data.push(payload);
              }
              if (!Array.isArray(data)) throw new Error("forventet liste");
              fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
              res.setHeader("content-type", "application/json");
              res.end(JSON.stringify(append ? data : { ok: true }));
            } catch (e) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: String(e) }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end();
      });

      server.middlewares.use("/api/capture", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => chunks.push(c));
        req.on("end", () => {
          try {
            const payload = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
              filename?: string;
              pngBase64?: string;
              meta?: Record<string, unknown>;
            };
            const name = payload.filename ?? "";
            if (!/^[\w.-]+\.png$/.test(name) || !payload.pngBase64) {
              throw new Error("ugyldig bilde-payload");
            }
            fs.mkdirSync(CAPTURES, { recursive: true });
            const png = Buffer.from(payload.pngBase64, "base64");
            const pngPath = path.join(CAPTURES, name);
            const jsonPath = path.join(CAPTURES, name.replace(/\.png$/, ".json"));
            const meta = { ...(payload.meta ?? {}), shot: pngPath, capturedAt: new Date().toISOString() };
            fs.writeFileSync(pngPath, png);
            fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2) + "\n");
            fs.writeFileSync(path.join(CAPTURES, "latest.png"), png);
            fs.writeFileSync(path.join(CAPTURES, "latest.json"), JSON.stringify(meta, null, 2) + "\n");
            pruneCaptures();
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ ok: true, shot: pngPath, json: jsonPath }));
          } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: String(e) }));
          }
        });
      });

      server.middlewares.use("/api/homes/export", (req, res) => {
        if (req.method !== "GET") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const url = new URL(req.url ?? "", "http://x");
        const home = url.searchParams.get("home") ?? "";
        const includeAnnotations = url.searchParams.get("annotations") === "1";
        try {
          const { buffer } = exportHomeBundle(HOMES, home, { includeAnnotations });
          res.setHeader("content-type", "application/octet-stream");
          res.setHeader("content-disposition", `attachment; filename="${home}.bolig"`);
          res.setHeader("content-length", String(buffer.length));
          res.end(buffer);
        } catch (e) {
          res.statusCode = 400;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
        }
      });

      server.middlewares.use("/api/homes/import", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const url = new URL(req.url ?? "", "http://x");
        const asParam = url.searchParams.get("as")?.trim() || undefined;
        const overwrite = url.searchParams.get("overwrite") === "1";
        const maxUploadBytes = 100 * 1024 * 1024;
        const chunks: Buffer[] = [];
        let received = 0;
        let aborted = false;

        req.on("data", (c: Buffer) => {
          if (aborted) return;
          received += c.length;
          if (received > maxUploadBytes) {
            aborted = true;
            res.statusCode = 413;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "Filen er for stor (maks 100 MB)" }));
            return;
          }
          chunks.push(c);
        });

        req.on("end", () => {
          if (aborted) return;
          res.setHeader("content-type", "application/json");
          try {
            const buffer = Buffer.concat(chunks);
            const manifest = inspectHomeBundle(buffer);
            const targetId = (asParam || manifest.homeId).toLowerCase();
            if (!HOME_ID_RE.test(targetId) || targetId === "_demo") {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: `Ugyldig bolig-ID "${targetId}" (bruk små bokstaver, tall og bindestrek, ikke _demo)` }));
              return;
            }
            if (!overwrite && fs.existsSync(path.join(HOMES, targetId))) {
              res.statusCode = 409;
              res.end(JSON.stringify({
                conflict: true,
                homeId: targetId,
                originalId: manifest.homeId,
                suggestedId: suggestUniqueHomeId(HOMES, targetId),
                manifest,
              }));
              return;
            }
            const result = importHomeBundle(HOMES, buffer, { targetId, overwrite });
            // Invalider glob-registrene slik at neste innlasting plukker opp ny bolig/props umiddelbart.
            for (const rel of ["src/model/registry.ts", "src/props/index.ts"]) {
              const abs = path.resolve(import.meta.dirname, rel);
              const mods = server.moduleGraph.getModulesByFile(abs);
              if (mods) for (const m of mods) server.moduleGraph.invalidateModule(m);
            }
            res.end(JSON.stringify({ ok: true, ...result }));
          } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
          }
        });
      });
    },
    handleHotUpdate(ctx) {
      // Annotasjonsfiler skal ikke trigge reload – appen poller dem.
      if (ctx.file.endsWith("annotations.json")) return [];
    },
  };
}

export default defineConfig({
  plugins: [react(), annotationsApi()],
  define: {
    __BOLIGDESIGN_ROOT__: JSON.stringify(import.meta.dirname),
  },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { port: 5199, strictPort: false, watch: { ignored: ["**/shots/**"] } },
});
