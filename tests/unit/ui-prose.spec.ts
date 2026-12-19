import { test, expect } from "@playwright/test";

// UI library: Prose (src/components/ui/prose.css). The /ui page renders a
// sample post inside the same wrappers a post uses, so the post typography
// can be judged in one place, in both colour schemes.
const POST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";
const SECTION = '[data-ui-section="prose"]';

test("the /ui showcase has a post typography sample", async ({ page }) => {
  await page.goto("/ui");
  const prose = page.locator(SECTION);
  await expect(prose).toHaveCount(1);
  for (const sel of [".blog-post article > header h1", ".blog-body h2", ".blog-body h3", ".blog-body blockquote"]) {
    await expect(prose.locator(sel).first(), sel).toBeVisible();
  }
});

// The sample's title must come from the library, not a hand copy of the
// post's classes: the two look the same at both breakpoints.
for (const width of [375, 1280]) {
  test(`the sample title looks like a post title at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const look = (el: Element) => {
      const c = getComputedStyle(el);
      return [c.fontFamily, c.fontSize, c.fontWeight, c.lineHeight, c.color, c.marginBottom];
    };
    await page.goto("/ui");
    await expect(page.locator(`${SECTION} article > header h1`)).toHaveCount(1);
    const fromUi = await page.locator(`${SECTION} article > header h1`).evaluate(look);
    await page.goto(POST);
    const fromPost = await page.locator("article > header h1").evaluate(look);
    expect(fromUi).toEqual(fromPost);
    expect(await page.locator("article > header h1").getAttribute("class")).toContain("post-title");
  });
}

// The /ui sample shows a quote with its source caption, styled as in the post.
test("the sample quote's source caption looks like the post's", async ({ page }) => {
  const look = (el: Element) => {
    const c = getComputedStyle(el);
    const f = el.closest("figure")!;
    const fc = getComputedStyle(f);
    return [c.fontFamily, c.fontSize, c.lineHeight, c.fontStyle, c.textAlign, c.margin, fc.borderLeft, fc.padding, fc.margin];
  };
  await page.goto("/ui");
  const cap = page.locator(`${SECTION} figure[data-quote] > figcaption`);
  await expect(cap).toHaveCount(1);
  const fromUi = await cap.evaluate(look);
  await page.goto(POST);
  const fromPost = await page.locator(".blog-body figure[data-quote] > figcaption").first().evaluate(look);
  expect(fromUi).toEqual(fromPost);
});

// The quote's Share control (send a quote, 2026-12-19) is in the library: the
// /ui sample's caption ends with one, at rest and on a phone, looking as the
// post's does.
for (const width of [375, 1280]) {
  test(`the sample quote's Share control looks like the post's at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const look = (el: Element) => {
      const c = getComputedStyle(el);
      return [c.fontFamily, c.fontSize, c.color, c.opacity, c.textTransform, c.letterSpacing, c.textDecorationLine, c.borderTopWidth, c.borderBottomWidth, c.borderBottomStyle, c.display, c.backgroundColor];
    };
    await page.goto("/ui");
    await page.mouse.move(0, 0);
    const share = page.locator(`${SECTION} figure[data-quote] > figcaption > button[data-quote-share]`);
    await expect(share).toHaveCount(1);
    await expect(share).toHaveText("Share");
    const fromUi = await share.evaluate(look);
    await page.goto(POST);
    await page.waitForLoadState("networkidle");
    await page.mouse.move(0, 0);
    const fromPost = await page.locator(".blog-body figure[data-quote] button[data-quote-share]").first().evaluate(look);
    expect(fromUi).toEqual(fromPost);
  });
}

// The /ui sample's Share control reads in title case and ends with the same
// aria-hidden share icon, about a cap high; its name is unchanged.
test("the sample quote's Share control reads Share with one hidden share icon", async ({ page }) => {
  await page.goto("/ui");
  const share = page.locator(`${SECTION} figure[data-quote] > figcaption > button[data-quote-share]`);
  await share.scrollIntoViewIfNeeded();
  const look = await share.evaluate((b) => {
    const svgs = b.querySelectorAll("svg");
    const s = svgs[0];
    return {
      transform: getComputedStyle(b).textTransform,
      rendered: (b as HTMLElement).innerText.trim(),
      svgs: svgs.length,
      hidden: s?.getAttribute("aria-hidden"),
      fontSize: parseFloat(getComputedStyle(b).fontSize),
      height: s ? s.getBoundingClientRect().height : 0,
    };
  });
  expect(look.transform).toBe("none");
  expect(look.rendered).toBe("Share");
  expect(look.svgs).toBe(1);
  expect(look.hidden).toBe("true");
  expect(Math.abs(look.height - look.fontSize * 0.7)).toBeLessThan(2.5);
  await expect(share).toHaveAccessibleName("Share quote: Paul, 1 Corinthians 10:16");
});
