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

  test("the contents list is compact: no bullets, tight rows", async ({ page }) => {
    await page.goto(URL);
    const li = page.locator(".blog-body nav[aria-label='Contents'] li").first();
    await expect(li).toHaveCSS("margin-bottom", "4px");
    await expect(li).toHaveCSS("padding-left", "0px");
    const marker = await li.evaluate((el) => getComputedStyle(el, "::before").content);
    expect(["none", "normal"]).toContain(marker);
  });

  test("the contents list runs in two columns, on desktop and on a phone", async ({ page }) => {
    const ul = page.locator(".blog-body nav[aria-label='Contents'] ul");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(URL);
    await expect(ul).toHaveCSS("column-count", "2");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(ul).toHaveCSS("column-count", "2");
  });

  test("the opening paragraph keeps the lead style below the contents", async ({ page }) => {
    await page.goto(URL);
    const lead = page.locator(".blog-body > nav[aria-label='Contents'] + p");
    await expect(lead).toHaveCSS("font-size", "22px");
  });
});
