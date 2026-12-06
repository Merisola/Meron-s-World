import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseHTML } from "linkedom";
import { expect, test as base } from "@playwright/test";
import {
  type AppSession,
  baseContextOptions,
  distUrl,
  openApp,
  readContent,
  routeDependencies,
} from "./helpers";

const test = base.extend<{ app: AppSession }>({
  app: async ({ browser }, use) => {
    const app = await openApp(browser, distUrl(), { owner: true });
    await use(app);
    await app.context.close();
  },
});

test.describe("owner publishing", () => {
  test("publishes a pristine single-HUD document without test hooks", async ({
    app,
    browser,
  }, testInfo) => {
    await app.page.waitForSelector("#gear", { timeout: 20_000 });
    await app.page.click("#gear");
    await expect(app.page.locator("#adm")).toHaveClass(/open/);

    await app.page.locator("#adm button", { hasText: "JSON" }).click();
    await app.page.waitForSelector("#adm textarea");

    const draft = JSON.parse(await app.page.inputValue("#adm textarea"));
    draft.site.name = "Meron Published Test";
    draft.world.finale.title = "THE TEST END";
    await app.page.fill("#adm textarea", JSON.stringify(draft, null, 1));
    await app.page.locator("#adm button", { hasText: "Publish" }).click();

    await app.page.waitForFunction(
      () => Boolean((window as any).__published),
      null,
      { timeout: 20_000 },
    );
    const published = await app.page.evaluate(
      () => (window as any).__published as string,
    );

    expect(published.startsWith("<!DOCTYPE html>\n")).toBe(true);
    expect(published).toContain("Meron Published Test");
    expect(published).not.toContain("__PLAIN_TEMPLATE__");
    expect(published).not.toContain("__WORLD__");

    const { document } = parseHTML(published);
    expect(document.querySelectorAll("#ui")).toHaveLength(1);
    expect(document.querySelectorAll("#gear")).toHaveLength(0);
    expect(document.querySelectorAll("#adm")).toHaveLength(0);
    expect(document.querySelectorAll("#quest")).toHaveLength(0);
    expect(document.querySelectorAll("canvas")).toHaveLength(0);
    expect(document.querySelectorAll("#content")).toHaveLength(1);
    const ui = document.querySelector("#ui");
    expect(ui).not.toBeNull();
    expect(ui!.children.length).toBe(0);
    const publishedContent = JSON.parse(
      document.querySelector("#content")!.textContent || "null",
    );
    expect(publishedContent.site.name).toBe("Meron Published Test");
    expect(publishedContent.world.finale.title).toBe("THE TEST END");
    expect(publishedContent.work.projects).toHaveLength(
      readContent().work.projects.length,
    );

    const publishedPath = testInfo.outputPath("published.html");
    writeFileSync(publishedPath, published, "utf8");

    // Crucially, this context does not receive the owner mock. Otherwise the
    // host would inject #gear/#adm and change the HUD child count.
    const fresh = await browser.newContext(baseContextOptions);
    await routeDependencies(fresh);
    const freshPage = await fresh.newPage();
    const freshErrors: string[] = [];
    freshPage.on("pageerror", (error) => freshErrors.push(error.message));

    try {
      await freshPage.goto(pathToFileURL(publishedPath).href);
      await freshPage.waitForSelector("#start", { state: "visible" });

      await expect(freshPage.locator("canvas")).toHaveCount(1);
      await expect(freshPage.locator("#quest")).toHaveCount(1);
      await expect(freshPage.locator("#start")).toHaveCount(1);
      await expect(freshPage.locator("#pv")).toHaveCount(1);
      await expect(freshPage.locator("#content")).toHaveCount(1);
      await expect(freshPage.locator("#gear")).toHaveCount(0);
      await expect(freshPage.locator("#ui > *")).toHaveCount(12);

      expect(
        await freshPage.evaluate(
          () => (window as any).__PLAIN_TEMPLATE__,
        ),
      ).toBeUndefined();
      expect(
        await freshPage.evaluate(() => (window as any).__WORLD__),
      ).toBeUndefined();
      expect(
        await freshPage.evaluate(() => (window as any).__published),
      ).toBeUndefined();

      const booted = await freshPage.evaluate(() => ({
        name: JSON.parse(
          (document.querySelector("#content") as HTMLElement).textContent || "null",
        ).site.name,
        finale: JSON.parse(
          (document.querySelector("#content") as HTMLElement).textContent || "null",
        ).world.finale.title,
      }));
      expect(booted.name).toBe("Meron Published Test");
      expect(booted.finale).toBe("THE TEST END");

      await freshPage.click("#go");
      await expect(freshPage.locator("#start")).toBeHidden();
      await expect(freshPage.locator("#qt")).toHaveText(
        "Discover stations 0/4",
      );
      expect(freshErrors).toEqual([]);
    } finally {
      await fresh.close();
    }

    expect(app.errors).toEqual([]);
  });
});
