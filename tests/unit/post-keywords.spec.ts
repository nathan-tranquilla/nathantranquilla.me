import { test, expect } from "@playwright/test";
// Compiled from src/utils/PostKeywords.res (rake test compiles it first).
import * as PostKeywords from "../../src/utils/PostKeywords.res.mjs";

// Intent (2026-12-24): each post's keywords describe that post. A post's own
// frontmatter `keywords:` win; without them, its tags stand in.

test("a post's own keywords are used exactly", () => {
  expect(
    PostKeywords.choose({ keywords: ["Eucharist", "patristics"], tags: ["Theology"] }),
  ).toEqual(["Eucharist", "patristics"]);
});

test("without keywords, the tags are used", () => {
  expect(PostKeywords.choose({ tags: ["AI", "Coding"] })).toEqual(["AI", "Coding"]);
});

test("an empty keywords list falls back to the tags", () => {
  expect(PostKeywords.choose({ keywords: [], tags: ["Theology"] })).toEqual(["Theology"]);
});
