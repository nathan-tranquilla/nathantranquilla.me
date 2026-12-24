import { test, expect } from "@playwright/test";

// The second post in the theology series, patterned on the Eucharist post:
// Summary as a Q&A, one section per question, every excerpt a quote block
// with its source and a Share button, and the two posts linked both ways.
const URL = "/blogs/who-may-administer-the-eucharist/";
const EUCHARIST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";

test.describe("Who May Administer the Eucharist post", () => {
  test("renders the summary and all four questions", async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Who May Administer the Eucharist? Authority, Succession and Schism in the Early Church"
    );
    const h2s = await page.locator(".blog-body h2").evaluateAll((hs) => hs.map((h) => (h.textContent ?? "").trim()));
    expect(h2s).toEqual(["Summary", ...[1, 2, 3, 4].map((n) => `Question ${n}`), "Notes"]);
    await expect(page.locator('meta[property="article:section"]')).toHaveAttribute("content", "Theology");
  });

  test("every excerpt is a quote block with its source and a Share button", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator(".blog-body figure[data-quote]")).toHaveCount(28);
    await expect(page.locator(".blog-body blockquote:not(figure blockquote)")).toHaveCount(0);
    await expect(page.locator(".blog-body figure[data-quote] figcaption:not(:has(a[href^='http']))")).toHaveCount(0);
    await expect(page.locator(".blog-body figure[data-quote] button[data-quote-share]")).toHaveCount(28);
    // No "Source:" paragraph was left unpaired.
    const stray = await page.locator(".blog-body p").evaluateAll((ps) => ps.filter((p) => /^\s*Sources?:/.test(p.textContent ?? "")).length);
    expect(stray).toBe(0);
  });

  test("every in-page link lands on a heading", async ({ page }) => {
    await page.goto(URL);
    const hashes = await page.locator(".blog-body a[href^='#']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    expect(hashes).toContain("#question-4");
    expect(hashes).toContain("#hippolytus-attributed-about-215-apostolic-tradition-2");
    for (const h of hashes) await expect(page.locator(`[id="${h.slice(1)}"]`)).toHaveCount(1);
  });

  test("sources open in a new tab", async ({ page }) => {
    await page.goto(URL);
    const external = page.locator(".blog-body a[href^='http']");
    expect(await external.count()).toBeGreaterThan(25);
    for (const a of await external.all()) {
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  test("links to the Eucharist post, and the Eucharist post links back", async ({ page, request }) => {
    await page.goto(URL);
    const forward = page.locator(`.blog-body a[href="${EUCHARIST}"]`).first();
    await expect(forward).not.toHaveAttribute("target", "_blank");
    expect((await request.get(EUCHARIST)).status()).toBe(200);

    await page.goto(EUCHARIST);
    await expect(page.locator(`.blog-body a[href="${URL}"]`)).toHaveCount(1);
    expect((await request.get(URL)).status()).toBe(200);
  });
});
