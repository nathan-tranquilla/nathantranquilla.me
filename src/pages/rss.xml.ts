import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getPosts } from "../utils/posts";
import { isoPostDate } from "../utils/dates";

const SITE = "https://nathantranquilla.me";

// Generated from the same getPosts() as /blogs and /llms.txt, so drafts stay
// out and the ordering stays newest first.
export const GET: APIRoute = (context) =>
  rss({
    title: "nathantranquilla.me",
    description: "Writing on software, AI, and the Christian faith.",
    site: context.site?.toString() ?? SITE,
    items: getPosts().map((post) => ({
      title: post.frontmatter.title,
      link: `${SITE}${post.url}/`.replace(/\/\/$/, "/"),
      // Midnight UTC on the git published date, whatever the build machine's zone.
      pubDate: new Date(`${isoPostDate(post.frontmatter.date)}T00:00:00Z`),
      description: post.frontmatter.description ?? post.frontmatter.title,
      categories: post.frontmatter.tags,
      author: post.frontmatter.author,
    })),
    customData: "<language>en-us</language>",
  });
