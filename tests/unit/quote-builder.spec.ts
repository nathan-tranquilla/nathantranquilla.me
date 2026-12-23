import { test, expect } from "@playwright/test";
import { toHtml } from "hast-util-to-html";
import { fromSlot, quoteOf } from "../../src/components/ui/quote.mjs";

// Quote.astro and SectionHeading.astro parse their slot with fromSlot. Under
// `astro dev` (with the dev toolbar on) Astro marks slotted elements with
// data-astro-source-* attributes, which markdown never has; they are dropped
// so a component's markup is the same as a markdown post's in dev too.
test("fromSlot drops Astro's dev source attributes and keeps everything else", () => {
  const tree = fromSlot(
    'a <em data-astro-source-file="/x.astro" data-astro-source-loc="1:2" class="k">b</em> <a href="#c" data-x="y">c</a>'
  );
  expect(toHtml(tree)).toBe('a <em class="k">b</em> <a href="#c" data-x="y">c</a>');
});

// The share message's first line. A quote is wrapped in curly quotes unless
// it already opens and closes with quotation marks of its own, which are
// kept as they are rather than doubled.
test("quoteOf wraps a bare quote and keeps the marks a quote brings", () => {
  const bq = (text: string) => fromSlot(`<blockquote><p>${text}</p></blockquote>`).children[0];
  expect(quoteOf(bq("one   and\n two"))).toBe("“one and two”");
  expect(quoteOf(bq("“first” and “second.”"))).toBe("“first” and “second.”");
  expect(quoteOf(bq('"straight" and "plain."'))).toBe('"straight" and "plain."');
  expect(quoteOf(bq("marks “only” inside"))).toBe("“marks “only” inside”");
});
