import { test, expect } from "@playwright/test";

// /ui shows Quote (with and without a note) and SectionHeading (h2 and h3),
// and a short guide to writing a quote and its source in a new post.

const SECTION = '[data-ui-section="quote"]';

test("/ui shows Quote with and without a note, live", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/ui");
  const figures = page.locator(`${SECTION} figure[data-quote]`);
  await expect(figures).toHaveCount(2);
  await expect(figures.nth(0).locator("figcaption")).toContainText(/\(.+\)/);
  await expect(figures.nth(1).locator("figcaption")).not.toContainText("(");
  // each source link opens the source at the passage, highlighted
  await expect(figures.nth(1).locator("figcaption a")).toHaveAttribute(
    "href",
    "https://bkv.unifr.ch/works/cpg-1753/versions/the-teaching-of-the-twelve-apostles/divisions/11#:~:text=but%20to%20us%20Thou,eternal%20through%20Thy%20Servant"
  );
  // wired by share.ts: visible, not the hidden no-JS state
  await expect(figures.nth(0).getByRole("button", { name: /^Share quote: / })).toBeVisible();
});

test("/ui shows SectionHeading at h2 and h3", async ({ page }) => {
  await page.goto("/ui");
  await expect(page.locator(`${SECTION} h2 > a[data-section-link]`)).toHaveCount(1);
  await expect(page.locator(`${SECTION} h3 > a[data-section-link]`)).toHaveCount(1);
});

test("/ui has a guide to writing a quote and its source in a post", async ({ page }) => {
  await page.goto("/ui");
  const guide = page.locator(`${SECTION} [data-ui-guide="quote"]`);
  await expect(guide).toContainText("How to write a quote in a post");
  await expect(guide).toContainText("> ");
  await expect(guide).toContainText("Source: ");
  await expect(guide).toContainText("Theology");
  await expect(guide).toContainText("quoteSources");
  await expect(guide).toContainText("<Quote author=");
  await expect(guide).toContainText("<SectionHeading level={2}>");
  // the source link's highlight, and how to override it or switch it off
  await expect(guide).toContainText("#:~:text=");
  await expect(guide).toContainText("bare #");
  await expect(guide).toContainText("rake sources");
});
