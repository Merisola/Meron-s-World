import { expect, test as base } from "@playwright/test";
import type { AppSession } from "./helpers";
import { openApp, testUrl, waitForSrcdocFrame } from "./helpers";

const ENDPOINT = "https://backend.test/functions/v1/send-contact-email";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, apikey",
};

const test = base.extend<{ app: AppSession }>({
  app: async ({ browser }, use) => {
    const app = await openApp(
      browser,
      testUrl(`?__backend=${encodeURIComponent(ENDPOINT)}`),
    );
    await use(app);
    await app.context.close();
  },
});

async function openForm(app: AppSession) {
  await app.page.click("#alt");
  const frame = await waitForSrcdocFrame(app.page);
  await frame.locator("#cf").scrollIntoViewIfNeeded();
  return frame;
}

async function mockEndpoint(
  app: AppSession,
  onPost: (route: import("@playwright/test").Route) => Promise<void>,
): Promise<{ calls: () => number }> {
  let calls = 0;
  await app.context.route(ENDPOINT, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    calls += 1;
    await onPost(route);
  });
  return { calls: () => calls };
}

async function fillValid(frame: Awaited<ReturnType<typeof openForm>>) {
  await frame.locator('input[name="n"]').fill("Ada Lovelace");
  await frame.locator('input[name="e"]').fill("ada@example.com");
  await frame.locator('textarea[name="m"]').fill("I would like to build a bridge.");
}

async function makeOldEnough(
  frame: Awaited<ReturnType<typeof openForm>>,
  ms = 3000,
) {
  await frame.locator('input[name="t"]').evaluate((node, age) => {
    (node as HTMLInputElement).value = String(Date.now() - Number(age));
  }, ms);
}

test.describe("contact form", () => {
  test("posts the form to the configured endpoint and shows success", async ({
    app,
  }) => {
    let body: any = null;
    const mock = await mockEndpoint(app, async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ ok: true, id: "test-id" }),
      });
    });

    const frame = await openForm(app);
    await fillValid(frame);
    await makeOldEnough(frame);
    await frame.locator('#cf button[type="submit"]').click();

    await expect(frame.locator("#cs")).toHaveText(/Message sent/);
    expect(mock.calls()).toBe(1);
    expect(body.name).toBe("Ada Lovelace");
    expect(body.email).toBe("ada@example.com");
    expect(body.message).toContain("bridge");
    expect(body.website).toBe("");
    expect(typeof body.t).toBe("number");
    await expect(frame.locator('input[name="n"]')).toHaveValue("");
  });

  test("rejects an empty form without calling the backend", async ({ app }) => {
    const mock = await mockEndpoint(app, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ ok: true }),
      });
    });

    const frame = await openForm(app);
    await frame.locator('#cf button[type="submit"]').click();

    await expect(frame.locator("#cs")).toHaveText(
      "Please fill in the highlighted fields.",
    );
    expect(mock.calls()).toBe(0);
  });

  test("silently accepts a filled honeypot without sending", async ({ app }) => {
    const mock = await mockEndpoint(app, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ ok: true }),
      });
    });

    const frame = await openForm(app);
    await fillValid(frame);
    await makeOldEnough(frame);
    await frame.locator('input[name="website"]').evaluate((node) => {
      (node as HTMLInputElement).value = "definitely-a-bot";
    });
    await frame.locator('#cf button[type="submit"]').click();

    await expect(frame.locator("#cs")).toHaveText(/Message sent/);
    expect(mock.calls()).toBe(0);
  });

  test("rejects a submit that is too fast", async ({ app }) => {
    const mock = await mockEndpoint(app, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ ok: true }),
      });
    });

    const frame = await openForm(app);
    await fillValid(frame);
    // Set the time-trap and submit in the same task. Clicking would add
    // Playwright's actionability delay, which can exceed the 2.5s threshold
    // on a loaded machine and turn this into a race.
    await frame.locator('#cf button[type="submit"]').evaluate((button) => {
      const form = (button as HTMLButtonElement).form!;
      const started = form.elements.namedItem("t") as HTMLInputElement;
      started.value = String(Date.now());
      form.requestSubmit();
    });

    await expect(frame.locator("#cs")).toHaveText(/take a moment/);
    expect(mock.calls()).toBe(0);
  });

  test("keeps the form values when the backend rate-limits", async ({ app }) => {
    const mock = await mockEndpoint(app, async (route) => {
      await route.fulfill({
        status: 429,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ ok: false, error: "rate_limited" }),
      });
    });

    const frame = await openForm(app);
    await fillValid(frame);
    await makeOldEnough(frame);
    await frame.locator('#cf button[type="submit"]').click();

    await expect(frame.locator("#cs")).toHaveText(/Too many messages/);
    expect(mock.calls()).toBe(1);
    await expect(frame.locator('input[name="n"]')).toHaveValue("Ada Lovelace");
  });
});
