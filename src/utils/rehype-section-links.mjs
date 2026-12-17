// Section links: every h2 and h3 in a post ends in a small "#" link to itself,
// so a reader can copy a link to that section. Posts only (src/pages/blogs/);
// guides and other markdown are left alone.
//
// It needs heading ids, so astro.config.mjs runs Astro's own rehypeHeadingIds
// first; the ids (and every link already pointing at them) are the ones Astro
// would have given anyway. The copy-on-click
// enhancement lives beside the Share script in src/layouts/Blog.astro; the
// look is in src/components/ui/prose.css.
import rehypeAutolinkHeadings from "rehype-autolink-headings";

const text = (node) =>
  node.type === "text" ? node.value : (node.children ?? []).map(text).join("");

const isPost = (file) => /[\\/]src[\\/]pages[\\/]blogs[\\/]/.test(file.path ?? file.history?.[0] ?? "");

export default function rehypeSectionLinks() {
  const autolink = rehypeAutolinkHeadings({
    behavior: "append",
    test: ["h2", "h3"],
    properties: (heading) => ({
      dataSectionLink: "",
      ariaLabel: `Link to section: ${text(heading).trim()}`,
    }),
    content: { type: "element", tagName: "span", properties: { ariaHidden: "true" }, children: [{ type: "text", value: "#" }] },
  });
  return (tree, file) => {
    if (isPost(file)) autolink(tree, file);
  };
}
