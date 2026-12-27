import { test, expect } from "@playwright/test";
// Compiled from src/utils/DraftRoutes.res (rake test compiles it first).
import * as DraftRoutes from "../../src/utils/DraftRoutes.res.mjs";

// Intent (2026-12-27): every draft in the root drafts/ folder can be read on
// the live site at /drafts/<slug>/, and nowhere else. This decides which files
// are drafts, what their slug is, and which pages are drafts pages.

test("a markdown file's slug is its name without .md", () => {
  expect(DraftRoutes.slug("so-it-begins-the-end-of-typescript.md")).toBe("so-it-begins-the-end-of-typescript");
});

test("the folder is not part of the slug", () => {
  expect(DraftRoutes.slug("drafts/harvesting-your-best-engineers-feedback.md")).toBe(
    "harvesting-your-best-engineers-feedback",
  );
});

test("only markdown files are drafts", () => {
  expect(DraftRoutes.slug("notes.txt")).toBeUndefined();
  expect(DraftRoutes.slug("cover.png")).toBeUndefined();
  expect(DraftRoutes.slug("post.md.bak")).toBeUndefined();
});

test("files starting with _ or . are not drafts, as under src/pages", () => {
  expect(DraftRoutes.slug("_outline.md")).toBeUndefined();
  expect(DraftRoutes.slug("drafts/.scratch.md")).toBeUndefined();
});

test("the drafts index and every draft are drafts pages", () => {
  expect(DraftRoutes.isDraftPage("https://nathantranquilla.me/drafts/")).toBe(true);
  expect(DraftRoutes.isDraftPage("https://nathantranquilla.me/drafts/so-it-begins/")).toBe(true);
  expect(DraftRoutes.isDraftPage("/drafts/so-it-begins/")).toBe(true);
});

test("other pages are not, even with drafts in their address", () => {
  expect(DraftRoutes.isDraftPage("https://nathantranquilla.me/")).toBe(false);
  expect(DraftRoutes.isDraftPage("https://nathantranquilla.me/blogs/drafts-of-a-post/")).toBe(false);
  expect(DraftRoutes.isDraftPage("https://nathantranquilla.me/draftsman/")).toBe(false);
});
