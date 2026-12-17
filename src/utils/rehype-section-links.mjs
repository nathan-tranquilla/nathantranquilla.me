// Section links: every h2 and h3 in a post is wholly a link to itself, so a
// reader can copy a link to that section by tapping or clicking the heading.
// The link's accessible name is the heading's own text; the "#" hint is drawn
// by CSS (::after), so it is not part of that text. Posts only (src/pages/blogs/);
// guides and other markdown are left alone.
//
// It needs heading ids, so astro.config.mjs runs Astro's own rehypeHeadingIds
// first; the ids (and every link already pointing at them) are the ones Astro
// would have given anyway. The copy-on-click
// enhancement lives beside the Share script in src/layouts/Blog.astro; the
// look is in src/components/ui/prose.css.
import rehypeAutolinkHeadings from "rehype-autolink-headings";

const isPost = (file) => /[\\/]src[\\/]pages[\\/]blogs[\\/]/.test(file.path ?? file.history?.[0] ?? "");

export default function rehypeSectionLinks() {
  const autolink = rehypeAutolinkHeadings({
    behavior: "wrap",
    test: ["h2", "h3"],
    properties: { dataSectionLink: "" },
  });
  return (tree, file) => {
    if (isPost(file)) autolink(tree, file);
  };
}
