import { test, expect } from "@playwright/test";
// Compiled from src/utils/SectionTail.res (rake test compiles it first).
import * as SectionTail from "../../src/utils/SectionTail.res.mjs";

// Intent (2026-12-23): a heading's "#" never wraps onto a line of its own. The
// heading's last word is wrapped (with the "#" drawn after it) in a span that
// does not break; this splits a text into what comes before that word and the
// word itself.

test("splits off the last word, keeping the space with the head", () => {
  expect(SectionTail.split("First Apology 65")).toEqual(["First Apology ", "65"]);
});

test("a single word is all tail", () => {
  expect(SectionTail.split("Question")).toEqual(["", "Question"]);
});

test("trailing whitespace stays with the tail", () => {
  expect(SectionTail.split("Question 1 ")).toEqual(["Question ", "1 "]);
});

test("text that is all whitespace has no tail", () => {
  expect(SectionTail.split("  ")).toEqual(["  ", ""]);
  expect(SectionTail.split("")).toEqual(["", ""]);
});
