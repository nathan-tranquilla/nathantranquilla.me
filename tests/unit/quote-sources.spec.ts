import { test, expect } from "@playwright/test";
import { anchorsOf, missing } from "../../src/scripts/QuoteSources.res.mjs";

// The live check of quote sources (tests/sources/quote-fragments.spec.ts,
// `rake sources`) reads each source link's text fragment and looks for its
// anchors in the source page's text, as a browser would: case ignored, whole
// words only, start before end, never across a block (the page's text has a
// newline there). These are its pure parts.

test("anchorsOf decodes a link's text fragment into its anchors", () => {
  expect(anchorsOf("https://ccel.org/x.html#:~:text=Even%20of%20itself%20the,is%20not%20His%20blood")).toEqual([
    "Even of itself the",
    "is not His blood",
  ]);
  expect(anchorsOf("https://x.org/a#:~:text=bread%20%26%20wine")).toEqual(["bread & wine"]);
  expect(anchorsOf("https://x.org/a#:~:text=re%2Dpresents%20the,church")).toEqual(["re-presents the", "church"]);
});

test("anchorsOf drops a prefix- or -suffix, and reads only the first directive", () => {
  expect(anchorsOf("https://x.org/a#:~:text=the-,bread,-of%20life&text=other")).toEqual(["bread"]);
});

test("anchorsOf gives nothing for a link without a text fragment", () => {
  expect(anchorsOf("https://x.org/a")).toBeUndefined();
  expect(anchorsOf("https://x.org/a#")).toBeUndefined();
  expect(anchorsOf("https://x.org/a#section-2")).toBeUndefined();
});

const PAGE = "Chapter XLI.\nAnd the offering of fine flour, sirs, which was prescribed. He endured on behalf of those who are purified.";

test("missing is empty when both anchors are there, start before end, case ignored", () => {
  expect(missing(PAGE, ["and the offering of", "those who are purified"])).toEqual([]);
  expect(missing(PAGE, ["fine flour, sirs"])).toEqual([]);
});

test("missing names an anchor that is not on the page", () => {
  expect(missing(PAGE, ["the offering of fine flour which", "those who are purified"])).toEqual([
    "the offering of fine flour which",
  ]);
  expect(missing(PAGE, ["the offering of", "the Eucharist"])).toEqual(["the Eucharist"]);
});

test("missing names an end that only comes before the start", () => {
  expect(missing(PAGE, ["He endured on", "fine flour"])).toEqual(["fine flour"]);
});

test("missing matches whole words only, and not across a block", () => {
  expect(missing(PAGE, ["offer"])).toEqual(["offer"]);
  expect(missing(PAGE, ["he offering"])).toEqual(["he offering"]);
  expect(missing(PAGE, ["Chapter XLI. And the"])).toEqual(["Chapter XLI. And the"]);
});
