import type { Route } from "@playwright/test";
import fs from "node:fs";

// Formspree's captured replies (tests/fixtures/formspree/README.md).
export type FormspreeReply = "ok" | "invalid-email";

export const formspreeReply = (name: FormspreeReply) =>
  JSON.parse(fs.readFileSync(`tests/fixtures/formspree/${name}.json`, "utf8")) as {
    status: number;
    contentType: string;
    body: unknown;
  };

/** Answers a route with one of Formspree's captured replies. */
export const fulfillWith = (route: Route, name: FormspreeReply) => {
  const { status, contentType, body } = formspreeReply(name);
  return route.fulfill({ status, contentType, body: JSON.stringify(body) });
};
