// Drafts on the live site (intent 2026-12-27): each markdown file in the root
// drafts/ folder is readable at /drafts/<slug>/ (src/pages/drafts/), and the
// drafts pages are kept out of the sitemap (astro.config.mjs). Unlisted, not
// private: the pages are noindex and linked from nowhere.

// A draft file's slug: its name without ".md", the folder dropped. Only
// markdown files are drafts, and, as under src/pages, a name starting with "_"
// or "." is left out.
let slug = (file: string): option<string> => {
  let name = file->String.split("/")->Array.at(-1)->Option.getOr("")
  switch name->String.match(/^([^_.][^\/]*)\.md$/) {
  | Some([_, Some(slug)]) => Some(slug)
  | _ => None
  }
}

// Whether a page (a full URL or a path) is one of the drafts pages: the index
// at /drafts/ or a draft under it.
let isDraftPage = (page: string): bool => {
  let path = page->String.replaceRegExp(/^[a-z]+:\/\/[^\/]+/, "")
  path->String.startsWith("/drafts/")
}
