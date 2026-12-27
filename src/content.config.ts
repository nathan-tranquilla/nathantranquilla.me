import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

// Unfinished posts (intent 2026-12-27). The root drafts/ folder is not a
// route; src/pages/drafts/ reads it through this collection so each draft can
// be reviewed in the post layout at /drafts/<slug>/. A collection renders the
// markdown with the site's remark and rehype plugins but ignores its
// `layout:` frontmatter (kept for when the file moves into src/pages/blogs/),
// so the page wraps it in the post layout exactly once. Which files are drafts
// and their slugs: src/utils/DraftRoutes.res.
const drafts = defineCollection({
  loader: glob({ pattern: "*.md", base: "./drafts", generateId: ({ entry }) => entry }),
});

export const collections = { drafts };
