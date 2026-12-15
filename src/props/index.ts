/**
 * Prop-register. Samler alle props fra src/props/library/*.ts og homes/<id>/props.ts.
 * En library-fil eksporterer `export default [propA, propB]`.
 */
import type { PropDef } from "./engine";
import { clearPropCache } from "./engine";
import { useData } from "../state/data";

type PropModule = { default?: PropDef[] | PropDef };

const libraryModules = import.meta.glob<PropModule>("./library/*.ts", { eager: true });
const homeModules = import.meta.glob<PropModule>("../../homes/*/props.ts", { eager: true });

function collect(mods: Record<string, PropModule>): PropDef[] {
  const out: PropDef[] = [];
  for (const m of Object.values(mods)) {
    const d = m.default;
    if (!d) continue;
    if (Array.isArray(d)) out.push(...d);
    else out.push(d);
  }
  return out;
}

export function registerProps() {
  const homeProps: Record<string, PropDef[]> = {};
  for (const [path, m] of Object.entries(homeModules)) {
    const id = path.split("/").slice(-2, -1)[0];
    homeProps[id] = collect({ [path]: m });
  }
  clearPropCache();
  useData.setState((s) => ({
    globalProps: collect(libraryModules),
    homeProps,
    propGeneration: s.propGeneration + 1,
  }));
}

registerProps();

if (import.meta.hot) {
  import.meta.hot.accept(() => {
    /* modulen re-kjøres og kaller registerProps() */
  });
}
