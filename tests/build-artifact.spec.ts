import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { expect, test } from "@playwright/test";
import {
  CONTENT_JSON,
  PLAIN_HTML,
  TEST_HTML,
  DIST_HTML,
  distUrl,
  normalizeNewlines,
  openApp,
  readContent,
  sha256,
  testUrl,
} from "./helpers";

function scriptElements(html: string) {
  const { document } = parseHTML(html);
  return {
    document,
    scripts: [...document.querySelectorAll("script")],
  };
}

test.describe("build artifacts", () => {
  test("production is one standalone HTML file with no test-only surface", () => {
    const html = readFileSync(DIST_HTML, "utf8");
    const { document, scripts } = scriptElements(html);

    expect(scripts).toHaveLength(2);
    expect((html.match(/<\/script/gi) || []).length).toBe(2);

    const styles = [...document.querySelectorAll("style")];
    expect(styles.length).toBeGreaterThanOrEqual(1);
    const css = styles.map((style) => style.textContent || "").join("\n");
    expect(css).toContain("--ink");
    expect(css).toContain(".hud");
    expect(css).not.toContain("@tailwind");
    expect(css).not.toContain("/src/");

    const localStylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(
      (link) => !/^https?:/i.test(link.getAttribute("href") || ""),
    );
    expect(localStylesheets).toHaveLength(0);
    expect(html).not.toContain("/src/");
    expect(html).not.toContain("__PLAIN_TEMPLATE__");
    expect(html).not.toContain("__WORLD__");
    expect(html).not.toContain('name="build-mode"');

    const ui = document.querySelector("#ui");
    expect(ui).not.toBeNull();
    expect(ui!.children.length).toBe(0);

    const content = document.querySelector("#content");
    expect(content).not.toBeNull();
    expect(content!.getAttribute("type")).toBe("application/json");
    const parsed = JSON.parse(content!.textContent || "null");
    expect(parsed).toEqual(readContent());
    expect(parsed.work.projects).toHaveLength(3);
    expect(parsed.facts).toHaveLength(7);
    expect(JSON.parse(readFileSync(CONTENT_JSON, "utf8"))).toEqual(parsed);
  });

  test("test build is banner-stamped and carries the test-only hook", () => {
    const html = readFileSync(TEST_HTML, "utf8");
    const { document, scripts } = scriptElements(html);

    expect(html).toContain('name="build-mode" content="test"');
    expect(html).toContain("__PLAIN_TEMPLATE__");
    expect(html).toContain("__WORLD__");
    expect(scripts).toHaveLength(2);
    expect((html.match(/<\/script/gi) || []).length).toBe(2);

    const localStylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(
      (link) => !/^https?:/i.test(link.getAttribute("href") || ""),
    );
    expect(localStylesheets).toHaveLength(0);
  });

  test("test build exposes the exact plain template; production does not", async ({
    browser,
  }) => {
    const production = await openApp(browser, distUrl());
    try {
      const hook = await production.page.evaluate(
        () => (window as any).__PLAIN_TEMPLATE__,
      );
      expect(hook).toBeUndefined();
    } finally {
      await production.context.close();
    }

    const testBuild = await openApp(browser, testUrl("?__plain=1"));
    try {
      const hook = await testBuild.page.evaluate(
        () => (window as any).__PLAIN_TEMPLATE__ as string,
      );
      expect(typeof hook).toBe("string");

      const expected = sha256(
        normalizeNewlines(readFileSync(PLAIN_HTML, "utf8")),
      );
      expect(sha256(normalizeNewlines(hook))).toBe(expected);

      await expect(
        testBuild.page.locator('meta[name="build-mode"]'),
      ).toHaveAttribute("content", "test");
      expect(testBuild.errors).toEqual([]);
    } finally {
      await testBuild.context.close();
    }
  });
});
