import { test, expect, type Page } from "@playwright/test";

// UI library: ReadingProgress. On a post at phone width, a thin bar flush
// under the sticky header fills left to right as the reader scrolls through
// the article text. Empty at the top, full when the end of the text reaches
// the bottom of the screen; the comments and footer below do not count.
// Phone only for now: hidden at md and up.
const POST = "/blogs/from-the-brethren-to-orthodoxy/";
const PHONE = { width: 390, height: 844 };
const BAR = '[data-ui="reading-progress"]';

// The bar's fill, read off its transform: scaleX(p) is matrix(p, 0, 0, 1, 0, 0).
const fill = (page: Page) =>
  page.locator(`${BAR} [data-reading-progress-fill]`).evaluate((el) => {
    const t = getComputedStyle(el).transform;
    if (t === "none") return 1;
    return Number(t.match(/matrix\(([^,]+)/)![1]);
  });

// Where the article text starts and ends, in document coordinates, and the
// scroll position at which its end meets the bottom of the screen.
const geometry = (page: Page) =>
  page.evaluate(() => {
    const body = document.querySelector("article .blog-body")!.getBoundingClientRect();
    const header = document.querySelector("body header")!.getBoundingClientRect();
    return {
      top: body.top + scrollY,
      bottom: body.bottom + scrollY,
      header: header.height,
      viewport: innerHeight,
      end: body.bottom + scrollY - innerHeight,
      maxScroll: document.documentElement.scrollHeight - innerHeight,
    };
  });

const scrollTo = async (page: Page, y: number) => {
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 1, y);
};

test.describe("progress, the pure function", () => {
  // compiled from ReadingProgress.res by rake test
  let progress: (a: Record<string, number>) => number;
  test.beforeAll(async () => {
    ({ progress } = await import("../../src/components/ui/ReadingProgress.res.mjs"));
  });
  const args = { top: 1000, bottom: 5000, scrollY: 0, viewport: 800, offset: 75 };

  test("is 0 before the text starts under the header", () => {
    expect(progress({ ...args, scrollY: 0 })).toBe(0);
    expect(progress({ ...args, scrollY: 925 })).toBe(0);
  });

  test("is 1 once the end of the text reaches the bottom of the screen, and never more", () => {
    expect(progress({ ...args, scrollY: 4200 })).toBe(1);
    expect(progress({ ...args, scrollY: 9000 })).toBe(1);
  });

  test("is proportional in between", () => {
    // from 925 (top under the header) to 4200 (end at the screen's bottom)
    expect(progress({ ...args, scrollY: 925 + (4200 - 925) / 2 })).toBeCloseTo(0.5, 5);
  });

  test("is full for text shorter than the screen", () => {
    expect(progress({ ...args, bottom: 1200 })).toBe(1);
  });
});

test.describe("on a post at phone width", () => {
  test.use({ viewport: PHONE });

  test.beforeEach(async ({ page }) => {
    await page.goto(POST);
  });

  test("sits flush under the header and stays there while scrolling", async ({ page }) => {
    const bar = page.locator(BAR);
    await expect(bar).toBeVisible();
    const flush = async () => {
      const headerBottom = (await page.locator("body header").first().boundingBox())!;
      const box = (await bar.boundingBox())!;
      expect(box.y).toBeCloseTo(headerBottom.y + headerBottom.height, 0);
      expect(box.width).toBeCloseTo(PHONE.width, 0);
    };
    await flush();
    const { end } = await geometry(page);
    await scrollTo(page, end / 2);
    await expect(bar).toBeInViewport();
    await flush();
  });

  test("is empty at the top, half way in the middle, full at the end of the text", async ({ page }) => {
    const g = await geometry(page);
    expect(await fill(page)).toBeCloseTo(0, 2);

    const start = g.top - g.header;
    await scrollTo(page, start + (g.end - start) / 2);
    await expect.poll(() => fill(page)).toBeCloseTo(0.5, 1);

    await scrollTo(page, g.end);
    // the comments and footer are still below: the page scrolls further
    expect(g.maxScroll).toBeGreaterThan(g.end + 100);
    await expect.poll(() => fill(page)).toBeCloseTo(1, 2);

    await scrollTo(page, g.maxScroll);
    await expect.poll(() => fill(page)).toBe(1);
  });

  test("fills in step with scrolling, without easing", async ({ page }) => {
    const bar = page.locator(`${BAR} [data-reading-progress-fill]`);
    // an eased transform would trail the scroll
    await expect(bar).toHaveCSS("transition-duration", "0s");
    const g = await geometry(page);
    const start = g.top - g.header;
    let last = -1;
    for (const f of [0.1, 0.25, 0.4, 0.6, 0.75, 0.9]) {
      await scrollTo(page, start + (g.end - start) * f);
      // one animation frame later it is where the scroll is
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const now = await fill(page);
      expect(now).toBeCloseTo(f, 1);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
  });

  test("is one flat line: thin, square, no shadow, in the link colour", async ({ page }) => {
    const bar = page.locator(BAR);
    const box = (await bar.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(2);
    expect(box.height).toBeLessThanOrEqual(4);
    const line = page.locator(`${BAR} [data-reading-progress-fill]`);
    for (const el of [bar, line]) {
      await expect(el).toHaveCSS("box-shadow", "none");
      await expect(el).toHaveCSS("border-radius", "0px");
    }
    await expect(line).toHaveCSS("background-color", "rgb(26, 111, 168)");
    await expect(line).toHaveCSS("transform-origin", "0px 1.5px");
  });

  test("takes no space: the header and the post do not move", async ({ page }) => {
    const boxes = () =>
      page.evaluate(() =>
        ["body header", "article .post-title", "article .blog-body"].map((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height];
        })
      );
    await expect(page.locator(BAR)).toBeVisible();
    const withBar = await boxes();
    await page.evaluate((sel) => document.querySelector(sel)!.remove(), BAR);
    expect(await boxes()).toEqual(withBar);
  });
});

test.describe("in dark mode", () => {
  test.use({ viewport: PHONE, colorScheme: "dark" });

  test("is visible against the header and the page", async ({ page }) => {
    await page.goto(POST);
    // empty at the top, so scroll part way in to have a line to see
    await scrollTo(page, (await geometry(page)).end / 2);
    const line = page.locator(`${BAR} [data-reading-progress-fill]`);
    await expect(line).toBeVisible();
    const { color, ground } = await line.evaluate((el) => ({
      color: getComputedStyle(el).backgroundColor,
      ground: getComputedStyle(document.body).backgroundColor,
    }));
    // the dark-mode link colour, the yellow field
    expect(color).toBe("rgb(240, 236, 168)");
    expect(color).not.toBe(ground);
  });
});

test.describe("where it does not appear", () => {
  test.use({ viewport: PHONE });

  for (const url of ["/", "/blogs/", "/portfolio/"]) {
    test(`not on ${url}`, async ({ page }) => {
      await page.goto(url);
      await expect(page.locator(BAR)).toHaveCount(0);
    });
  }

  test("not on a post at desktop width", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST);
    await expect(page.locator(BAR)).toHaveCount(1);
    await expect(page.locator(BAR)).toBeHidden();
  });
});

test("the /ui showcase shows a sample", async ({ page }) => {
  await page.goto("/ui");
  const sample = page.locator(BAR);
  await expect(sample).toBeVisible();
  // a specimen in the page, not a bar pinned to the top of the screen
  await expect(sample).not.toHaveCSS("position", "fixed");
});
