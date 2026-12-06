import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";
import { resolve } from "node:path";

const legacyPath = resolve("legacy/original.html");
const source = readFileSync(legacyPath, "utf8");

const contentMatch = source.match(
  /<script type="application\/json" id="content">([\s\S]*?)<\/script>/,
);
if (!contentMatch) throw new Error("content JSON not found");

const content = JSON.parse(contentMatch[1]);
mkdirSync("src/plain", { recursive: true });
writeFileSync("src/content.json", `${JSON.stringify(content, null, 2)}\n`, "utf8");

const portMatch = source.match(/const PORT=("(?:[^"\\]|\\.)*");/s);
if (!portMatch) throw new Error("PORT literal not found");

const plainHtml = runInNewContext(`(${portMatch[1]})`);
if (typeof plainHtml !== "string") throw new Error("PORT did not evaluate to a string");
if (!plainHtml.includes("/*C*/null")) throw new Error("PORT content placeholder missing");
if (!plainHtml.includes("Warming up the bridge")) throw new Error("PORT sanity marker missing");

writeFileSync("src/plain/plain.html", plainHtml.replace(/\r\n/g, "\n"), "utf8");
const hash = createHash("sha256").update(plainHtml.replace(/\r\n/g, "\n")).digest("hex");
console.log(`content projects: ${content.work.projects.length}`);
console.log(`content facts: ${content.facts.length}`);
console.log(`plain bytes: ${Buffer.byteLength(plainHtml.replace(/\r\n/g, "\n"), "utf8")}`);
console.log(`plain sha256: ${hash}`);
