// The keywords a post advertises, in its keywords meta tag and its JSON-LD
// (src/layouts/Blog.astro). A post's own frontmatter `keywords:` win; a post
// without them (or with an empty list) uses its tags, so a theology post never
// inherits the site-wide software keywords.

type frontmatter = {
  keywords?: array<string>,
  tags: array<string>,
}

let choose = (fm: frontmatter): array<string> =>
  switch fm.keywords {
  | Some(keywords) if keywords->Array.length > 0 => keywords
  | _ => fm.tags
  }
