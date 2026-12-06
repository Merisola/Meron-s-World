import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";

const args = process.argv.slice(2);
const directory = args.find((arg) => !arg.startsWith("--")) || "dist";
const isTest = args.includes("--test");
const htmlPath = resolve(directory, "index.html");
const html = readFileSync(htmlPath, "utf8");
const { document } = parseHTML(html);

const scriptElements = [...document.querySelectorAll("script")];
assert.equal(
  scriptElements.length,
  2,
  `expected 2 real <script> elements, found ${scriptElements.length}`,
);

const literalClosers = (html.match(/<\/script/gi) || []).length;
assert.equal(
  literalClosers,
  scriptElements.length,
  `expected ${scriptElements.length} literal </script closers, found ${literalClosers}`,
);

for (const script of scriptElements) {
  const text = script.textContent || "";
  assert.ok(
    !/<\/script/i.test(text),
    "an inline script contains a literal </script sequence",
  );
  assert.ok(
    !/<!--/.test(text),
    "an inline script contains a literal <!-- sequence",
  );
}

const content = document.querySelector("#content");
assert.ok(content, "missing #content JSON tag");
assert.equal(content.getAttribute("type"), "application/json");
const parsedContent = JSON.parse(content.textContent || "null");
assert.equal(parsedContent.work.projects.length, 3, "content projects changed");
assert.equal(parsedContent.facts.length, 7, "content facts changed");

const sourceContent = JSON.parse(readFileSync("src/content.json", "utf8"));
assert.deepEqual(parsedContent, sourceContent, "built #content differs from src/content.json");

const ui = document.querySelector("#ui");
assert.ok(ui, "missing #ui");
assert.equal(ui.children.length, 0, "#ui must ship empty so the pristine clone stays clean");
assert.equal(ui.textContent.trim(), "", "#ui must ship empty");

const styles = [...document.querySelectorAll("style")];
assert.ok(styles.length >= 1, "expected at least one inline <style>");
const css = styles.map((style) => style.textContent || "").join("\n");
assert.ok(css.includes("--ink"), "inline CSS is missing the world styles");
assert.ok(css.includes(".hud"), "inline CSS is missing the compiled HUD styles");
assert.ok(!css.includes("@tailwind"), "Tailwind directives were not compiled");
assert.ok(!css.includes("/src/"), "inline CSS still contains a /src/ path");

const localStylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(
  (link) => !/^https?:/i.test(link.getAttribute("href") || ""),
);
assert.equal(
  localStylesheets.length,
  0,
  "a stylesheet <link> pointing at a local file survived the single-file build",
);

assert.ok(!html.includes("/src/"), "dist HTML contains a /src/ path");
assert.ok(!html.includes("__CONTENT__"), "content placeholder was not replaced");

if (isTest) {
  assert.ok(
    html.includes('name="build-mode" content="test"'),
    "test build is missing its build-mode banner",
  );
  assert.ok(
    html.includes("__PLAIN_TEMPLATE__"),
    "test build is missing the plain-template hook",
  );
  assert.ok(
    html.includes("__WORLD__"),
    "test build is missing the world-state hook",
  );
  assert.ok(
    html.includes("__backend"),
    "test build is missing the contact-backend hook",
  );
  console.log("test build banner: present");
} else {
  assert.ok(
    !html.includes("__PLAIN_TEMPLATE__"),
    "production build exposes the test-only __PLAIN_TEMPLATE__ hook",
  );
  assert.ok(
    !html.includes("__WORLD__"),
    "production build exposes the test-only __WORLD__ hook",
  );
  assert.ok(
    !html.includes("__backend"),
    "production build exposes the test-only __backend hook",
  );
  assert.ok(
    !html.includes('name="build-mode"'),
    "production build contains the test build banner",
  );
}

console.log(`dist check OK: ${directory}`);
console.log(`  scripts: ${scriptElements.length}`);
console.log(`  literal </script closers: ${literalClosers}`);
console.log(`  inline <style>: ${styles.length}`);
console.log(`  css bytes: ${Buffer.byteLength(css)}`);
console.log(`  html bytes: ${Buffer.byteLength(html)}`);
