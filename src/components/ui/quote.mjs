// UI library: Quote, the builder. One place that turns a block quote and its
// citation into the figure a reader sees:
//
//   <figure data-quote><blockquote>…</blockquote><figcaption>… Share</figcaption></figure>
//
// Pure functions over hast (the HTML syntax tree), with no knowledge of
// markdown. Two callers, so the two can never drift apart:
//   - src/utils/rehype-quote-sources.mjs, for a `>` quote followed by a
//     "Source:" paragraph in a markdown post;
//   - src/components/ui/Quote.astro, for hand-built pages.
// The look is in src/components/ui/prose.css; the Share click is wired by
// src/components/ui/share.ts.
//
// The HTML spec keeps attribution out of the blockquote itself, hence figure
// and figcaption.
//
// Each caption ends with a "Share" button and share icon (data-quote-share)
// that sends the quote as a text message: the quote, its citation, and the
// source's own URL. It is rendered `hidden`, and the share script reveals
// and wires it, so without JavaScript there is no dead button.
//
// The whole message is worked out here, at build time, so it can be
// reproduced from the source at any commit:
//   line 1  the blockquote's paragraphs, joined by a space, whitespace
//           collapsed, in curly quotes (unless the text already opens and
//           closes with quotation marks of its own)
//   line 2  the citation: the caption's text less the balanced
//           "(translation, host)" parenthetical that closes it
//   line 3  the first link's href, with the text fragment quoteFigure adds
//           (less a bare trailing `#`, which only switches the fragment off)
//
// That first link is the quote's source, and quoteFigure adds a text
// fragment to it (src/components/ui/TextFragment.res): #:~:text= the first
// and last words of the quote, so the source page opens scrolled to the
// passage with it highlighted. A browser without text fragments opens the
// page as before. Where the page's text differs from the quote, the author
// writes the href with a `#` of their own, which is left as written: their
// own #:~:text=start,end, or a bare trailing `#` to switch it off.
// data-quote-version is the first 8 hex chars of SHA-256 of those exact
// bytes, sent to analytics in place of the words themselves.
import { createHash } from "node:crypto";
import { fromHtml } from "hast-util-from-html";
import { fragment } from "./TextFragment.res.mjs";

// A component's rendered slot as a hast fragment, for Quote.astro and
// SectionHeading.astro. Under `astro dev` Astro marks slotted elements with
// data-astro-source-* attributes, which markdown never has; they are dropped.
export const fromSlot = (html) => {
  const tree = fromHtml(html ?? "", { fragment: true });
  const strip = (node) => {
    if (node.properties) {
      for (const key of Object.keys(node.properties)) if (key.startsWith("dataAstroSource")) delete node.properties[key];
    }
    (node.children ?? []).forEach(strip);
  };
  strip(tree);
  return tree;
};

export const isElement = (node, tag) => node?.type === "element" && node.tagName === tag;

export const textOf = (node) => (node.type === "text" ? node.value : (node.children ?? []).map(textOf).join(""));

// The caption as plain text, less the balanced parenthetical that closes it
// ("(translation, host)"), wherever the links sit: one may point inside the
// parenthetical itself. Only parentheses in the caption's own text count, not
// those inside a link (link text such as "Lecture 22 (Mystagogical 4)" stays).
export const citationOf = (children) => {
  const own = children.map((c) => (c.type === "text" ? c.value : null));
  const text = children.map(textOf);
  let cut = null;
  let depth = 0;
  let closed = false;
  scan: for (let i = children.length - 1; i >= 0; i--) {
    if (own[i] === null) {
      if (!closed) break; // an element after the last ")": nothing closes the caption
      continue;
    }
    for (let k = own[i].length - 1; k >= 0; k--) {
      const ch = own[i][k];
      if (!closed) {
        if (/\s/.test(ch)) continue;
        if (ch !== ")") break scan;
        closed = true;
      }
      if (ch === ")") depth++;
      else if (ch === "(" && --depth === 0) {
        cut = [i, k];
        break scan;
      }
    }
  }
  const kept = cut ? [...text.slice(0, cut[0]), own[cut[0]].slice(0, cut[1])] : text;
  return kept.join("").replace(/\s+/g, " ").trim();
};

export const firstHref = (node) => {
  if (isElement(node, "a") && node.properties?.href) return String(node.properties.href);
  for (const c of node.children ?? []) {
    const href = firstHref(c);
    if (href) return href;
  }
  return null;
};

const BROUGHT_MARKS = /^["“][^]*["”]$/;

// The blockquote's paragraphs as one line of text, as written.
const wordsOf = (blockquote) =>
  blockquote.children
    .filter((c) => isElement(c, "p"))
    .map(textOf)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

export const quoteOf = (blockquote) => {
  const words = wordsOf(blockquote);
  // A quote that already opens and closes with quotation marks is sent as is.
  if (BROUGHT_MARKS.test(words)) return words;
  return `“${words}”`;
};

export const quoteVersion = (text) => createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8);

// The share icon after the word: Lucide's square-arrow-out-up-right
// (lucide-static, ISC licence), paths verbatim. Decorative; the button's
// aria-label names it. Sized and spaced in prose.css.
const ICON_PATHS = ["M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6", "m21 3-9 9", "M15 3h6v6"];
export const shareIcon = () => ({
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

// The button, with the space before it; nothing when the caption has no
// citation text or no link to send.
export const shareButton = (blockquote, caption) => {
  const citation = citationOf(caption);
  // A bare trailing `#` only switches the fragment off; it is not sent.
  const url = firstHref({ children: caption })?.replace(/#$/, "");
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
        dataQuoteVersion: quoteVersion(text),
        ariaLabel: `Share quote: ${citation}`,
      },
      children: [{ type: "text", value: "Share" }, shareIcon()],
    },
  ];
};

// The caption with the text fragment added to its first link, the quote's
// source, so the page opens at the passage. A link whose href already has a
// `#` is the author's override and stays as written.
const withFragment = (caption, frag) => {
  let done = false;
  const visit = (node) => {
    if (done) return node;
    if (isElement(node, "a") && node.properties?.href) {
      done = true;
      const href = String(node.properties.href);
      return href.includes("#") || !frag ? node : { ...node, properties: { ...node.properties, href: href + frag } };
    }
    return node.children ? { ...node, children: node.children.map(visit) } : node;
  };
  return caption.map(visit);
};

// The figure: the blockquote as given, then a caption of the citation
// (already without any "Source:" label) and its Share button. The fragment
// goes on before the button is built, so Share sends the same URL.
export const quoteFigure = (blockquote, givenCaption) => {
  const caption = withFragment(givenCaption, fragment(wordsOf(blockquote)));
  return {
    type: "element",
    tagName: "figure",
    properties: { dataQuote: "" },
    children: [
      blockquote,
      { type: "element", tagName: "figcaption", properties: {}, children: [...caption, ...shareButton(blockquote, caption)] },
    ],
  };
};
