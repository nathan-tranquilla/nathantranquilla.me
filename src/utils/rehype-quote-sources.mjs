// Opt-in, per post: with `quoteSources: true` in a post's frontmatter, a block
// quote and the "Source:" (or "Sources:") paragraph written straight after it
// become one figure, so the source reads inside the quote. The figure itself
// (caption, Share button, share text, quote_version) is built by the UI
// library, src/components/ui/quote.mjs, which Quote.astro also uses, so a
// markdown quote and a hand-built one are the same markup.
//
// The label is only the pairing marker in the markdown; it is stripped, so
// the caption is the citation alone. A Source paragraph that follows anything
// other than a block quote (summary text, say) is left as it is, and so is
// every post without the flag.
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

export default function rehypeQuoteSources() {
  return (tree, file) => {
    if (file.data.astro?.frontmatter?.quoteSources !== true) return;
    wrap(tree);
  };
}
