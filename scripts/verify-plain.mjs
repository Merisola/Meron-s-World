import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const original = readFileSync("legacy/original.html", "utf8");
const match = original.match(/const PORT=("(?:[^"\\]|\\.)*");/s);
if (!match) throw new Error("Could not find the PORT string literal in legacy/original.html");

const decoded = runInNewContext(`(${match[1]})`);
if (typeof decoded !== "string") throw new Error("PORT did not evaluate to a string");

const normalize = (value) => value.replace(/\r\n/g, "\n");
const expected = normalize(decoded);
const actual = normalize(readFileSync("src/plain/plain.html", "utf8"));

const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const expectedHash = sha256(expected);
const actualHash = sha256(actual);

if (expected !== actual) {
  console.error("plain.html does not match the PORT string in legacy/original.html");
  console.error(`  legacy sha256: ${expectedHash}`);
  console.error(`  plain  sha256: ${actualHash}`);
  process.exit(1);
}

if (!actual.includes("/*C*/null")) throw new Error("plain.html lost the /*C*/null content placeholder");
if (!actual.includes("Warming up the bridge")) throw new Error("plain.html lost its intro marker");
if ((actual.match(/<\/script/gi) || []).length !== 3) {
  throw new Error("plain.html no longer has the expected three </script> closers");
}

console.log(`plain.html OK (${Buffer.byteLength(actual)} bytes)`);
console.log(`sha256: ${actualHash}`);
