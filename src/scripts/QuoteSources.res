// The live check of quote sources: tests/sources/quote-fragments.spec.ts,
// run by `rake sources`, never by `rake test` or `rake ship`. The spec
// flattens each source page to text (a newline between blocks, other
// whitespace collapsed) and asks these pure functions whether a quote's
// text fragment would find its passage there. Tests:
// tests/unit/quote-sources.spec.ts.

@val external decodeURIComponent: string => string = "decodeURIComponent"

// The anchors of a link's text fragment, decoded: [start] or [start, end].
// A prefix- or -suffix is context, not an anchor, and is dropped; only the
// first text directive is read. None for a link without one.
let anchorsOf = (href: string): option<array<string>> =>
  switch href->String.split("#:~:")->Array.get(1) {
  | None => None
  | Some(directives) =>
    directives
    ->String.split("&")
    ->Array.find(d => d->String.startsWith("text="))
    ->Option.map(d =>
      d
      ->String.sliceToEnd(~start=5)
      ->String.split(",")
      ->Array.filter(part => !(part->String.endsWith("-") || part->String.startsWith("-")))
      ->Array.map(decodeURIComponent)
    )
  }

let wordChar = %re("/[\p{L}\p{N}]/u")
let isWord = (text, i) =>
  i >= 0 && i < text->String.length && wordChar->RegExp.test(text->String.charAt(i))

// Where the anchor first starts at or after `from`, case ignored, as whole
// words (no letter or digit just outside it). The page text keeps a newline
// between blocks, and an anchor never holds one, so no match spans a block.
let rec findFrom = (text, anchor, from) => {
  let i = text->String.toLowerCase->String.indexOfFrom(anchor->String.toLowerCase, from)
  if i < 0 {
    None
  } else if isWord(text, i - 1) || isWord(text, i + anchor->String.length) {
    findFrom(text, anchor, i + 1)
  } else {
    Some(i)
  }
}

// The anchors a browser would not find in the page's text: start anywhere,
// end after the start.
let missing = (text: string, anchors: array<string>): array<string> =>
  switch anchors {
  | [start] => findFrom(text, start, 0)->Option.isSome ? [] : [start]
  | [start, end_] =>
    switch findFrom(text, start, 0) {
    | None => findFrom(text, end_, 0)->Option.isSome ? [start] : [start, end_]
    | Some(i) => findFrom(text, end_, i + start->String.length)->Option.isSome ? [] : [end_]
    }
  | _ => anchors
  }
