import { test, expect, type APIRequestContext } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { gitPostDates, POSTS_DIR } from "../helpers/posts";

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

test("the Eucharist post was published December 17 and updated December 23, 2026", async ({ page }) => {
  await page.goto("/blogs/the-eucharist-six-questions-with-patristic-sources/");
  const byline = page.locator("article > header [data-byline]");
  await expect(byline.locator("time").first()).toHaveAttribute("datetime", "2026-12-17");
  await expect(byline.locator("time").first()).toHaveText("December 17, 2026");
  await expect(byline.locator("[data-updated] time")).toHaveAttribute("datetime", "2026-12-23");
  await expect(byline.locator("[data-updated]")).toHaveText("Updated December 23, 2026");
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

// Accept 4: no date is typed by hand. Drafts in /drafts keep theirs.
test("no post in src/pages/blogs types a date: or updated: in its frontmatter", () => {
  const typed = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .filter((f) => /^(date|updated):/m.test(fs.readFileSync(path.join(POSTS_DIR, f), "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ""));
  expect(typed).toEqual([]);
});

// Accept 6: the post list, the homepage, RSS and llms.txt use the same dates.
const entries = async (request: APIRequestContext, url: string) => {
  const html = await (await request.get(url)).text();
  return [...html.matchAll(/<article data-ui="post-entry"[\s\S]*?href="\/blogs\/([a-z0-9-]+)\/?"[\s\S]*?<time datetime="([^"]+)"/g)].map(
    (m) => ({ slug: m[1], datetime: m[2] }),
  );
};

test("the blog list is newest first by git published date, and shows it", async ({ request }) => {
  const dates = await gitPostDates();
  const list = await entries(request, "/blogs/");
  expect(list.length).toBe(Object.keys(dates).length);
  for (const { slug, datetime } of list) expect(datetime, slug).toBe(iso(dates[slug].published));
  const order = list.map(({ slug }) => dates[slug].published);
  expect(order).toEqual([...order].sort().reverse());
});

test("the homepage shows the three newest posts by git published date", async ({ request }) => {
  const dates = await gitPostDates();
  const home = await entries(request, "/");
  const newest = Object.values(dates).map((d) => d.published).sort().reverse().slice(0, 3);
  expect(home.map(({ slug }) => dates[slug].published)).toEqual(newest);
  for (const { slug, datetime } of home) expect(datetime, slug).toBe(iso(dates[slug].published));
});

test("RSS pubDate is each post's git published date, the same in every time zone", async ({ request }) => {
  const dates = await gitPostDates();
  const xml = await (await request.get("/rss.xml")).text();
  const items = [...xml.matchAll(/<item>[\s\S]*?<link>[^<]*\/blogs\/([a-z0-9-]+)\/<\/link>[\s\S]*?<pubDate>([^<]+)<\/pubDate>/g)];
  expect(items.length).toBe(Object.keys(dates).length);
  for (const [, slug, pubDate] of items) {
    expect(pubDate, slug).toBe(new Date(`${iso(dates[slug].published)}T00:00:00Z`).toUTCString());
  }
});

test("llms.txt gives each post its git published date", async ({ request }) => {
  const dates = await gitPostDates();
  const body = await (await request.get("/llms.txt")).text();
  for (const [slug, { published }] of Object.entries(dates)) {
    expect(body, slug).toMatch(new RegExp(`/blogs/${slug}\\): Published ${iso(published)}\\.`));
  }
});

// Revised Accept 2 (2026-12-20): formatting-only commits don't date a post.
// e01752e (2026-09-23) only changed heading levels across 13 posts, and
// 634e62b (2026-09-26) only swapped CTA markup for the Button component. On
// 2026-09-23 only 71808f4, which added links to three posts, changed words.
test("heading-level and CTA-markup commits don't count as updates", async ({ page }) => {
  const dates = await gitPostDates();
  const onSep23 = Object.entries(dates).filter(([, d]) => d.updated === "2026/09/23" && d.updated > d.published).map(([s]) => s).sort();
  expect(onSep23).toEqual(["coding-is-not-for-humans", "typescript-has-a-big-problem", "why-every-desk-job-is-becoming-an-ai-apprenticeship"]);
  const slug = "taking-responsibility-for-your-ai-generated-code";
  expect(dates[slug]).toEqual({ published: "2026/09/23", updated: "2026/09/23" });
  await page.goto(`/blogs/${slug}/`);
  await expect(page.locator("article > header [data-byline] [data-updated]")).toHaveCount(0);
});
