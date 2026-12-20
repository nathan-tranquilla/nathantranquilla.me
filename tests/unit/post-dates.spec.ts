import { test, expect } from "@playwright/test";
// Compiled from src/utils/PostDates.res (run `pnpm res:build` first).
import * as PostDates from "../../src/utils/PostDates.res.mjs";

// Intent (2026-12-20): a post's published and updated dates come from git
// history, never typed by hand. "Updated" moves only when what a reader sees
// changes: the title or the markdown body. Whitespace is collapsed, so
// reflowing text doesn't count; other frontmatter doesn't count at all.

const post = ({
  title = "A Post",
  tags = '["ReScript"]',
  description = "About things.",
  body = "Some words here.\n\nA [link](https://example.com/a).\n",
  extra = "",
} = {}) =>
  `---\nlayout: ../../layouts/Blog.astro\ntitle: "${title}"\ndescription: "${description}"\ntags: ${tags}\n${extra}---\n\n${body}`;

test.describe("PostDates.fingerprint", () => {
  const base = PostDates.fingerprint(post());

  test("is a SHA-256 hex digest", () => {
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });

  test("changes when a word in the body changes", () => {
    expect(PostDates.fingerprint(post({ body: "Some other words here.\n\nA [link](https://example.com/a).\n" }))).not.toBe(base);
  });

  test("changes when a link URL changes", () => {
    expect(PostDates.fingerprint(post({ body: "Some words here.\n\nA [link](https://example.com/b).\n" }))).not.toBe(base);
  });

  test("changes when the title changes", () => {
    expect(PostDates.fingerprint(post({ title: "A Better Post" }))).not.toBe(base);
  });

  test("ignores reflowed text and whitespace", () => {
    expect(PostDates.fingerprint(post({ body: "Some words\nhere.\n\n\nA   [link](https://example.com/a).   \n\n" }))).toBe(base);
  });

  test("ignores tags, description, layout and flags", () => {
    expect(
      PostDates.fingerprint(
        post({ tags: '["ReScript", "TypeScript"]', description: "Something else.", extra: "hash: abc123\nfaqFlag: true\n" }),
      ),
    ).toBe(base);
    expect(PostDates.fingerprint(post().replace("../../layouts/Blog.astro", "../../layouts/Other.astro"))).toBe(base);
  });
});
