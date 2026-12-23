// On for every post tagged Theology; any other post opts in with
// `quoteSources: true` in its frontmatter, and a Theology post opts out with
// `quoteSources: false`. Where it is on, a block quote and the "Source:" (or
// "Sources:") paragraph written straight after it become one figure, so the
// source reads inside the quote. In a post, write:
//
//   > Even of itself the teaching of the Blessed Paul is sufficient…
//
//   Source: Cyril of Jerusalem, [*Catechetical Lecture* 22, section 1](https://…) (Church translation, catholicculture.org)
//
// The author is optional; the link is required (Share sends its URL); the
// closing parenthetical shows on the page and is left out of the shared
// citation. The link gets a text fragment, so the source opens scrolled to
// the quote, highlighted; where the page's words differ, write your own
// `#:~:text=start,end` on it, or end it with a bare `#` to switch it off
// (`rake sources` checks them all against the live pages). A hand-built page uses src/components/ui/Quote.astro instead;
// the guide on /ui shows both.
//
// The figure itself (caption, Share button, share text, quote_version) is
// built by the UI library, src/components/ui/quote.mjs, which Quote.astro
// also uses, so a markdown quote and a hand-built one are the same markup.
//
// The label is only the pairing marker in the markdown; it is stripped, so
// the caption is the citation alone. A Source paragraph that follows anything
// other than a block quote (summary text, say) is left as it is, and so is
// every post where it is off.
import { isElement, textOf, quoteFigure } from "../components/ui/quote.mjs";

const LABEL = /^\s*Sources?:\s*/;

const isBlank = (node) => node.type === "text" && !node.value.trim();

// The paragraph's children, less the leading label.
const withoutLabel = (children) => {
  const [first, ...rest] = children;
  if (first?.type !== "text") return children;
  const value = first.value.replace(LABEL, "");
  return value ? [{ ...first, value }, ...rest] : rest;
};

const wrap = (parent) => {
  const out = [];
  const kids = parent.children;
  for (let i = 0; i < kids.length; i++) {
    const node = kids[i];
    if (isElement(node, "blockquote")) {
      let j = i + 1;
      while (j < kids.length && isBlank(kids[j])) j++;
      const p = kids[j];
      if (isElement(p, "p") && LABEL.test(textOf(p)) && p.children[0]?.type === "text") {
        out.push(quoteFigure(node, withoutLabel(p.children)));
        i = j;
        continue;
      }
    }
    if (node.children) wrap(node);
    out.push(node);
  }
  parent.children = out;
};

export const quoteSourcesOn = (frontmatter = {}) => {
  const { quoteSources, tags } = frontmatter;
  if (typeof quoteSources === "boolean") return quoteSources;
  return Array.isArray(tags) && tags.includes("Theology");
};

export default function rehypeQuoteSources() {
  return (tree, file) => {
    if (!quoteSourcesOn(file.data.astro?.frontmatter)) return;
    wrap(tree);
  };
}
