// Opt-in, per post: with `quoteSources: true` in a post's frontmatter, a block
// quote and the "Source:" (or "Sources:") paragraph written straight after it
// become one figure, so the source reads inside the quote:
//
//   <figure data-quote><blockquote>…</blockquote><figcaption>…</figcaption></figure>
//
// The HTML spec keeps attribution out of the blockquote itself, hence figure
// and figcaption. The label is only the pairing marker in the markdown; it is
// stripped, so the caption is the citation alone. A Source paragraph that
// follows anything other than a block quote (summary text, say) is left as it
// is, and so is every post without the flag. The look is in
// src/components/ui/prose.css.
const LABEL = /^\s*Sources?:\s*/;

const isElement = (node, tag) => node?.type === "element" && node.tagName === tag;
const isBlank = (node) => node.type === "text" && !node.value.trim();

const textOf = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(textOf).join(""));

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
        out.push({
          type: "element",
          tagName: "figure",
          properties: { dataQuote: "" },
          children: [node, { type: "element", tagName: "figcaption", properties: {}, children: withoutLabel(p.children) }],
        });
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
