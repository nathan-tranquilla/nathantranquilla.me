import { test, expect, type Page } from "@playwright/test";

// Intent (2026-12-17): a reader can copy a link to any h2/h3 in a post, and
// opening that link lands with the heading in view. Each post heading ends in
// a small "#" link (rehype-autolink-headings, astro.config.mjs; styles in
// src/components/ui/prose.css; copy script in src/layouts/Blog.astro).

const POST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";
const QUESTION_1 = "question-1";
const FIRST_SOURCE = "paul-about-55-1-corinthians-1016";

const sectionLink = (page: Page, id: string) => page.locator(`.blog-body #${id} a[data-section-link]`);

// The heading's own words, without the "#" control.
const headingText = (page: Page, id: string) =>
  page.locator(`.blog-body #${id}`).evaluate((h) => {
    const clone = h.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("[data-section-link]").forEach((a) => a.remove());
    return clone.textContent!.trim();
  });

test("existing heading ids are unchanged", async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator(`.blog-body h2#${QUESTION_1}`)).toHaveCount(1);
  await expect(page.locator(`.blog-body h3#${FIRST_SOURCE}`)).toHaveCount(1);
});

test("every post h2 and h3 ends in a '#' link to itself, named for the section", async ({ page }) => {
  await page.goto(POST);
  const headings = await page.locator(".blog-body :is(h2, h3)").evaluateAll((hs) =>
    hs.map((h) => {
      const a = h.querySelector("a[data-section-link]");
      return {
        id: h.id,
        href: a?.getAttribute("href") ?? null,
        last: h.lastElementChild === a,
        text: a?.textContent?.trim() ?? null,
      };
    })
  );
  expect(headings.length).toBeGreaterThan(20);
  for (const h of headings) {
    expect(h, h.id).toEqual({ id: h.id, href: `#${h.id}`, last: true, text: "#" });
  }
  const link = sectionLink(page, QUESTION_1);
  await expect(link).toHaveAccessibleName("Link to section: Question 1");
  await expect(link).toHaveCSS("font-family", /^"?IBM Plex Mono/);
});

test("the '#' text does not leak into the heading's words", async ({ page }) => {
  await page.goto(POST);
  expect(await headingText(page, QUESTION_1)).toBe("Question 1");
});

test("guides, which are not posts, get no section links", async ({ page }) => {
  await page.goto("/guides/website-buyers-guide/");
  await expect(page.locator("h2, h3").first()).toBeAttached();
  await expect(page.locator("[data-section-link]")).toHaveCount(0);
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });

  test("the '#' is hidden until its heading is hovered", async ({ page }) => {
    await page.goto(POST);
    const link = sectionLink(page, QUESTION_1);
    await expect(link).toHaveCSS("opacity", "0");
    await page.locator(`#${QUESTION_1}`).hover();
    await expect(link).toHaveCSS("opacity", "1");
  });

  test("the '#' shows when reached by keyboard", async ({ page }) => {
    await page.goto(POST);
    const link = sectionLink(page, QUESTION_1);
    await expect(link).toHaveCSS("opacity", "0");
    await link.focus();
    await expect(link).toHaveCSS("opacity", "1");
  });

  test.describe("copying", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });

    test("copies the full section URL, confirms with the toast, and sets the hash", async ({ page, baseURL }) => {
      await page.goto(POST);
      await page.waitForLoadState("networkidle");
      // hovering scrolls the heading into view; measure after that
      await page.locator(`#${QUESTION_1}`).hover();
      const before = await page.evaluate(() => scrollY);
      await sectionLink(page, QUESTION_1).click();

      const toast = page.locator("[data-share-toast]");
      await expect(toast).toBeVisible();
      await expect(toast).toHaveText("Link copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}${POST}#${QUESTION_1}`);
      expect(await page.evaluate(() => location.hash)).toBe(`#${QUESTION_1}`);
      // the default jump to the anchor is prevented: the reader stays put
      expect(await page.evaluate(() => scrollY)).toBe(before);
    });
  });

  test("opening a section URL leaves the heading below the sticky header", async ({ page }) => {
    await page.goto(`${POST}#${QUESTION_1}`);
    await page.evaluate(() => document.fonts.ready);
    const { header, heading } = await page.evaluate((id) => ({
      header: document.querySelector("body > header, header.sticky")!.getBoundingClientRect().bottom,
      heading: document.getElementById(id)!.getBoundingClientRect().top,
    }), QUESTION_1);
    expect(header).toBeGreaterThan(0);
    expect(heading).toBeGreaterThanOrEqual(header);
  });

  test("an h3 section URL also lands below the header", async ({ page }) => {
    await page.goto(`${POST}#${FIRST_SOURCE}`);
    await page.evaluate(() => document.fonts.ready);
    const { header, heading } = await page.evaluate((id) => ({
      header: document.querySelector("body > header, header.sticky")!.getBoundingClientRect().bottom,
      heading: document.getElementById(id)!.getBoundingClientRect().top,
    }), FIRST_SOURCE);
    expect(heading).toBeGreaterThanOrEqual(header);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true });

  test("the '#' is always visible", async ({ page }) => {
    await page.goto(POST);
    const link = sectionLink(page, QUESTION_1);
    await expect(link).toBeVisible();
    await expect(link).toHaveCSS("opacity", "1");
  });
});

test("the /ui prose sample shows the '#' on its headings", async ({ page }) => {
  await page.goto("/ui");
  const sample = page.locator('[data-ui-section="prose"]');
  await expect(sample.locator(".blog-body h2 a[data-section-link]")).toHaveCount(1);
  await expect(sample.locator(".blog-body h3 a[data-section-link]")).toHaveCount(1);
});
