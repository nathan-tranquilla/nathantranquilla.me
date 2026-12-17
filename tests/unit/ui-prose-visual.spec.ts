import { test, expect } from "@playwright/test";

// Pictures of the post typography sample on /ui (src/components/ui/prose.css)
// at phone and desktop widths, light and dark. The number checks in
// post-typography.spec.ts hold the heading scale; these catch the rest of a
// change to how a post reads: spacing, rules, quotes, lists, colours.
//
// Baselines live in tests/unit/ui-prose-visual.spec.ts-snapshots/. After an
// intended change to prose.css or the /ui sample, regenerate them, look at
// every new PNG, and commit them with the change:
//
//   flox activate -- pnpm exec playwright test tests/unit/ui-prose-visual.spec.ts --update-snapshots
//
// They were generated on Linux; another OS (or another font rasteriser)
// renders text differently and needs its own baselines.
//
// They run locally only. `rake ship` runs the suite on this machine before
// every push; the deploy workflow's runner draws text slightly differently and
// would fail a pixel comparison with nothing actually wrong.
test.skip(!!process.env.CI, "visual baselines are local-only; see comment above");

for (const width of [375, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`post typography at ${width}px, ${colorScheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/ui");
      // The Astro dev toolbar is fixed to the viewport and can overlap the sample.
      await page.addStyleTag({ content: "astro-dev-toolbar { display: none !important; }" });
      await page.evaluate(() => document.fonts.ready);
      const prose = page.locator('[data-ui-section="prose"]');
      await expect(prose).toHaveScreenshot(`prose-${width}-${colorScheme}.png`, { animations: "disabled" });
    });
  }
}
