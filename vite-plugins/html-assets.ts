import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { createPlainRawEscapePlugin } from "./plain-raw-escape.mjs";
import { createInlineScriptEscapePlugin } from "./inline-script-escape.mjs";

function readJson(filename: string): unknown {
  const source = readFileSync(filename, "utf8");
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new Error(`Invalid JSON in ${filename}: ${(error as Error).message}`);
  }
}

function injectContentPlugin(): Plugin {
  const contentFile = resolve("src/content.json");

  return {
    name: "inject-content-json",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (!html.includes("__CONTENT__")) {
          throw new Error("index.html is missing the __CONTENT__ placeholder");
        }
        const content = readJson(contentFile);
        const serialized = JSON.stringify(content).replace(/</g, "\\u003c");
        return html.replace("__CONTENT__", serialized);
      },
    },
    configureServer(server) {
      server.watcher.add(contentFile);
      server.watcher.on("change", (file) => {
        if (resolve(file) === contentFile) {
          server.ws.send({ type: "full-reload" });
        }
      });
    },
  };
}

export default function plugins(mode: string): Plugin[] {
  return [
    injectContentPlugin(),
    {
      name: "test-build-banner",
      transformIndexHtml(html) {
        if (mode !== "test") return html;
        return html.replace(
          "<head>",
          '<head>\n<meta name="build-mode" content="test">',
        );
      },
    },
    createPlainRawEscapePlugin().plugin as Plugin,
    createInlineScriptEscapePlugin() as Plugin,
  ];
}
