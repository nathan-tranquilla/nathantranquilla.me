import { test, expect } from "@playwright/test";
import { toHtml } from "hast-util-to-html";
import { fromSlot } from "../../src/components/ui/quote.mjs";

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
