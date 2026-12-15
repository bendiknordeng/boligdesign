/**
 * Ny bolig: `pnpm new-home <id> "Navn"` → homes/<id>/{home.ts, versions/v1.ts, annotations.json, assets/}
 */
import fs from "node:fs";
import path from "node:path";

const [id, ...nameParts] = process.argv.slice(2);
if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
  console.error('Bruk: pnpm new-home <id (a-z, 0-9, -)> "Navn"');
  process.exit(1);
}
const name = nameParts.join(" ") || id;
const dir = path.resolve(import.meta.dirname, "..", "homes", id);
if (fs.existsSync(dir)) throw new Error(`${dir} finnes allerede`);
fs.mkdirSync(path.join(dir, "versions"), { recursive: true });
fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
fs.writeFileSync(path.join(dir, "assets", ".gitkeep"), "");
fs.writeFileSync(path.join(dir, "annotations.json"), "[]\n");
fs.writeFileSync(
  path.join(dir, "home.ts"),
  `import { defineHomeMeta } from "../../src/model/define";

export default defineHomeMeta({
  name: ${JSON.stringify(name)},
  description: "",
});
`,
);
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(
  path.join(dir, "versions", "v1.ts"),
  `import { chain, defineVersion, rect } from "../../../src/model/define";

export default defineVersion({
  name: "Første utkast",
  notes: "",
  createdAt: "${today}",
  home: {
    northAngle: 0,
    levels: [
      {
        id: "1",
        name: "1. etasje",
        elevation: 0,
        rooms: [{ id: "stue", name: "Stue", polygon: rect(0, 0, 6, 5) }],
        walls: chain("yv", [[0, 0], [6, 0], [6, 5], [0, 5]], {
          closed: true,
          openings: { 0: [{ id: "vindu-1", type: "window", at: 3, width: 1.6 }] },
        }),
        items: [],
      },
    ],
  },
});
`,
);
console.log(`✓ homes/${id}/ opprettet`);
