import fs from "node:fs";
import path from "node:path";
import type { APIRequestContext } from "@playwright/test";

/**
 * Published post paths, read from the blog index.
 *
 * Not from the sitemap: that is generated at build time only, so anything
 * depending on it passes against `astro preview` and fails against `astro dev`,
 * which is what the suite runs against.
 */
export async function postPaths(request: APIRequestContext): Promise<string[]> {
  const html = await (await request.get("/blogs/")).text();
  const hrefs = html.match(/href="\/blogs\/[a-z0-9-]+\/?"/g) ?? [];
  return [...new Set(hrefs.map((h) => h.replace(/href="|"/g, "")))].map((p) =>
    p.endsWith("/") ? p : `${p}/`
  );
}

export const POSTS_DIR = "src/pages/blogs";

/** A post's frontmatter `hash`, read from its source file. */
export function postHash(file: string): string | undefined {
  const source = fs.readFileSync(path.join(POSTS_DIR, file), "utf8");
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  return frontmatter.match(/^hash:\s*"?([^"\n]*)"?\s*$/m)?.[1];
}

/**
 * Every post's git-derived dates ("YYYY/MM/DD"), as the build computes them
 * (src/utils/PostDates.res; rake test compiles it first). Keyed by slug.
 */
export async function gitPostDates(): Promise<Record<string, { published: string; updated: string }>> {
  // @ts-ignore compiled ReScript has no type declarations
  const PostDates = await import("../../src/utils/PostDates.res.mjs");
  const root = process.cwd();
  const today = PostDates.today();
  return Object.fromEntries(
    fs
      .readdirSync(POSTS_DIR)
      .filter((f) => f.endsWith(".md"))
      .map((f) => [f.replace(/\.md$/, ""), PostDates.forPost(root, path.join(POSTS_DIR, f), today)]),
  );
}
