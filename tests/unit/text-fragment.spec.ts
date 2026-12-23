import { test, expect } from "@playwright/test";
import { fragment } from "../../src/components/ui/TextFragment.res.mjs";

// UI library: Quote (intent approved 2026-12-22). A quote's source link gets
// a text fragment, so the source page opens scrolled to the passage with it
// highlighted: `#:~:text=<first 4 words>,<last 4 words>`, from the quote's
// own text. An ellipsis is never spanned: start comes from the words before
// the first one, end from the words after the last. A quote of 8 words or
// fewer is one anchor, whole. Quotation marks and punctuation at the edges of
// an anchor are trimmed; the rest is percent-encoded, `-` included.

test("a long quote anchors on its first four and last four words", () => {
  // Ignatius, Ephesians 20 (Eucharist post, Question 3)
  expect(
    fragment(
      "breaking one and the same bread, which is the medicine of immortality, and the antidote to prevent us from dying, but [which causes] that we should live for ever in Jesus Christ."
    )
  ).toBe("#:~:text=breaking%20one%20and%20the,ever%20in%20Jesus%20Christ");
});

test("an ellipsis is never spanned: start before the first, end after the last", () => {
  // Cyril, Catechetical Lecture 22.1, with a bracketed ellipsis
  expect(
    fragment(
      "Even of itself the teaching of the Blessed Paul is sufficient to give you a full assurance concerning those Divine Mysteries, of which having been deemed worthy, ye are become of the same body and blood with Christ. […] Since then He Himself declared and said of the Bread, This is My Body, who shall dare to doubt any longer? And since He has Himself affirmed and said, This is My Blood, who shall ever hesitate, saying, that it is not His blood?"
    )
  ).toBe("#:~:text=Even%20of%20itself%20the,is%20not%20His%20blood");
  // Cyprian (who-may-administer post): several bare ellipses
  expect(
    fragment(
      "And the bishop should be chosen in the presence of the people, who have most fully known the life of each one … all the neighbouring bishops of the same province should assemble … by the suffrage of the whole brotherhood"
    )
  ).toBe("#:~:text=And%20the%20bishop%20should,of%20the%20whole%20brotherhood");
});

test("a short quote with an ellipsis still takes each anchor from its own side", () => {
  // Saddleback (Eucharist post, Question 5): nine words, three dots, no spaces
  expect(fragment("We just observe the elements...the bread and the juice.")).toBe(
    "#:~:text=We%20just%20observe%20the,bread%20and%20the%20juice"
  );
  // a segment shorter than four words gives what it has
  expect(fragment("Moses was holding a rod … and none could drink")).toBe(
    "#:~:text=Moses%20was%20holding%20a,and%20none%20could%20drink"
  );
  expect(fragment("one two … three four five six seven")).toBe("#:~:text=one%20two,four%20five%20six%20seven");
});

test("a trailing ellipsis is trimmed, not an anchor", () => {
  // Who-may-administer post
  expect(fragment("A bishop is considered legitimate if he has been ordained into the Apostolic succession by at least two...")).toBe(
    "#:~:text=A%20bishop%20is%20considered,by%20at%20least%20two"
  );
});

test("a quote of eight words or fewer is one anchor, commas encoded", () => {
  // ReScript optimization post, straight quotes as written
  expect(fragment('"hidden classes, inline caching, avoiding deopts, etc"')).toBe(
    "#:~:text=hidden%20classes%2C%20inline%20caching%2C%20avoiding%20deopts%2C%20etc"
  );
});

test("curly quotation marks at the edges are trimmed", () => {
  expect(fragment("“hidden classes, inline caching, avoiding deopts, etc.”")).toBe(
    "#:~:text=hidden%20classes%2C%20inline%20caching%2C%20avoiding%20deopts%2C%20etc"
  );
  expect(fragment("‘bread & wine’")).toBe("#:~:text=bread%20%26%20wine");
});

test("a dash is encoded, so it cannot be read as a prefix or suffix marker", () => {
  // Eagle Brook (Eucharist post, Question 5)
  expect(fragment("The supper re-presents the presence of the risen Christ in the church.")).toBe(
    "#:~:text=The%20supper%20re%2Dpresents%20the,Christ%20in%20the%20church"
  );
});

test("whitespace is collapsed, and a quote with no words gives no fragment", () => {
  expect(fragment("  medicine   of\n immortality ")).toBe("#:~:text=medicine%20of%20immortality");
  expect(fragment("  … ")).toBe("");
});
