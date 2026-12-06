import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Browser, BrowserContext, Frame, Page } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..");

export const DIST_HTML = resolve(ROOT, "dist/index.html");
export const TEST_HTML = resolve(ROOT, "dist-test/index.html");
export const LEGACY_HTML = resolve(ROOT, "legacy/original.html");
export const PLAIN_HTML = resolve(ROOT, "src/plain/plain.html");
export const CONTENT_JSON = resolve(ROOT, "src/content.json");

export const distUrl = (query = ""): string =>
  pathToFileURL(DIST_HTML).href + query;

export const testUrl = (query = ""): string =>
  pathToFileURL(TEST_HTML).href + query;

export type ReducedMotion = "reduce" | "no-preference";

export const baseContextOptions = {
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  colorScheme: "light" as const,
  locale: "en-US",
  timezoneId: "UTC",
  reducedMotion: "reduce" as const,
};

export type AppSession = {
  context: BrowserContext;
  page: Page;
  errors: string[];
};

export type OpenAppOptions = {
  owner?: boolean;
  reducedMotion?: ReducedMotion;
};

/**
 * The production artifact is self-contained, but the user can open the plain
 * portfolio iframe, which loads GSAP and Google Fonts from CDNs, and the
 * legacy baseline loads Three.js plus GSAP. Route those requests to the local
 * npm packages so tests are deterministic and offline-safe.
 */
export async function routeDependencies(context: BrowserContext): Promise<void> {
  await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await context.route(
    "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
    (route) =>
      route.fulfill({
        path: resolve(ROOT, "node_modules/three/build/three.min.js"),
        contentType: "application/javascript",
      }),
  );
  await context.route(
    "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
    (route) =>
      route.fulfill({
        path: resolve(ROOT, "node_modules/gsap/dist/gsap.min.js"),
        contentType: "application/javascript",
      }),
  );
}

/**
 * Emulates the owner-only host API. The mock lives in an init script, so it is
 * absent from the fresh context used to boot the published HTML.
 */
export async function installOwnerMock(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    (window as any).__published = null;
    (window as any).claude = {
      use: async (name: string) => {
        if (name === "user") return { isOwner: async () => true };
        if (name === "artifact") {
          return {
            publish: async (html: string) => {
              (window as any).__published = html;
            },
          };
        }
        return null;
      },
    };
  });
}

export async function openApp(
  browser: Browser,
  url: string,
  options: OpenAppOptions = {},
): Promise<AppSession> {
  const context = await browser.newContext({
    ...baseContextOptions,
    reducedMotion: options.reducedMotion ?? "reduce",
  });
  await routeDependencies(context);
  if (options.owner) await installOwnerMock(context);

  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  try {
    await page.goto(url);
    await page.waitForSelector("#start", { state: "visible", timeout: 30_000 });
  } catch (error) {
    await context.close();
    throw error;
  }

  return { context, page, errors };
}

/**
 * Waits for the plain-portfolio iframe and its boot marker. The iframe is a
 * srcdoc document, so Playwright exposes it as an ordinary child frame.
 */
export async function waitForSrcdocFrame(page: Page): Promise<Frame> {
  await page.waitForSelector("#pv iframe");

  let frame: Frame | undefined;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    frame = page.frames().find((candidate) => candidate.url() === "about:srcdoc");
    if (frame) break;
    await page.waitForTimeout(50);
  }

  if (!frame) throw new Error("plain-portfolio srcdoc frame did not appear");
  await frame.waitForSelector("body.ready", { timeout: 20_000 });
  return frame;
}

export function readContent(): any {
  return JSON.parse(readFileSync(CONTENT_JSON, "utf8"));
}

export function normalizeNewlines(value: string): string {
  return value.replace(/\r\n/g, "\n");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Mirrors the srcdoc expression in src/plain.ts. That expression's `\u003c`
 * is the literal `<` character (the legacy app did the same), so this is a
 * no-op for the current content. Keeping the expression identical means the
 * test tracks actual behavior instead of inventing a different escaping rule.
 */
export function expectedSrcdoc(): string {
  const template = normalizeNewlines(readFileSync(PLAIN_HTML, "utf8"));
  return template.replace("/*C*/null", () =>
    JSON.stringify(readContent()).replace(/</g, "\u003c"),
  );
}

export async function holdKey(page: Page, key: string, ms: number): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(150);
}
