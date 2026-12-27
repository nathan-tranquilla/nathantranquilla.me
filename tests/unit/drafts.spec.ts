import { test, expect } from "@playwright/test";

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
