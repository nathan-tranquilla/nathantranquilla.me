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
//
// Each caption also ends with a "Share" button and share icon (data-quote-share) that sends
// the quote as a text message: the quote, its citation, and the source's own
// URL. It is rendered `hidden`, and the script in src/layouts/Blog.astro
// reveals and wires it, so without JavaScript there is no dead button.
//
// The whole message is worked out here, at build time, so it can be
// reproduced from the markdown at any commit:
//   line 1  the blockquote's paragraphs, joined by a space, whitespace
//           collapsed, in curly quotes (unless the text already opens and
//           closes with quotation marks of its own)
//   line 2  the citation: the caption's text less the trailing
//           "(translation, host)" parenthetical after its last link
//   line 3  the first link's href, unchanged
// data-quote-version is the first 8 hex chars of SHA-256 of those exact
// bytes, sent to analytics in place of the words themselves.
import { createHash } from "node:crypto";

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

// The caption as plain text, less a parenthetical that closes it after the
// last link (the link text itself may hold parentheses, so only text after the
// last element is looked at).
const citationOf = (children) => {
  let last = -1;
  children.forEach((c, i) => c.type === "element" && (last = i));
  const head = children.slice(0, last + 1).map(textOf).join("");
  const tail = children.slice(last + 1).map(textOf).join("").replace(/\s*\([^]*\)\s*$/, "");
  return (head + tail).replace(/\s+/g, " ").trim();
};

const firstHref = (node) => {
  if (isElement(node, "a") && node.properties?.href) return String(node.properties.href);
  for (const c of node.children ?? []) {
    const href = firstHref(c);
    if (href) return href;
  }
  return null;
};

const BROUGHT_MARKS = /^["\u201c][^]*["\u201d]$/;

const quoteOf = (blockquote) => {
  const paragraphs = blockquote.children.filter((c) => isElement(c, "p"));
  const words = paragraphs.map(textOf).join(" ").replace(/\s+/g, " ").trim();
  // A quote that already opens and closes with quotation marks is sent as is.
  if (BROUGHT_MARKS.test(words)) return words;
  return `\u201c${words}\u201d`;
};

// The share icon after the word: Lucide's square-arrow-out-up-right
// (lucide-static, ISC licence), paths verbatim. Decorative; the button's
// aria-label names it. Sized and spaced in prose.css.
const ICON_PATHS = ["M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6", "m21 3-9 9", "M15 3h6v6"];
const shareIcon = () => ({
  type: "element",
  tagName: "svg",
  properties: {
    ariaHidden: "true",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
  children: ICON_PATHS.map((d) => ({ type: "element", tagName: "path", properties: { d }, children: [] })),
});

const shareButton = (blockquote, caption) => {
  const citation = citationOf(caption);
  const url = firstHref({ children: caption });
  if (!citation || !url) return [];
  const text = `${quoteOf(blockquote)}\n${citation}\n${url}`;
  return [
    { type: "text", value: " " },
    {
      type: "element",
      tagName: "button",
      properties: {
        type: "button",
        hidden: true,
        dataUi: "quote-share",
        dataQuoteShare: "",
        dataCitation: citation,
        dataText: text,
        dataQuoteVersion: createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8),
        ariaLabel: `Share quote: ${citation}`,
      },
      children: [{ type: "text", value: "Share" }, shareIcon()],
    },
  ];
};

const caption = (blockquote, children) => {
  const kids = withoutLabel(children);
  return [...kids, ...shareButton(blockquote, kids)];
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
          children: [node, { type: "element", tagName: "figcaption", properties: {}, children: caption(node, p.children) }],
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
