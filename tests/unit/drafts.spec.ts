import { test, expect } from "@playwright/test";
import fs from "node:fs";

// Intent (2026-12-27): every draft in the root drafts/ folder can be read on
// the live site at /drafts/<slug>/, styled exactly like a published post, with
// a plain list at /drafts/. Drafts appear nowhere else, are noindex, carry no
// comment box, no Share buttons and no analytics.

const DRAFTS = [
  { slug: "harvesting-your-best-engineers-feedback", title: "Harvesting Your Best Engineers' Feedback" },
  { slug: "so-it-begins-the-end-of-typescript", title: "So It Begins... The End Of TypeScript's Dominance" },
];

test.describe("each draft", () => {
  for (const { slug, title } of DRAFTS) {
    test(`${slug} renders at /drafts/${slug}/ with the post layout`, async ({ page }) => {
      const res = await page.goto(`/drafts/${slug}/`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("article header h1.post-title")).toHaveText(title);
      // the post layout's byline and body, with the draft's own words in it
      await expect(page.locator('article header [data-ui="post-meta"]')).toBeVisible();
      await expect(page.locator("article .blog-body p").first()).not.toBeEmpty();
      // through the layout exactly once
      await expect(page.locator("main article")).toHaveCount(1);
      await expect(page.locator("main h1")).toHaveCount(1);
    });
  }
});

test("the drafts index lists every draft, linked to its page", async ({ page }) => {
  const res = await page.goto("/drafts/");
  expect(res?.status()).toBe(200);
  for (const { slug, title } of DRAFTS) {
    // a PostEntry row: the link holds the title and the byline
    await expect(page.locator(`main a[href="/drafts/${slug}/"] h2`)).toHaveText(title);
  }
});

const PAGES = ["/drafts/", ...DRAFTS.map(({ slug }) => `/drafts/${slug}/`)];
// a published post, to show each check tells the two apart
const POST = "/blogs/coding-is-not-for-humans/";

test.describe("every drafts page", () => {
  for (const path of PAGES) {
    test(`${path} asks not to be indexed or followed`, async ({ page }) => {
      await page.goto(path);
      const robots = page.locator('meta[name="robots"]');
      await expect(robots).toHaveCount(1);
      await expect(robots).toHaveAttribute("content", "noindex, nofollow");
    });
  }
});

test("a published post is still indexed", async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index, follow/);
});

const GISCUS = 'script[src="https://giscus.app/client.js"]';
const SHARE = "button[data-share]";

test.describe("each draft's chrome", () => {
  for (const { slug } of DRAFTS) {
    test(`${slug} has no comment box and no Share button`, async ({ page }) => {
      await page.goto(`/drafts/${slug}/`);
      // a Giscus comment would open a public GitHub discussion
      await expect(page.locator(GISCUS)).toHaveCount(0);
      await expect(page.locator(SHARE)).toHaveCount(0);
      await expect(page.getByRole("button", { name: /share/i })).toHaveCount(0);
    });

    test(`${slug} is labelled a draft above its title`, async ({ page }) => {
      await page.goto(`/drafts/${slug}/`);
      const label = page.locator('article header [data-draft-label] [data-ui="tag"]');
      await expect(label).toHaveText("DRAFT");
      const [labelBox, titleBox] = [await label.boundingBox(), await page.locator("article header h1").boundingBox()];
      expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(titleBox!.y);
    });
  }
});

test("a published post keeps its comment box and Share button, and no draft label", async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator(GISCUS)).toHaveCount(1);
  await expect(page.locator(SHARE)).toHaveCount(1);
  await expect(page.locator("[data-draft-label]")).toHaveCount(0);
});

// Neither draft quotes a source yet; the dev-only fixture renders quotes
// through the post layout with the draft flag (src/dev/draft-fixture.astro).
test("a draft's quotes have no Share button", async ({ page }) => {
  await page.goto("/ui/draft-fixture");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("article figure[data-quote]").first()).toBeVisible();
  await expect(page.locator("button[data-quote-share]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /share/i })).toHaveCount(0);
});

test("the same quotes on a published page keep their Share buttons", async ({ page }) => {
  await page.goto("/ui/quote-fixtures");
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[data-fixture="markdown"] button[data-quote-share]').first()).toBeVisible();
});

// Analytics and the sitemap exist only in a build (gtag is left out under
// `astro dev`), so these read what rake test built into dist/.
const built = (path: string) => fs.readFileSync(`dist${path}index.html`, "utf8");
const GTAG = "googletagmanager.com/gtag";

test.describe("every built drafts page", () => {
  for (const path of PAGES) {
    test(`${path} loads no analytics`, () => {
      expect(built(path)).not.toContain(GTAG);
      expect(built(path)).not.toContain("G-MCZFYVP6CG");
    });
  }
});

test("a built post still loads analytics", () => {
  expect(built(POST)).toContain(GTAG);
});
