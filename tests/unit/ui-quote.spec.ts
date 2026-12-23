import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";

// Quote and SectionHeading, the UI-library forms of a cited quote and a
// linkable heading (intent approved 2026-12-19). A markdown post and a
// hand-built page must get the same thing, so the dev-only fixture page
// (src/dev/quote-fixtures.astro, injected under `astro dev` only) renders the
// same quotes and headings twice: from markdown (src/dev/fixtures/drift.md,
// inside the post wrappers) and from the components (outside them, as a
// hand-built page would). These tests hold the two together.

const PAGE = "/ui/quote-fixtures";
const MD = '[data-fixture="markdown"]';
const CMP = '[data-fixture="component"]';

const CYRIL_TEXT = [
  "“Even of itself the teaching of the Blessed Paul is sufficient to give you a full assurance concerning those Divine Mysteries.”",
  "Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
  "https://www.catholicculture.org/culture/library/fathers/view.cfm?recnum=2430#:~:text=Even%20of%20itself%20the,concerning%20those%20Divine%20Mysteries",
].join("\n");

const version = (text: string) => createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8);

async function open(page: Page) {
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
}

// outerHTML with the attribute the share script adds once it has wired a
// control (it is the same on both sides, but the HTML should match as built).
const html = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els.map((e) => {
      const c = e.cloneNode(true) as HTMLElement;
      for (const w of [c, ...c.querySelectorAll<HTMLElement>("*")]) delete w.dataset.shareWired;
      for (const b of c.querySelectorAll<HTMLElement>("button[data-quote-share]")) b.hidden = true;
      return c.outerHTML;
    })
  );

test("the fixture page is dev-only and not indexed", async ({ page }) => {
  await open(page);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
});

test("Quote renders the same figure as a markdown quote and its Source line", async ({ page }) => {
  await open(page);
  const md = await html(page, `${MD} figure[data-quote]`);
  const cmp = await html(page, `${CMP} figure[data-quote]`);
  expect(md).toHaveLength(3);
  expect(cmp).toEqual(md);
});

test("the share text and quote_version match, and are the ones a post would build", async ({ page }) => {
  await open(page);
  const data = (side: string) =>
    page.locator(`${side} button[data-quote-share]`).evaluateAll((bs) =>
      bs.map((b) => {
        const d = (b as HTMLElement).dataset;
        return { citation: d.citation, text: d.text, version: d.quoteVersion };
      })
    );
  const md = await data(MD);
  expect(await data(CMP)).toEqual(md);
  expect(md[0]).toEqual({
    citation: "Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
    text: CYRIL_TEXT,
    version: version(CYRIL_TEXT),
  });
});

test("every quote's source link on the fixture page carries a text fragment", async ({ page }) => {
  await open(page);
  const hrefs = await page
    .locator("figure[data-quote] figcaption a:first-of-type")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(5);
  expect(hrefs.filter((h) => !h?.includes("#:~:text="))).toEqual([]);
});

test("SectionHeading renders the same h2 and h3 as markdown headings, ids included", async ({ page }) => {
  await open(page);
  const md = await html(page, `${MD} :is(h2, h3)`);
  const cmp = await html(page, `${CMP} :is(h2, h3)`);
  expect(md).toHaveLength(3);
  expect(cmp).toEqual(md);
  expect(md[0]).toBe('<h2 id="the-cup-of-blessing"><a data-section-link="" href="#the-cup-of-blessing">The cup of <span data-section-tail="">blessing</span></a></h2>');
});

test("SectionHeading takes an explicit id", async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-fixture="explicit-id"] h3')).toHaveAttribute("id", "my-own-id");
  await expect(page.locator('[data-fixture="explicit-id"] h3 a[data-section-link]')).toHaveAttribute("href", "#my-own-id");
});

