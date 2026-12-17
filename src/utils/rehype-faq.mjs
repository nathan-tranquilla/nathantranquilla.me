// FAQ structured data, from the page itself. A post that writes a Q&A list as
// `<dl data-faq>` (each pair a dt question and its dd answer) gets the same
// questions and answers as FAQPage JSON-LD: this plugin reads them off the
// list into the post's frontmatter as `faq`, and src/layouts/Blog.astro emits
// the script. One source, so the visible list and the structured data cannot
// drift apart. A `data-faq-more` link inside an answer is left out of it.
// Posts without the marker are left alone.
//
// A list written as HTML inside markdown is still a "raw" node here (Astro
// parses raw HTML after every user plugin), so raw nodes are parsed on the side
// to read them; the tree itself is not changed. Smartypants does not reach
// inside raw HTML either, so such a list writes its typographic quotes by hand,
// and the text read here is exactly the text shown.
import { fromHtml } from "hast-util-from-html";

const visit = (node, fn) => {
  fn(node);
  for (const child of node.children ?? []) visit(child, fn);
};

// An answer's "See more" link (data-faq-more) points to its section; it is not
// part of the answer, so its text is left out.
const isMore = (node) => node.type === "element" && node.properties?.dataFaqMore !== undefined;

const text = (node) =>
  node.type === "text" ? node.value : isMore(node) ? "" : (node.children ?? []).map(text).join("");

const tidy = (s) => s.replace(/\s+/g, " ").trim();

const isFaq = (node) => node.type === "element" && node.tagName === "dl" && node.properties?.dataFaq !== undefined;

const pairs = (dl) => {
  const out = [];
  let question = null;
  visit(dl, (el) => {
    if (el.type !== "element") return;
    if (el.tagName === "dt") question = tidy(text(el));
    if (el.tagName === "dd" && question !== null) {
      out.push({ question, answer: tidy(text(el)) });
      question = null;
    }
  });
  return out;
};

export default function rehypeFaq() {
  return (tree, file) => {
    const faq = [];
    const collect = (root) =>
      visit(root, (node) => {
        if (isFaq(node)) faq.push(...pairs(node));
        else if (node.type === "raw" && /\bdata-faq\b/.test(node.value)) collect(fromHtml(node.value, { fragment: true }));
      });
    collect(tree);
    if (faq.length === 0) return;
    const astro = (file.data.astro ??= {});
    (astro.frontmatter ??= {}).faq = faq;
  };
}
