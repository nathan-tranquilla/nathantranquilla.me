import { test, expect } from "@playwright/test";
import { postPaths } from "../helpers/posts";

// A phone is 375px wide. A bare URL in a post does not break on its own, and
// one long link was enough to make the whole Eucharist post scroll sideways.
test("no post scrolls horizontally on a 375px phone", async ({ page, request }) => {
  test.setTimeout(120_000);
  const paths = await postPaths(request);
  expect(paths.length).toBeGreaterThan(10);

  await page.setViewportSize({ width: 375, height: 812 });
  const wide: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    const { scroll, inner } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      inner: window.innerWidth,
    }));
    if (scroll > inner) wide.push(`${path} -> ${scroll}px`);
  }
  expect(wide).toEqual([]);
});

// Square corners, no shadows: the design system. A post's block quote is a
// hairline rule and the reading serif, not a rounded, shaded, italic card.
test("a block quote in a post is square, flat and upright", async ({ page }) => {
  await page.goto("/blogs/the-reality-of-rescript-optimization-claims/");
  const quote = page.locator(".blog-body blockquote").first();
  await expect(quote).toBeVisible();
  const style = await quote.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      radius: [
        s.borderTopLeftRadius,
        s.borderTopRightRadius,
        s.borderBottomRightRadius,
        s.borderBottomLeftRadius,
      ],
      shadow: s.boxShadow,
      background: s.backgroundImage,
      fontStyle: s.fontStyle,
    };
  });
  expect(style).toEqual({
    radius: ["0px", "0px", "0px", "0px"],
    shadow: "none",
    background: "none",
    fontStyle: "normal",
  });
});
