import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { viewCountPlacement } from "../../src/utils/views";

// A count under 1,000 tells a new reader few people came, so it stays hidden.
// From 1,000 it shows under the title, and never at the foot of the post.
test.describe("placement rule", () => {
  for (const [count, placement] of [
    [0, "hidden"],
    [99, "hidden"],
    [100, "hidden"],
    [999, "hidden"],
    [1000, "top"],
    [25000, "top"],
  ] as const) {
    test(`${count} views -> ${placement}`, () => {
      expect(viewCountPlacement(count)).toBe(placement);
    });
  }
});

// The layout reads public/data/analytics.json on each request, so these specs
// swap in their own counts and put back whatever was there.
test.describe("on a post", () => {
  test.describe.configure({ mode: "serial" });

  const FILE = "public/data/analytics.json";
  const POPULAR = "/blogs/taking-responsibility-for-your-ai-generated-code";
  const MODEST = "/blogs/typescript-has-a-big-problem";
  const QUIET = "/blogs/coding-is-not-for-humans";
  const NEARLY = "/blogs/the-4-pillars-of-next-gen-web-dev";
  let original: string | null = null;

  test.beforeAll(() => {
    original = fs.existsSync(FILE) ? fs.readFileSync(FILE, "utf8") : null;
    fs.mkdirSync("public/data", { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ [POPULAR]: 1500, [MODEST]: 250, [QUIET]: 42, [NEARLY]: 999 }));
  });

  test.afterAll(() => {
    if (original === null) fs.rmSync(FILE, { force: true });
    else fs.writeFileSync(FILE, original);
  });

  const header = (page) => page.locator("article > header [data-view-count]");
  const anywhere = (page) => page.locator("[data-view-count]");

  test("1,000+ views show under the title, not at the foot", async ({ page }) => {
    await page.goto(`${POPULAR}/`);
    await expect(header(page)).toHaveText("1,500 views");
    // Exactly one count on the page, so it is not also at the foot.
    await expect(anywhere(page)).toHaveCount(1);
  });

  for (const [label, path] of [
    ["250", MODEST],
    ["999", NEARLY],
  ] as const) {
    test(`${label} views show nowhere`, async ({ page }) => {
      await page.goto(`${path}/`);
      await expect(page.locator("article > header")).toBeVisible();
      await expect(anywhere(page)).toHaveCount(0);
    });
  }

  test("under 100 views show nowhere", async ({ page }) => {
    await page.goto(`${QUIET}/`);
    await expect(page.locator("[data-view-count]")).toHaveCount(0);
    await expect(page.getByText(/\bviews\b/)).toHaveCount(0);
  });
});