// Outside the post wrappers, as on a hand-built page, the components look the
// same as the markdown versions inside a post.
test("the components look the same outside a post as markdown does inside one", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  const PROPS = [
    "font-family", "font-size", "font-weight", "font-style", "line-height", "color", "text-align",
    "margin-top", "margin-bottom", "margin-left", "padding-top", "padding-left", "padding-bottom",
    "border-left-width", "border-left-style", "border-top-width", "border-bottom-width",
    "text-decoration-line", "display", "opacity", "letter-spacing",
  ];
  const PARTS = [
    "figure[data-quote]",
    "figure[data-quote] > blockquote",
    "figure[data-quote] > blockquote p",
    "figure[data-quote] > figcaption",
    "figure[data-quote] > figcaption a",
    "figure[data-quote] > figcaption em",
    "figure[data-quote] button[data-quote-share]",
    "figure[data-quote] button[data-quote-share] svg",
    "h2",
    "h2 > a[data-section-link]",
    "h3",
    "h3 > a[data-section-link]",
  ];
  const styles = (side: string) =>
    page.evaluate(
      ({ side, PARTS, PROPS }) =>
        PARTS.map((part) => {
          const el = document.querySelector(`${side} ${part}`)!;
          const c = getComputedStyle(el);
          const after = getComputedStyle(el, "::after");
          return {
            part,
            ...Object.fromEntries(PROPS.map((p) => [p, c.getPropertyValue(p)])),
            after: [after.content, after.fontFamily, after.opacity].join(" | "),
          };
        }),
      { side, PARTS, PROPS }
    );
  expect(await styles(CMP)).toEqual(await styles(MD));
});

test.describe("sharing from a component", () => {
  test.use({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });

  test("Share copies the text on desktop, toasts, and sends the same analytics", async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__gtag = [];
      (window as any).gtag = (...args: unknown[]) => (window as any).__gtag.push(args);
      delete (Navigator.prototype as any).share;
    });
    await open(page);
    const button = page.locator(CMP).getByRole("button", {
      name: "Share quote: Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
    });
    await button.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CYRIL_TEXT);
    await expect(page.locator("[data-share-toast]")).toHaveText("Quote copied");
    const events = await page.evaluate(() => (window as any).__gtag.filter((c: unknown[]) => c[0] === "event"));
    expect(events).toEqual([
      [
        "event",
        "share",
        {
          method: "clipboard",
          content_type: "quote",
          item_id: "Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
          quote_version: version(CYRIL_TEXT),
        },
      ],
    ]);
  });

  test("a SectionHeading click copies its section URL and toasts", async ({ page }) => {
    await open(page);
    await page.locator(`${CMP} h3 a[data-section-link]`).first().click();
    const url = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(url).pathname + new URL(url).hash).toBe(`${PAGE}#a-second-quote`);
    await expect(page.locator("[data-share-toast]")).toHaveText("Link copied");
  });
});

test("without JavaScript the component's Share is hidden and its source link remains", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(PAGE);
  await expect(page.locator(`${CMP} figcaption button:visible`)).toHaveCount(0);
  await expect(page.locator(`${CMP} figcaption a`).first()).toBeVisible();
  await context.close();
});

// Theology posts get quote figures without asking; other posts opt in with
// `quoteSources: true`, and a Theology post opts out with `quoteSources: false`
// (src/utils/rehype-quote-sources.mjs). Fixtures: src/dev/fixtures/*.md.
for (const [fixture, figures] of [
  ["theology-default", 1],
  ["opt-in", 1],
  ["untagged", 0],
  ["theology-opt-out", 0],
] as const) {
  test(`quote figures by tag and flag: ${fixture} gets ${figures}`, async ({ page }) => {
    await page.goto(PAGE);
    const section = page.locator(`[data-fixture="${fixture}"]`);
    await expect(section.locator("blockquote")).toHaveCount(1);
    await expect(section.locator("figure[data-quote]")).toHaveCount(figures);
    // Left alone, the Source line stays a paragraph after the quote.
    await expect(section.locator("p", { hasText: /^Source:/ })).toHaveCount(1 - figures);
  });
}
