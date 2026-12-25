import { test, expect } from "@playwright/test";

const URL = "/blogs/from-the-brethren-to-orthodoxy/";

test.describe("From the Brethren to Orthodoxy post", () => {
  test("opens with a table of contents linking every section, in order", async ({ page }) => {
    await page.goto(URL);
    const toc = page.locator(".blog-body nav[aria-label='Contents']");
    await expect(toc).toHaveCount(1);
    // It comes before the first section heading.
    const before = await toc.evaluate((nav) => {
      const h2 = document.querySelector(".blog-body h2")!;
      return !!(nav.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(before).toBe(true);
    const links = await toc.locator("a").evaluateAll((as) =>
      as.map((a) => ({ href: a.getAttribute("href"), text: (a.textContent ?? "").trim() }))
    );
    const sections = await page.locator(".blog-body h2").evaluateAll((hs) =>
      hs.map((h) => ({ href: `#${h.id}`, text: (h.textContent ?? "").trim() }))
    );
    expect(sections.length).toBeGreaterThan(5);
    expect(links).toEqual(sections);
  });

  test("a contents link scrolls to its section", async ({ page }) => {
    await page.goto(URL);
    await page.locator(".blog-body nav[aria-label='Contents'] a", { hasText: "The Diagnosis" }).click();
    await expect(page).toHaveURL(/#the-diagnosis$/);
    await expect(page.locator("#the-diagnosis")).toBeInViewport();
  });
});
