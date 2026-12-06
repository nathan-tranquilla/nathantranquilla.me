export type ViewCountPlacement = "top" | "hidden";

// A count under 1,000 tells a new reader few people came, so it stays hidden.
// From 1,000 it sits under the title, where it works as a reason to read.
const SHOW_AT = 1000;

/** Where a post shows its view count, if at all. */
export const viewCountPlacement = (count: number): ViewCountPlacement =>
  count >= SHOW_AT ? "top" : "hidden";
