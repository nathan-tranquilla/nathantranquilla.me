// @ts-check
import { defineConfig } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

import sitemap from "@astrojs/sitemap";
import react from "@astrojs/react";
import fs from "node:fs";
import path from "node:path";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import rehypeSectionLinks from "./src/utils/rehype-section-links.mjs";
import rehypeExternalLinksNewTab from "./src/utils/rehype-external-links-new-tab.mjs";
import rehypeFaq from "./src/utils/rehype-faq.mjs";
import rehypeQuoteSources from "./src/utils/rehype-quote-sources.mjs";
// Compiled from ReScript: rake dev, rake build and rake test compile first.
import remarkPostDates from "./src/utils/RemarkPostDates.res.mjs";
import * as PostDates from "./src/utils/PostDates.res.mjs";
import { isDraftPage } from "./src/utils/DraftRoutes.res.mjs";

// Post dates come from git history (src/utils/PostDates.res), the same
// dates the byline shows, so the sitemap tells crawlers when a post's content
// last changed. Only posts get a lastmod: a made-up timestamp on a static page
// is worse than none, because Google discounts sitemaps whose lastmod it finds
// unreliable.
const POSTS_DIR = "src/pages/blogs";
const postUpdated = (slug) => {
  const file = path.resolve(POSTS_DIR, `${slug}.md`);
  return fs.existsSync(file) ? PostDates.forFile(file).updated.replaceAll("/", "-") : null;
};

// Short-link redirect pages (/<hash>/) are not content; keep them out of the
// sitemap so crawlers index the posts they point to.
const shortLinks = new Set(
  fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => fs.readFileSync(path.join(POSTS_DIR, f), "utf8").match(/^hash:\s*"?([a-z0-9]+)"?/m)?.[1])
    .filter(Boolean)
    .map((hash) => `https://nathantranquilla.me/${hash}/`)
);

// Dev-only pages: the UI library showcase (/ui), its test fixtures
// (/ui/quote-fixtures, /ui/draft-fixture) and post analytics (/analytics). They exist under
// `astro dev` (and so under the test suite, which runs against the dev
// server) and never in a build.
const devPages = {
  name: "dev-pages",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command !== "dev") return;
      injectRoute({ pattern: "/ui", entrypoint: "./src/dev/ui.astro" });
      injectRoute({ pattern: "/ui/quote-fixtures", entrypoint: "./src/dev/quote-fixtures.astro" });
      injectRoute({ pattern: "/ui/draft-fixture", entrypoint: "./src/dev/draft-fixture.astro" });
      injectRoute({ pattern: "/analytics/[...data]", entrypoint: "./src/dev/analytics.astro" });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
  site: 'https://nathantranquilla.me',
  integrations: [
    devPages,
    react(),
    sitemap({
      // Drafts (/drafts/) are unlisted: noindex, and out of the sitemap.
      filter: (page) => !shortLinks.has(page) && !isDraftPage(page),
      serialize(item) {
        const slug = item.url.match(/\/blogs\/([a-z0-9-]+)\/?$/)?.[1];
        const date = slug && postUpdated(slug);
        if (date) item.lastmod = new Date(`${date}T00:00:00Z`).toISOString();
        return item;
      },
    }),
  ],

  build: {
    inlineStylesheets: "always",
  },

  // Posts whose address changed after going live. GitHub Pages cannot send a
  // 301, so each old address gets a page that forwards at once (meta refresh
  // plus canonical), which Google treats as a permanent move.
  redirects: {
    "/blogs/who-may-celebrate-the-eucharist/": "/blogs/who-may-administer-the-eucharist/",
  },

  markdown: {
    // Every post's published and updated dates, from git history.
    remarkPlugins: [remarkPostDates],
    // Astro gives headings their ids after user plugins unless its own
    // rehypeHeadingIds is listed first; the section links need the ids. Astro's
    // later pass keeps an id that is already set, so ids are unchanged.
    // rehypeQuoteSources moves a quote's Source paragraph into a figcaption; the
    // links inside move with it, so it may run before or after the new-tab
    // pass. rehypeFaq reads the finished Q&A text, so it runs last.
    rehypePlugins: [rehypeHeadingIds, rehypeSectionLinks, rehypeExternalLinksNewTab, rehypeQuoteSources, rehypeFaq],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'houston',
      },
    }
  }
});