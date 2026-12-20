// A post's published and updated dates, read from git history at build time
// so they are never typed by hand.
//
// "Updated" moves only when what a reader sees changes: the title or the
// markdown body. The fingerprint below is what decides that.

// Splits a markdown file into its frontmatter block and its body. A file
// without a frontmatter block is all body.
let splitFrontmatter = (source: string): (string, string) => {
  let normalised = source->String.replaceRegExp(/\r\n/g, "\n")
  switch normalised->String.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/) {
  | Some([_, Some(frontmatter), Some(body)]) => (frontmatter, body)
  | _ => ("", normalised)
  }
}

let collapse = (s: string) => s->String.replaceRegExp(/\s+/g, " ")->String.trim

// The title as written in the frontmatter, without surrounding quotes.
let title = (frontmatter: string): string =>
  switch frontmatter->String.match(/^title:[ \t]*(.*)$/m) {
  | Some([_, Some(raw)]) => {
      let t = raw->String.trim
      switch t->String.match(/^(["'])([\s\S]*)\1$/) {
      | Some([_, _, Some(inner)]) => inner
      | _ => t
      }
    }
  | _ => ""
  }

// SHA-256 of the title plus the body, whitespace collapsed. Tags,
// description, layout and other flags are not part of it.
let fingerprint = (source: string): string => {
  let (frontmatter, body) = splitFrontmatter(source)
  Node.sha256Hex(collapse(title(frontmatter)) ++ "\n" ++ collapse(body))
}
