import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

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

// Every built file outside dist/drafts/: pages, the RSS feed, llms.txt, the
// sitemap, short links.
const builtFiles = (dir = "dist"): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return p === "dist/drafts" || p === "dist/_astro" ? [] : builtFiles(p);
    return /\.(html|xml|txt)$/.test(e.name) ? [p] : [];
  });

test("no draft is in the sitemap", () => {
  const sitemaps = fs.readdirSync("dist").filter((f) => /^sitemap-.*\.xml$/.test(f));
  expect(sitemaps.length).toBeGreaterThan(1);
  for (const f of sitemaps) expect(fs.readFileSync(`dist/${f}`, "utf8"), f).not.toContain("/drafts/");
});

test("no draft is listed, linked or fed anywhere else on the site", () => {
  const files = builtFiles();
  // the blog list, the homepage, the feed and llms.txt are among them
  for (const f of ["dist/index.html", "dist/blogs/index.html", "dist/rss.xml", "dist/llms.txt"]) {
    expect(files).toContain(f);
  }
  // nothing links to a drafts page
  expect(files.filter((f) => fs.readFileSync(f, "utf8").includes("/drafts/"))).toEqual([]);
  // and no listing carries a draft. (A published post may already link to
  // where a draft will be published, /blogs/<slug>; that is not a drafts page.)
  const listings = [...files.filter((f) => /^dist\/sitemap-.*\.xml$/.test(f)), "dist/index.html", "dist/blogs/index.html", "dist/rss.xml", "dist/llms.txt"];
  const listed = listings.filter((f) => DRAFTS.some(({ slug }) => fs.readFileSync(f, "utf8").includes(slug)));
  expect(listed).toEqual([]);
});

// Publishing is unchanged: moving a draft into src/pages/blogs/ makes it a
// post, and it leaves /drafts/ because /drafts/ is drawn from drafts/ alone.
test("the drafts index lists exactly the files in drafts/", async ({ page }) => {
  const files = fs.readdirSync("drafts").filter((f) => /^[^_.].*\.md$/.test(f)).map((f) => f.replace(/\.md$/, ""));
  await page.goto("/drafts/");
  const hrefs = await page.locator('main [data-ui="post-entry"] a').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(hrefs.sort()).toEqual(files.map((slug) => `/drafts/${slug}/`).sort());
});

test("each draft's layout resolves once it is moved into src/pages/blogs/", () => {
  for (const f of fs.readdirSync("drafts").filter((f) => f.endsWith(".md"))) {
    const layout = fs.readFileSync(`drafts/${f}`, "utf8").match(/^layout:\s*"?([^"\n]+)"?\s*$/m)?.[1];
    expect(layout, f).toBeDefined();
    expect(fs.existsSync(path.resolve("src/pages/blogs", layout!)), f).toBe(true);
  }
});
