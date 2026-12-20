import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Every quote's share message and its quote_version, across both theology
// posts, pinned to a committed fixture. quote_version is what analytics
// records in place of the words, so a change to how the message is built
// (src/components/ui/quote.mjs) must not quietly change any of them. When a
// change is meant (a quote edited, a citation fixed), update the one entry
// in tests/unit/fixtures/quote-versions.json by hand, in the same commit.

const FIXTURE = path.join(import.meta.dirname, "fixtures", "quote-versions.json");

const POSTS = [
  "/blogs/the-eucharist-six-questions-with-patristic-sources/",
  "/blogs/who-may-administer-the-eucharist/",
];

for (const post of POSTS) {
  test(`every quote's share text and version match the fixture: ${post}`, async ({ page }) => {
    const expected = JSON.parse(fs.readFileSync(FIXTURE, "utf8"))[post];
    await page.goto(post);
    const actual = await page
      .locator("figure[data-quote] button[data-quote-share]")
      .evaluateAll((bs) =>
        bs.map((b) => {
          const d = (b as HTMLElement).dataset;
          return { citation: d.citation, text: d.text, version: d.quoteVersion };
        })
      );
    expect(actual.length).toBeGreaterThan(20);
    expect(actual).toEqual(expected);
  });
}
