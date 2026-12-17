import { test, expect, type Locator } from "@playwright/test";

// A post's headings step down in clear stages: the title (h1) is clearly
// larger than a question heading (h2), which is clearly larger than a source
// heading (h3). On a phone, 20px over 18px read as the same size. The display
// face (Literata) carries the title and the h2s; h2s also get a hairline rule
// above, so each question starts a visible new section.
const POST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";
const MIN_STEP = 1.3;

const size = (l: Locator) => l.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
const family = (l: Locator) => l.evaluate((el) => getComputedStyle(el).fontFamily);

const scopes = [
  { name: "the Eucharist post", url: POST, root: "body" },
  { name: "the /ui prose sample", url: "/ui", root: '[data-ui-section="prose"]' },
];

for (const width of [375, 1280]) {
  for (const { name, url, root } of scopes) {
    test(`${name} has a heading scale with clear steps at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(url);
      const scope = page.locator(root);
      const h1 = scope.locator("article > header h1");
      const h2 = scope.locator(".blog-body h2").first();
      const h3 = scope.locator(".blog-body h3").first();
      await expect(h1).toHaveCount(1);

      const [s1, s2, s3] = [await size(h1), await size(h2), await size(h3)];
      expect(s1 / s2, `h1 ${s1}px over h2 ${s2}px`).toBeGreaterThanOrEqual(MIN_STEP);
      expect(s2 / s3, `h2 ${s2}px over h3 ${s3}px`).toBeGreaterThanOrEqual(MIN_STEP);

      expect(await family(h1)).toMatch(/^"?Literata/);
      expect(await family(h2)).toMatch(/^"?Literata/);

      const rule = await h2.evaluate((el) => {
        const c = getComputedStyle(el);
        return { width: parseFloat(c.borderTopWidth), style: c.borderTopStyle };
      });
      expect(rule.width).toBeGreaterThan(0);
      expect(rule.style).toBe("solid");
    });
  }
}

// The rule above an h2 must show in both schemes: it takes the hairline
// colour (--border-primary, which each scheme sets), not a fixed value, and
// that colour differs from the page ground.
for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test("the rule above a question heading is the hairline colour", async ({ page }) => {
      await page.goto(POST);
      const { rule, hairline, ground } = await page.locator(".blog-body h2").first().evaluate((el) => {
        const probe = document.createElement("div");
        probe.style.color = "var(--border-primary)";
        document.body.append(probe);
        const hairline = getComputedStyle(probe).color;
        probe.remove();
        return {
          rule: getComputedStyle(el).borderTopColor,
          hairline,
          ground: getComputedStyle(document.body).backgroundColor,
        };
      });
      expect(rule).toBe(hairline);
      expect(rule).not.toBe(ground);
    });
  });
}
