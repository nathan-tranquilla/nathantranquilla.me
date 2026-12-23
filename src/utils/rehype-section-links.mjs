// Section links: every h2 and h3 in a post is wholly a link to itself, so a
// reader can copy a link to that section by tapping or clicking the heading.
// The link's accessible name is the heading's own text; the "#" hint is drawn
// by CSS (::after), so it is not part of that text. Posts only (src/pages/blogs/);
// guides and other markdown are left alone.
//
// It needs heading ids, so astro.config.mjs runs Astro's own rehypeHeadingIds
// first; the ids (and every link already pointing at them) are the ones Astro
// would have given anyway. The copy-on-click
// enhancement is in the UI library's src/components/ui/share.ts; the
// look is in src/components/ui/prose.css.
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import { split } from "./SectionTail.res.mjs";

// Posts, and the dev-only test fixtures that stand in for one (src/dev/fixtures/).
const isPost = (file) => /[\\/]src[\\/](pages[\\/]blogs|dev[\\/]fixtures)[\\/]/.test(file.path ?? file.history?.[0] ?? "");

// The "#" is drawn after the heading's last word, and the two sit in a span
// that does not break, so the "#" never wraps onto a line of its own. Finds
// the last text node holding a word, searching from the end, and moves its
// last word into <span data-section-tail>.
const wrapTail = (node) => {
  const kids = node.children ?? [];
  for (let i = kids.length - 1; i >= 0; i--) {
    const kid = kids[i];
    if (kid.type === "text") {
      const [head, tail] = split(kid.value);
      if (!tail) continue;
      const span = { type: "element", tagName: "span", properties: { dataSectionTail: "" }, children: [{ type: "text", value: tail }] };
      kids.splice(i, 1, ...(head ? [{ type: "text", value: head }] : []), span);
      return true;
    }
    if (kid.type === "element" && wrapTail(kid)) return true;
  }
  return false;
};

// Turns every h2 and h3 in a hast tree into a link to itself. Also used by
// src/components/ui/SectionHeading.astro, so a hand-built heading is the same.
export const sectionLinks = () => {
  const autolink = rehypeAutolinkHeadings({
    behavior: "wrap",
    test: ["h2", "h3"],
    properties: { dataSectionLink: "" },
  });
  return (tree, file) => {
    autolink(tree, file);
    const walk = (node) => {
      if (node.properties?.dataSectionLink !== undefined) wrapTail(node);
      else for (const kid of node.children ?? []) walk(kid);
    };
    walk(tree);
  };
};

export default function rehypeSectionLinks() {
  const autolink = sectionLinks();
  return (tree, file) => {
    if (isPost(file)) autolink(tree, file);
  };
}
