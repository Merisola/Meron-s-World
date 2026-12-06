import { readFileSync } from "node:fs";

const RAW_ID = /[\\/]plain\.html\?raw(?:&[^#]*)?$/;

/**
 * Loads `src/plain/plain.html?raw` ourselves so the generated module source is
 * escaped before Vite's built-in raw loader can hand an unescaped string to
 * Rollup/esbuild.
 *
 * Important: `JSON.stringify` runs first, then `</script` and `<!--` are
 * escaped in the serialized output. Escaping the HTML before serialization
 * would double-escape every backslash in the document.
 */
export function createPlainRawEscapePlugin() {
  const state = { fired: 0, ids: [] };

  const plugin = {
    name: "plain-raw-escape",
    enforce: "pre",
    /**
     * @param {string} id
     * @returns {{ code: string, map: null } | null}
     */
    load(id) {
      // The guard below makes a missed match a hard build failure instead of
      // silently falling back to Vite's unescaped ?raw loader.

      if (!RAW_ID.test(id)) return null;

      const filename = id.replace(/\?.*$/, "");
      const source = readFileSync(filename, "utf8").replace(/\r\n/g, "\n");
      const serialized = JSON.stringify(source)
        .replace(/<\/script/gi, (match) => "<\\/" + match.slice(2))
        .replace(/<!--/g, "\\x3C!--");

      state.fired += 1;
      state.ids.push(id);

      return {
        code: `export default ${serialized};`,
        map: null,
      };
    },
    buildEnd() {
      if (state.fired === 0) {
        this.error(
          "plain-raw-escape never intercepted src/plain/plain.html?raw. " +
            "The embedded portfolio would be bundled unescaped.",
        );
      }
    },
  };

  return { plugin, state };
}
