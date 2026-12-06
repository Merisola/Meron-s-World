import { expect, test as base } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { AppSession } from "./helpers";
import {
  openApp,
  testUrl,
  waitForSrcdocFrame,
} from "./helpers";

const test = base.extend<{ app: AppSession }>({
  app: async ({ browser }, use) => {
    const app = await openApp(browser, testUrl("?__world=1"), {
      // Keep the real presentation (intro, camera easing, finale timing).
      // Navigation itself is adaptive, so suite timing does not depend on a
      // particular frame rate.
      reducedMotion: "no-preference",
    });
    await use(app);
    await app.context.close();
  },
});

type WorldState = {
  x: number;
  z: number;
  discovered: string[];
  openId: string | null;
  finale: boolean;
};

async function worldState(page: Page): Promise<WorldState> {
  return page.evaluate(() => {
    const state = window.__WORLD__;
    if (!state) throw new Error("test-build world hook is missing");
    return {
      x: state.x,
      z: state.z,
      discovered: state.discovered,
      openId: state.openId,
      finale: state.finale,
    };
  });
}

/**
 * Drives the real movement loop with keyboard input, using the test-only
 * position observer to decide when to stop. Camera yaw stays at zero in these
 * tests, so screen directions map directly to world axes.
 */
async function moveTo(
  page: Page,
  targetX: number,
  targetZ: number,
  tolerance = 7.5,
  timeout = 30_000,
): Promise<WorldState> {
  const held = new Set<string>();

  const setKeys = async (wanted: Set<string>) => {
    for (const key of [...held]) {
      if (!wanted.has(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    }
    for (const key of wanted) {
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
    }
  };

  const deadline = Date.now() + timeout;
  let state = await worldState(page);

  while (Date.now() < deadline) {
    const dx = targetX - state.x;
    const dz = targetZ - state.z;
    if (Math.hypot(dx, dz) <= tolerance) break;

    const wanted = new Set<string>();
    if (Math.abs(dx) > 0.8) wanted.add(dx > 0 ? "d" : "a");
    if (Math.abs(dz) > 0.8) wanted.add(dz > 0 ? "s" : "w");
    await setKeys(wanted);
    await page.waitForTimeout(60);
    state = await worldState(page);
  }

  await setKeys(new Set());
  await page.waitForTimeout(150);
  state = await worldState(page);

  const remaining = Math.hypot(targetX - state.x, targetZ - state.z);
  if (remaining > 10) {
    throw new Error(
      `did not reach (${targetX}, ${targetZ}); stopped at ` +
        `(${state.x.toFixed(1)}, ${state.z.toFixed(1)})`,
    );
  }
  return state;
}

async function expectStation(
  page: Page,
  id: string,
  heading: string,
  quest: string | RegExp,
): Promise<void> {
  await expect(page.locator("#panel")).toHaveClass(/open/);
  await expect(page.locator("#panel h2").first()).toHaveText(heading);
  await expect(page.locator("#qt")).toHaveText(quest);
  const state = await worldState(page);
  expect(state.discovered).toContain(id);
  expect(state.openId).toBe(id);
}

test.describe("the 3D world", () => {
  test("starts, switches camera views, and walks to the first station", async ({
    app,
  }) => {
    const { page } = app;

    expect(await worldState(page)).toMatchObject({
      discovered: [],
      openId: null,
      finale: false,
    });
    await expect(page.locator("#quest")).toHaveCount(1);
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(page.locator("#start h1")).toContainText("Meron");

    await page.click("#go");
    await expect(page.locator("#start")).toBeHidden();
    await expect(page.locator("#qt")).toHaveText("Discover stations 0/4");

    await page.locator('#views [data-v="top"]').click();
    await expect(page.locator('#views [data-v="top"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator('#views [data-v="chase"]')).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await page.keyboard.press("3");
    await expect(page.locator('#views [data-v="side"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.keyboard.press("1");
    await expect(page.locator('#views [data-v="chase"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await moveTo(page, 0, -20);
    await expectStation(page, "about", "Bridge HQ", "Discover stations 1/4");

    expect(app.errors).toEqual([]);
  });

  test("deep-links a project page and walks all five stations to the finale", async ({
    app,
  }) => {
    const { page } = app;

    await page.click("#go");
    await expect(page.locator("#qt")).toHaveText("Discover stations 0/4");

    await moveTo(page, 0, -20);
    await expectStation(page, "about", "Bridge HQ", "Discover stations 1/4");

    await moveTo(page, 19.02, -6.18);
    await expectStation(page, "work", "Gallery", "Discover stations 2/4");

    await page.locator('#panel .chip[data-p="0"]').click();
    await expect(page.locator("#pd h2").first()).toHaveText("Birrwise");
    await page.locator('#pd [data-open="0"]').click();

    await waitForSrcdocFrame(page);
    const projectFrame = page.frameLocator("#pv iframe");
    await expect(projectFrame.locator("#pp")).toBeVisible({ timeout: 20_000 });
    await expect(projectFrame.locator("#pp h1").first()).toHaveText("Birrwise");
    await expect(page.locator("#pv")).toBeVisible();

    await page.locator("#pv > button.btn").click();
    await expect(page.locator("#pv")).toBeHidden();
    // The station panel reopens while the player is still standing inside the
    // ring; it closes automatically once the next leg moves far enough away.
    await page.locator("#panel .x").click();

    await moveTo(page, 11.76, 16.18);
    await expectStation(page, "skills", "Skill Towers", "Discover stations 3/4");

    await moveTo(page, -11.76, 16.18);
    await expectStation(
      page,
      "proof",
      "Trophy Shelf",
      "Beacon unlocked. Find the light.",
    );

    await moveTo(page, -19.02, -6.18);
    await expect(page.locator("#qt")).toHaveText(/World complete/);
    await expect(page.locator("#panel h2").first()).toHaveText(
      "You found the beacon. Dramatic, right?",
    );
    const finished = await worldState(page);
    expect(finished.discovered).toEqual(
      expect.arrayContaining(["about", "work", "skills", "proof", "contact"]),
    );

    await expect(page.locator("#finale")).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("#finale h2")).toHaveText("THE END");

    await page.locator("#fcta").click();
    await expect(page.locator("#finale")).toBeHidden();
    await waitForSrcdocFrame(page);
    const contactFrame = page.frameLocator("#pv iframe");
    await expect(page.locator("#pv")).toBeVisible();
    await expect.poll(
      () =>
        contactFrame.locator("#contact").evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return rect.top < window.innerHeight && rect.bottom > 0;
        }),
      { timeout: 10_000 },
    ).toBe(true);

    expect(app.errors).toEqual([]);
  });
});
