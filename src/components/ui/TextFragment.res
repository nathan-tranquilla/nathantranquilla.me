// UI library: Quote, the text fragment on a source link. quote.mjs adds what
// this returns to the first link of a quote's caption, so the source page
// opens scrolled to the passage with it highlighted, in browsers that
// support text fragments; the rest ignore it and open the page as before.
//
//   #:~:text=<first 4 words>,<last 4 words>
//
// taken from the quote's own text (the blockquote, without the curly marks
// the share message adds). An ellipsis ("…", "...", or either in square
// brackets) is never spanned, since the page has text there that the quote
// leaves out: start is the first words before the first ellipsis, end the
// last words after the last one, fewer than 4 where that stretch is shorter.
// A quote of 8 words or fewer with no ellipsis inside is one anchor, whole.
// Quotation marks and punctuation at the edges of an anchor are trimmed;
// the anchors are percent-encoded, with `-` as %2D, so a dash is never read
// as the fragment's prefix or suffix marker.

@val external encodeURIComponent: string => string = "encodeURIComponent"

let ellipsis = %re("/\[?(?:…|\.\.\.)\]?/g")
let edges = %re("/^[\s\"'“”‘’.,;:!?()\[\]—–-]+|[\s\"'“”‘’.,;:!?()\[\]—–-]+$/g")
let space = %re("/\s+/")

let trim = text => text->String.replaceRegExp(edges, "")

let wordsOf = segment =>
  segment
  ->trim
  ->String.splitByRegExp(space)
  ->Array.filterMap(w => w)
  ->Array.filter(w => w != "")

let encode = anchor => anchor->trim->encodeURIComponent->String.replaceAll("-", "%2D")

let fragment = (quote: string) => {
  let segments =
    quote
    ->String.splitByRegExp(ellipsis)
    ->Array.filterMap(s => s)
    ->Array.map(wordsOf)
    ->Array.filter(ws => ws->Array.length > 0)
  switch (segments[0], segments[segments->Array.length - 1]) {
  | (Some(first), Some(last)) =>
    let whole = segments->Array.length == 1 && first->Array.length <= 8
    if whole {
      `#:~:text=${first->Array.join(" ")->encode}`
    } else {
      let start = first->Array.slice(~start=0, ~end=4)->Array.join(" ")
      let end_ = last->Array.sliceToEnd(~start=Math.Int.max(0, last->Array.length - 4))->Array.join(" ")
      `#:~:text=${start->encode},${end_->encode}`
    }
  | _ => ""
  }
}
