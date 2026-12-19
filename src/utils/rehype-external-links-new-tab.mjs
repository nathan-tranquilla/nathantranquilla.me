// Opt-in, per post: with `externalLinksInNewTab: true` in a post's frontmatter,
// every link that leaves the site (http or https, another host) gets
// target="_blank" and rel="noopener noreferrer", so a reader checking a source
// keeps their place. Section links ("#..."), relative links and links to
// nathantranquilla.me are left alone, and so is every post without the flag.
const SITE_HOST = "nathantranquilla.me";

// Also used by Quote.astro, so a hand-built quote's source opens the same way.
export const leavesSite = (href) => {
  if (typeof href !== "string" || !/^https?:\/\//i.test(href)) return false;
  try {
    return new URL(href).hostname.replace(/^www\./, "") !== SITE_HOST;
  } catch {
    return false;
  }
};

const visit = (node, fn) => {
  fn(node);
  for (const child of node.children ?? []) visit(child, fn);
};

export default function rehypeExternalLinksNewTab() {
  return (tree, file) => {
    if (file.data.astro?.frontmatter?.externalLinksInNewTab !== true) return;
    visit(tree, (node) => {
      if (node.type !== "element" || node.tagName !== "a" || !leavesSite(node.properties?.href)) return;
      const rel = new Set([].concat(node.properties.rel ?? []).flatMap((r) => String(r).split(/\s+/)).filter(Boolean));
      rel.add("noopener");
      rel.add("noreferrer");
      node.properties.target = "_blank";
      node.properties.rel = [...rel];
    });
  };
}
