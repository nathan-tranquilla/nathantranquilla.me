// A post's published and updated dates, read from git history at build time
// so they are never typed by hand.
//
// "Updated" moves only when what a reader sees changes: the title, the words
// of the body or a link address. The fingerprint below is what decides that.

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

// Markdown and HTML parsers, just enough to read the words and the links.
type rec mdNode = {
  @as("type") kind: string,
  value?: string,
  url?: string,
  alt?: string,
  children?: array<mdNode>,
}
@module("mdast-util-from-markdown") external fromMarkdown: string => mdNode = "fromMarkdown"

type hProperties = {href?: string}
type rec hNode = {
  @as("type") kind: string,
  value?: string,
  properties?: hProperties,
  children?: array<hNode>,
}
type fromHtmlOptions = {fragment: bool}
@module("hast-util-from-html") external fromHtml: (string, fromHtmlOptions) => hNode = "fromHtml"

// What a reader sees in raw HTML: its text and its link addresses. Tags,
// classes, data-* attributes and comments are left out.
let rec htmlWords = (node: hNode, out: array<string>) => {
  switch node.kind {
  | "text" => out->Array.push(node.value->Option.getOr(""))
  | _ => ()
  }
  switch node.properties {
  | Some({href}) => out->Array.push(`<${href}>`)
  | _ => ()
  }
  node.children->Option.getOr([])->Array.forEach(child => htmlWords(child, out))
}

// What a reader sees in markdown: text, code, link addresses and image alt
// text. Heading levels, emphasis, list and quote markers are
// structure, not words, so they leave nothing behind.
let rec markdownWords = (node: mdNode, out: array<string>) => {
  switch node.kind {
  | "html" => htmlWords(fromHtml(node.value->Option.getOr(""), {fragment: true}), out)
  | _ => node.value->Option.forEach(v => out->Array.push(v))
  }
  // Links and link definitions carry an address; an image's is not a link.
  if node.kind != "image" {
    node.url->Option.forEach(url => out->Array.push(`<${url}>`))
  }
  node.alt->Option.forEach(alt => out->Array.push(alt))
  node.children->Option.getOr([])->Array.forEach(child => markdownWords(child, out))
}

let words = (body: string): string => {
  let out = []
  markdownWords(fromMarkdown(body), out)
  collapse(out->Array.join(" "))
}

// SHA-256 of the title plus the reader's words and link addresses, whitespace
// collapsed. Formatting, tags, description, layout and other flags are not
// part of it.
let fingerprint = (source: string): string => {
  let (frontmatter, body) = splitFrontmatter(source)
  Node.sha256Hex(collapse(title(frontmatter)) ++ "\n" ++ words(body))
}

type dates = {published: string, updated: string}

let isDraft = (source: string) => {
  let (frontmatter, _) = splitFrontmatter(source)
  frontmatter->String.match(/^draft:[ \t]*true[ \t]*$/m)->Option.isSome
}

let git = (root: string, args: array<string>): string =>
  Node.execFileSync(
    "git",
    ["-C", root, ...args],
    {encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"]},
  )

// "2026-01-05" (git's %cs) -> "2026/01/05" (the site's frontmatter format)
let slashed = (isoDate: string) => isoDate->String.replaceAll("-", "/")

type version = {date: string, source: string}

// Every committed version of the file, oldest first, following renames. The
// date is the committer date in the committer's own offset (%cs), so the
// answer doesn't depend on the build machine's time zone.
let versions = (root: string, path: string): array<version> =>
  git(root, ["log", "--follow", "--format=%x00%H %cs", "--name-only", "--", path])
  ->String.split("\x00")
  ->Array.filterMap(chunk => {
    let lines = chunk->String.split("\n")->Array.filter(l => l->String.trim != "")
    switch (lines[0], lines[lines->Array.length - 1]) {
    | (Some(header), Some(pathThen)) if lines->Array.length >= 2 =>
      switch header->String.split(" ") {
      | [sha, date] =>
        // A commit that deleted the file has no version to read.
        try Some({date: slashed(date), source: git(root, ["show", `${sha}:${pathThen}`])}) catch {
        | JsExn(_) => None
        }
      | _ => None
      }
    | _ => None
    }
  })
  ->Array.toReversed

// Published: the first commit where the file is a live post (not a draft).
// Updated: the last commit after that where the fingerprint changed. A
// working copy whose fingerprint differs from the last commit counts as
// `today`; so does a post never committed live.
let forPost = (root: string, path: string, today: string): dates => {
  let history = versions(root, path)
  let published = ref(None)
  let updated = ref(None)
  let lastFingerprint = ref("")
  history->Array.forEach(({date, source}) =>
    switch published.contents {
    | None =>
      if !isDraft(source) {
        published := Some(date)
        updated := Some(date)
        lastFingerprint := fingerprint(source)
      }
    | Some(_) => {
        let fp = fingerprint(source)
        if fp != lastFingerprint.contents {
          updated := Some(date)
          lastFingerprint := fp
        }
      }
    }
  )
  let file = Node.joinPath([root, path])
  let committed = history[history->Array.length - 1]->Option.map(v => fingerprint(v.source))
  let uncommitted =
    Node.existsSync(file) && Some(fingerprint(Node.readFileSync(file, "utf8"))) != committed
  switch (published.contents, updated.contents) {
  | (Some(published), Some(updated)) => {published, updated: uncommitted ? today : updated}
  | _ => {published: today, updated: today}
  }
}

let pad2 = (n: int) => n->Int.toString->String.padStart(2, "0")

// The build machine's local calendar date, "YYYY/MM/DD": the date an
// uncommitted change is given.
let today = (): string => {
  let now = Date.make()
  `${now->Date.getFullYear->Int.toString}/${pad2(now->Date.getMonth + 1)}/${pad2(now->Date.getDate)}`
}

let roots: dict<string> = Dict.make()

// The top of the repo (or worktree) holding a directory.
let rootOf = (dir: string): string =>
  switch roots->Dict.get(dir) {
  | Some(root) => root
  | None => {
      let root = git(dir, ["rev-parse", "--show-toplevel"])->String.trim
      roots->Dict.set(dir, root)
      root
    }
  }

let cache: dict<dates> = Dict.make()

// A post's dates from its absolute path, whatever the working directory, so
// a build in a throwaway worktree reads that worktree's history. Memoised for
// the build; the key holds HEAD and the working copy's fingerprint, so the
// dev server notices a new commit or an edit.
let forFile = (file: string): dates => {
  let real = Node.realpathSync(file)
  let root = rootOf(Node.dirname(real))
  let path = Node.relativePath(root, real)
  let day = today()
  let key = [
    real,
    git(root, ["rev-parse", "HEAD"])->String.trim,
    fingerprint(Node.readFileSync(real, "utf8")),
    day,
  ]->Array.join("\x00")
  switch cache->Dict.get(key) {
  | Some(dates) => dates
  | None => {
      let dates = forPost(root, path, day)
      cache->Dict.set(key, dates)
      dates
    }
  }
}
