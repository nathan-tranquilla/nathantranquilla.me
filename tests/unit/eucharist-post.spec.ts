import { test, expect } from "@playwright/test";

const URL = "/blogs/the-eucharist-six-questions-with-patristic-sources/";

test.describe("The Eucharist post", () => {
  test("renders the summary and all six questions", async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The Eucharist: Six Questions With Patristic Sources"
    );
    const h2s = await page.locator("article h2, main h2").allTextContents();
    expect(h2s.map((t) => t.trim())).toContain("Summary");
    const questions = h2s.map((t) => t.trim()).filter((t) => /^Question \d\./.test(t));
    expect(questions.map((q) => q.slice(0, 11))).toEqual(
      [1, 2, 3, 4, 5, 6].map((n) => `Question ${n}.`)
    );
  });

  test("is filed under Theology, not Web Development", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator('meta[property="article:section"]')).toHaveAttribute("content", "Theology");
  });

  test("links its sources with absolute http(s) URLs", async ({ page }) => {
    await page.goto(URL);
    const hrefs = await page
      .locator("main a[href^='http']")
      .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href));
    const external = hrefs.filter((h) => !h.startsWith("https://nathantranquilla.me"));
    expect(external.length).toBeGreaterThan(20);
    for (const h of external) expect(() => new globalThis.URL(h)).not.toThrow();
  });
});
