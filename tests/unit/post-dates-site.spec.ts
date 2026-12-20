import { test, expect, type APIRequestContext } from "@playwright/test";
import { gitPostDates } from "../helpers/posts";

// Intent (2026-12-20): every post's published and updated dates come from git
// history (src/utils/PostDates.res), never typed by hand. The byline, the
// article meta tags and the JSON-LD all carry the same git dates, and the
// byline says "Updated" only when the post changed after it was published.

const iso = (d: string) => d.replaceAll("/", "-");

const page = async (request: APIRequestContext, slug: string) => (await request.get(`/blogs/${slug}/`)).text();

const article = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map((m) => JSON.parse(m[1]))
    .find((d) => d["@type"] === "Article");

const meta = (html: string, property: string) =>
  html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1];

test("every post's byline, meta tags and JSON-LD carry its git dates", async ({ request }) => {
  const dates = await gitPostDates();
  expect(Object.keys(dates).length).toBeGreaterThan(10);
  for (const [slug, { published, updated }] of Object.entries(dates)) {
    const html = await page(request, slug);
    const header = html.match(/<article[\s\S]*?<header[\s\S]*?<\/header>/)?.[0] ?? "";
    const times = [...header.matchAll(/<time datetime="([^"]+)"/g)].map((m) => m[1]);
    const later = updated > published;
    expect(times, `${slug} byline`).toEqual(later ? [iso(published), iso(updated)] : [iso(published)]);
    expect(header.includes("data-updated"), `${slug} shows Updated`).toBe(later);
    expect(meta(html, "article:published_time"), slug).toBe(iso(published));
    expect(meta(html, "article:modified_time"), slug).toBe(iso(updated));
    const a = article(html);
    expect(a?.datePublished, slug).toBe(iso(published));
    expect(a?.dateModified, slug).toBe(iso(updated));
  }
});

test("the Eucharist post was published December 17 and updated December 20, 2026", async ({ page }) => {
  await page.goto("/blogs/the-eucharist-six-questions-with-patristic-sources/");
  const byline = page.locator("article > header [data-byline]");
  await expect(byline.locator("time").first()).toHaveAttribute("datetime", "2026-12-17");
  await expect(byline.locator("time").first()).toHaveText("December 17, 2026");
  await expect(byline.locator("[data-updated] time")).toHaveAttribute("datetime", "2026-12-20");
  await expect(byline.locator("[data-updated]")).toHaveText("Updated December 20, 2026");
});

test("a post whose content hasn't changed since publishing shows no Updated", async ({ page }) => {
  const dates = await gitPostDates();
  const slug = "filling-the-test-driven-development-gap-between-figma-and-your-component";
  expect(dates[slug].updated).toBe(dates[slug].published);
  await page.goto(`/blogs/${slug}/`);
  const byline = page.locator("article > header [data-byline]");
  await expect(byline.locator("time")).toHaveAttribute("datetime", iso(dates[slug].published));
  await expect(byline.locator("[data-updated]")).toHaveCount(0);
});
