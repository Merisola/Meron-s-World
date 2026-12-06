import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import type { Browser, Page, TestInfo } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import {
  DIST_HTML,
  LEGACY_HTML,
  baseContextOptions,
  routeDependencies,
  waitForSrcdocFrame,
} from "./helpers";

type OpenedPage = {
  context: Awaited<ReturnType<Browser["newContext"]>>;
  page: Page;
  errors: string[];
};

async function openPage(browser: Browser, htmlPath: string): Promise<OpenedPage> {
  const context = await browser.newContext(baseContextOptions);
  await routeDependencies(context);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(pathToFileURL(htmlPath).href);
  await page.locator("#start").waitFor({ state: "visible", timeout: 30_000 });
  await page.addStyleTag({ content: "canvas{display:none!important}" });
  await page.waitForTimeout(500);

  return { context, page, errors };
}

/**
 * Opens, captures, and closes one page at a time. Keeping two WebGL pages in
 * one browser throttles the background page's requestAnimationFrame loop,
 * which stalls Playwright's visibility polling and can freeze the scene.
 */
async function capture<T>(
  browser: Browser,
  htmlPath: string,
  scenario: (page: Page) => Promise<T>,
): Promise<T> {
  const opened = await openPage(browser, htmlPath);
  try {
    const result = await scenario(opened.page);
    expect(opened.errors).toEqual([]);
    return result;
  } finally {
    await opened.context.close();
  }
}

async function compareScreenshots(
  name: string,
  legacy: Buffer,
  current: Buffer,
  testInfo: TestInfo,
): Promise<void> {
  const before = PNG.sync.read(legacy);
  const after = PNG.sync.read(current);

  expect(before.width, `${name}: screenshot widths differ`).toBe(after.width);
  expect(before.height, `${name}: screenshot heights differ`).toBe(after.height);

  const diff = new PNG({ width: before.width, height: before.height });
  const changed = pixelmatch(
    before.data,
    after.data,
    diff.data,
    before.width,
    before.height,
    { threshold: 0.12, includeAA: false },
  );

  writeFileSync(testInfo.outputPath(`legacy-${name}.png`), legacy);
  writeFileSync(testInfo.outputPath(`current-${name}.png`), current);
  writeFileSync(testInfo.outputPath(`diff-${name}.png`), PNG.sync.write(diff));

  const ratio = changed / (before.width * before.height);
  expect(
    ratio,
    `${name}: ${changed} pixels differ (${(ratio * 100).toFixed(4)}%)`,
  ).toBeLessThanOrEqual(0.0005);
}

async function startScreenshot(page: Page): Promise<Buffer> {
  return page.locator("#start").screenshot();
}

async function panelScreenshot(page: Page): Promise<{
  image: Buffer;
  heading: string;
}> {
  await page.click("#go");
  await page.keyboard.down("w");
  try {
    await page.waitForFunction(
      () => document.querySelector("#panel")?.classList.contains("open"),
      null,
      { timeout: 10_000 },
    );
  } finally {
    await page.keyboard.up("w");
  }
  await page.waitForTimeout(300);
  const heading = (await page.locator("#panel h2").first().textContent()) || "";
  return { image: await page.locator("#panel").screenshot(), heading };
}

async function finaleScreenshot(page: Page): Promise<Buffer> {
  await page.evaluate(() => {
    const finale = document.querySelector("#finale") as HTMLElement;
    finale.style.display = "grid";
  });
  await page.waitForTimeout(100);
  return page.locator("#finale").screenshot();
}

async function plainScreenshot(page: Page): Promise<Buffer> {
  await page.click("#alt");
  const frame = await waitForSrcdocFrame(page);
  await frame.evaluate(() => {
    document.querySelectorAll(".zones b").forEach((clock) => {
      clock.textContent = "00:00";
    });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  return page.locator("#pv iframe").screenshot();
}

test.describe("DOM visual parity with the legacy single-file build", () => {
  test("start screen", async ({ browser }, testInfo) => {
    const legacy = await capture(browser, LEGACY_HTML, startScreenshot);
    const current = await capture(browser, DIST_HTML, startScreenshot);
    await compareScreenshots("start", legacy, current, testInfo);
  });

  test("about panel", async ({ browser }, testInfo) => {
    const legacy = await capture(browser, LEGACY_HTML, panelScreenshot);
    const current = await capture(browser, DIST_HTML, panelScreenshot);
    expect(current.heading).toBe(legacy.heading);
    expect(current.heading).toBe("Bridge HQ");
    await compareScreenshots(
      "panel",
      legacy.image,
      current.image,
      testInfo,
    );
  });

  test("finale", async ({ browser }, testInfo) => {
    const legacy = await capture(browser, LEGACY_HTML, finaleScreenshot);
    const current = await capture(browser, DIST_HTML, finaleScreenshot);
    await compareScreenshots("finale", legacy, current, testInfo);
  });

  test("plain portfolio iframe", async ({ browser }, testInfo) => {
    const legacy = await capture(browser, LEGACY_HTML, plainScreenshot);
    const current = await capture(browser, DIST_HTML, plainScreenshot);
    await compareScreenshots("plain", legacy, current, testInfo);
  });
});
