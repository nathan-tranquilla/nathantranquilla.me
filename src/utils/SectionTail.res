// A heading's "#" (drawn after its last word, src/components/ui/prose.css)
// must never wrap onto a line of its own. src/utils/rehype-section-links.mjs
// wraps the last word in a span that does not break; this finds that word.

// Splits a text into what comes before its last word and the last word
// itself. Whitespace before the word stays with the head, any after it with
// the tail; a text with no word has an empty tail.
let split = (text: string): (string, string) =>
  switch text->String.match(/^([\s\S]*?)(\S+\s*)$/) {
  | Some([_, Some(head), Some(tail)]) => (head, tail)
  | _ => (text, "")
  }
