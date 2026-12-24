import { test, expect } from "@playwright/test";

// Intent (2026-12-24): each post's keywords describe that post, in both the
// keywords meta tag and the Article JSON-LD. A post's frontmatter `keywords:`
// win, else its tags; non-post pages keep the site-wide list.

const EUCHARIST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";
const EUCHARIST_KEYWORDS = [
  "Eucharist",
  "early Church Fathers",
  "real presence",
  "Lord's Supper",
  "Holy Communion",
  "patristics",
  "Ignatius of Antioch",
  "Justin Martyr",
  "Irenaeus",
  "Cyril of Jerusalem",
];
// A software post with no keywords of its own.
const FALLBACK = "/blogs/coding-is-not-for-humans/";
const FALLBACK_TAGS = ["AI", "Coding", "Type Safety"];

async function keywordsOf(request: any, path: string) {
  const html = await (await request.get(path)).text();
  const metas = [...html.matchAll(/<meta name="keywords" content="([^"]*)"/g)];
  expect(metas, `${path}: one keywords meta`).toHaveLength(1);
  const meta = metas[0][1].replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  let ld: string | undefined;
  for (const b of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
    const d = JSON.parse(b[1]);
    if (d["@type"] === "Article") ld = d.keywords;
  }
  return { meta, ld };
}

test("the Eucharist post uses its own keywords in both places", async ({ request }) => {
  const { meta, ld } = await keywordsOf(request, EUCHARIST);
  expect(meta).toBe(EUCHARIST_KEYWORDS.join(", "));
  expect(ld).toBe(EUCHARIST_KEYWORDS.join(", "));
  expect(meta).not.toMatch(/ReScript|TypeScript/);
});

test("a post without keywords falls back to its tags in both places", async ({ request }) => {
  const { meta, ld } = await keywordsOf(request, FALLBACK);
  expect(meta).toBe(FALLBACK_TAGS.join(", "));
  expect(ld).toBe(FALLBACK_TAGS.join(", "));
});

test("the homepage keeps the site-wide keywords", async ({ request }) => {
  const { meta } = await keywordsOf(request, "/");
  expect(meta).toBe(
    "Nathan Tranquilla, software development, web development, type safety, ReScript, TypeScript, type systems, functional programming, AI, AI agents, software engineering, Christian faith, theology, early Church Fathers",
  );
});
