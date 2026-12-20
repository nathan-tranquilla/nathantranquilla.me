import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { gitPostDates } from "../helpers/posts";

// @astrojs/sitemap runs at build time only, so the dev server never serves
// this. Read what the build produced instead of fetching it.
const SITEMAP = "dist/sitemap-0.xml";

test.beforeAll(() => {
  if (!fs.existsSync(SITEMAP)) {
    throw new Error(`${SITEMAP} is missing. Run \`astro build\` before the suite.`);
  }
});

test("sitemap carries lastmod so crawlers can prioritise recrawls", () => {
  const xml = fs.readFileSync(SITEMAP, "utf8");
  // Only posts carry a real date. Inventing a lastmod for static pages would
  // be worse than omitting it, since Google discounts sitemaps it finds
  // inaccurate.
  const urls = [...xml.matchAll(/<url>(.*?)<\/url>/gs)].map((m) => m[1]);
  const posts = urls.filter((u) => /\/blogs\/[a-z0-9-]+\//.test(u));
  expect(posts.length).toBeGreaterThan(10);
  expect(posts.filter((u) => !u.includes("<lastmod>"))).toEqual([]);
});

test("every post's lastmod is its git updated date, not the build time", async () => {
  const xml = fs.readFileSync(SITEMAP, "utf8");
  const block = (slug: string) =>
    xml.match(new RegExp(`<url>(?:(?!</url>).)*/blogs/${slug}/(?:(?!</url>).)*</url>`, "s"))?.[0];

  // Intent (2026-12-20): the same git dates as the byline (src/utils/PostDates.res).
  for (const [slug, { updated }] of Object.entries(await gitPostDates())) {
    expect(block(slug)?.match(/<lastmod>([^<]*)<\/lastmod>/)?.[1], slug).toBe(`${updated.replaceAll("/", "-")}T00:00:00.000Z`);
  }
});
