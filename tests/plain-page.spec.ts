import { expect, test as base } from "@playwright/test";
import type { AppSession } from "./helpers";
import {
  distUrl,
  expectedSrcdoc,
  openApp,
  readContent,
  waitForSrcdocFrame,
} from "./helpers";

const test = base.extend<{ app: AppSession }>({
  app: async ({ browser }, use) => {
    const app = await openApp(browser, distUrl());
    await use(app);
    await app.context.close();
  },
});

test.describe("plain portfolio", () => {
  test("injects the exact embedded document and boots in the iframe", async ({
    app,
  }) => {
    await app.page.click("#alt");
    const frame = await waitForSrcdocFrame(app.page);

    const srcdoc = await app.page.evaluate(
      () => (document.querySelector("#pv iframe") as HTMLIFrameElement).srcdoc,
    );
    expect(srcdoc).toBe(expectedSrcdoc());

    expect(await frame.evaluate(() => document.title)).toBe(
      readContent().site.title,
    );
    expect(await frame.evaluate(() => document.querySelectorAll("#app nav").length))
      .toBe(1);
    expect(await frame.evaluate(() => !!document.querySelector("#intro"))).toBe(
      false,
    );
    expect(await frame.evaluate(() => document.body.classList.contains("ready")))
      .toBe(true);

    expect(app.errors).toEqual([]);
  });

  test("supports theme, clocks, cube drag, and the project overlay", async ({
    app,
  }) => {
    await app.page.click("#alt");
    await waitForSrcdocFrame(app.page);
    const frame = app.page.frameLocator("#pv iframe");

    const clocks = await frame
      .locator(".zones b")
      .allTextContents();
    expect(clocks).toHaveLength(3);
    for (const clock of clocks) expect(clock).toMatch(/^\d{2}:\d{2}$/);

    const theme = () =>
      frame.locator("html").getAttribute("data-theme");
    expect(await theme()).toBeNull();
    await frame.locator("#theme").click();
    expect(await theme()).toBe("dark");
    await frame.locator("#theme").click();
    expect(await theme()).toBe("light");

    const cube = () =>
      frame.locator("#cube").evaluate((node) => (node as HTMLElement).style.transform);
    const beforeDrag = await cube();
    const box = await frame.locator("#stage").boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;
    await app.page.mouse.move(cx, cy);
    await app.page.mouse.down();
    await app.page.mouse.move(cx + 80, cy + 30, { steps: 5 });
    await app.page.mouse.up();
    await expect.poll(cube).not.toBe(beforeDrag);
    expect(await cube()).toContain("rotateX(");

    await frame.locator(".card").first().click();
    await expect(frame.locator("#pp")).toBeVisible();
    expect(await frame.locator("#pp h1").first().textContent()).toBe(
      readContent().work.projects[0].t,
    );
    await frame.locator(".pp-back").click();
    await expect(frame.locator("#pp")).toBeHidden();

    expect(app.errors).toEqual([]);
  });
});
