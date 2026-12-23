import { test, expect } from "@playwright/test";
import { toHtml } from "hast-util-to-html";
import { fromSlot, quoteOf, quoteFigure } from "../../src/components/ui/quote.mjs";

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

// The source link carries a text fragment (intent approved 2026-12-22), so
// the source page opens at the passage, highlighted. It goes on the caption's
// first link, and the share message sends that same URL. A link that already
// has a `#` is the author's override (their own #:~:text=…, or a bare `#` to
// switch it off) and is left as written.
const QUOTE = "breaking one and the same bread, which is the medicine of immortality, and the antidote to prevent us from dying";
const FRAG = "#:~:text=breaking%20one%20and%20the,prevent%20us%20from%20dying";
const figureFor = (href: string, author = "Ignatius, ") => {
  const bq = fromSlot(`<blockquote>\n<p>${QUOTE}</p>\n</blockquote>`).children[0];
  const caption = fromSlot(`${author}<a href="${href}"><em>Ephesians</em> 20</a> (<a href="https://ccel.org/">ccel.org</a>)`).children;
  const fig = quoteFigure(bq, caption) as any;
  const html = toHtml(fig);
  const hrefs = [...html.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1].replaceAll("&#x26;", "&"));
  const text = fig.children[1].children.find((c: any) => c.tagName === "button").properties.dataText as string;
  return { hrefs, url: text.split("\n")[2] };
};

test("quoteFigure adds the text fragment to the first source link, and the share text sends it", () => {
  expect(figureFor("https://ccel.org/ccel/schaff/anf01.v.ii.xx.html")).toEqual({
    hrefs: [`https://ccel.org/ccel/schaff/anf01.v.ii.xx.html${FRAG}`, "https://ccel.org/"],
    url: `https://ccel.org/ccel/schaff/anf01.v.ii.xx.html${FRAG}`,
  });
  // no author: the caption starts with the link
  expect(figureFor("https://ccel.org/x.html", "").hrefs[0]).toBe(`https://ccel.org/x.html${FRAG}`);
});

test("quoteFigure leaves a source link that already has a # as written", () => {
  const own = "https://ccel.org/x.html#:~:text=medicine%20of%20immortality";
  expect(figureFor(own)).toEqual({ hrefs: [own, "https://ccel.org/"], url: own });
  // The bare `#` is only a switch: the link keeps it, the share text drops it.
  expect(figureFor("https://ccel.org/x.html#")).toEqual({
    hrefs: ["https://ccel.org/x.html#", "https://ccel.org/"],
    url: "https://ccel.org/x.html",
  });
});
