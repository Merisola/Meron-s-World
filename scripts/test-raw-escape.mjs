import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { createPlainRawEscapePlugin } from "../vite-plugins/plain-raw-escape.mjs";
import { createInlineScriptEscapePlugin } from "../vite-plugins/inline-script-escape.mjs";

const fixtureDir = resolve("temp/raw-escape-fixture");
const outDir = resolve(fixtureDir, "dist");
rmSync(fixtureDir, { recursive: true, force: true });
mkdirSync(fixtureDir, { recursive: true });

const hostile = `<!DOCTYPE html>
<html><body>
<script>console.log("</script>")</script>
<!-- comment marker -->
<SCRIPT>console.log("</SCRIPT>")</SCRIPT>
</body></html>`;

writeFileSync(resolve(fixtureDir, "plain.html"), hostile, "utf8");
writeFileSync(
  resolve(fixtureDir, "entry.js"),
  'import raw from "./plain.html?raw";\nwindow.__RAW__ = raw;\ndocument.body.dataset.rawLength = String(raw.length);\n',
  "utf8",
);
writeFileSync(
  resolve(fixtureDir, "index.html"),
  '<!DOCTYPE html><html><body><script type="module" src="/entry.js"></script></body></html>',
  "utf8",
);

const { plugin, state } = createPlainRawEscapePlugin();

const loaded = plugin.load(resolve(fixtureDir, "plain.html") + "?raw");
assert.ok(loaded, "pre-load hook did not claim plain.html?raw");
assert.equal(state.fired, 1, "pre-load hook never fired for plain.html?raw");

const runtimeValue = new Function(
  loaded.code.replace(/^export default /, "return ").replace(/;\s*$/, ""),
)();
assert.equal(runtimeValue, hostile, "runtime value changed during raw escaping");

const extraQuery = plugin.load(resolve(fixtureDir, "plain.html") + "?raw&v=1");
assert.ok(extraQuery, "pre-load hook missed a plain.html?raw id with extra query params");

const guard = createPlainRawEscapePlugin().plugin;
assert.equal(typeof guard.buildEnd, "function", "raw loader has no build-time guard");
assert.throws(
  () =>
    guard.buildEnd.call({
      error: (message) => {
        throw new Error(message);
      },
    }),
  /plain-raw-escape never intercepted/,
  "the build guard did not fail when the raw loader never fired",
);

await build({
  root: fixtureDir,
  configFile: false,
  logLevel: "silent",
  plugins: [
    createPlainRawEscapePlugin().plugin,
    createInlineScriptEscapePlugin(),
    viteSingleFile({ useRecommendedBuildConfig: true }),
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});

assert.ok(state.fired >= 1, "the fixture build never invoked the raw escaping hook");

const built = readFileSync(resolve(outDir, "index.html"), "utf8");
const { document } = parseHTML(built);
const scripts = [...document.querySelectorAll("script")];
assert.equal(scripts.length, 1, `expected 1 script element, found ${scripts.length}`);
assert.equal((built.match(/<\/script/gi) || []).length, 1, "fixture leaked a </script closer");
for (const script of scripts) {
  const text = script.textContent || "";
  assert.ok(!/<\/script/i.test(text), "fixture inline script contains a literal </script");
  assert.ok(!/<!--/.test(text), "fixture inline script contains a literal <!--");
}
assert.ok(!built.includes("<!-- comment marker -->"), "fixture comment survived unescaped");

console.log("raw-escape fixture OK");
console.log("  hook fired for plain.html?raw and extra query params");
console.log("  runtime value round-tripped exactly");
console.log("  built fixture has one script element and one literal closer");
