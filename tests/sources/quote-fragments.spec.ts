import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fromHtml } from "hast-util-from-html";
import { anchorsOf, missing } from "../../src/scripts/QuoteSources.res.mjs";

// Intent (2026-12-22): tapping a quote's source opens the page at the quoted
// passage, highlighted. This checks it against the live sources: for every
// quote figure in the built site (dist/), it fetches the source link's page
// and looks for both anchors of its text fragment in the page's text, as a
// browser would. Run with `rake sources`; it is never part of `rake test`.
// A failure names the post, the citation and the anchor that is missing. To
// fix one, give that Source link an override in the post (its own
// #:~:text=start,end, with words that are on the page), or a bare `#` to
// switch it off where no anchor can be verified.

const DIST = path.resolve("dist");
const UA = "Mozilla/5.0 (compatible; quote-source-check)";

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };
type Quote = { post: string; citation: string; href: string };

const htmlFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : e.name.endsWith(".html") ? [p] : [];
  });

const all = (node: Node, test: (n: Node) => boolean): Node[] => [
  ...(test(node) ? [node] : []),
  ...(node.children ?? []).flatMap((c) => all(c, test)),
];
const isEl = (tag: string) => (n: Node) => n.type === "element" && n.tagName === tag;

function quotes(): Quote[] {
  return htmlFiles(DIST).flatMap((file) => {
    const tree = fromHtml(fs.readFileSync(file, "utf8")) as Node;
    const post = "/" + path.relative(DIST, path.dirname(file)).split(path.sep).join("/") + "/";
    return all(tree, (n) => isEl("figure")(n) && n.properties?.dataQuote !== undefined).flatMap((fig) => {
      const caption = all(fig, isEl("figcaption"))[0];
      const link = caption && all(caption, isEl("a"))[0];
      const button = caption && all(caption, isEl("button"))[0];
      if (!link) return [];
      return [{ post, citation: String(button?.properties?.dataCitation ?? ""), href: String(link.properties!.href) }];
    });
  });
}

// The page's text as a browser lays it out: no script, style or head; a
// newline at every block's edge; other whitespace collapsed to one space.
const SKIP = new Set(["script", "style", "noscript", "template", "head", "title"]);
const BLOCK = new Set([
  "address", "article", "aside", "blockquote", "body", "br", "dd", "div", "dl", "dt", "figcaption", "figure",
  "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre",
  "section", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);
function pageText(html: string): string {
  const parts: string[] = [];
  const walk = (n: Node) => {
    if (n.type === "text") parts.push(n.value!);
    if (n.type === "element" && SKIP.has(n.tagName!)) return;
    const block = n.type === "element" && BLOCK.has(n.tagName!);
    if (block) parts.push("\n");
    (n.children ?? []).forEach(walk);
    if (block) parts.push("\n");
  };
  walk(fromHtml(html) as Node);
  return parts
    .join("")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n[\s]*/g, "\n");
}

async function fetchText(url: string): Promise<string> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" }, signal: AbortSignal.timeout(30_000), redirect: "follow" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get("content-type") ?? "";
      // A PDF or other file has no text this can read; opt it out with a bare `#`.
      if (!/html/i.test(type)) throw new Error(`not an HTML page (${type})`);
      return pageText(await res.text());
    } catch (e) {
      if (String(e).includes("not an HTML page")) throw e;
      last = e;
      await new Promise((r) => setTimeout(r, 2_000));
    }
  }
  throw new Error(`could not fetch: ${last}`);
}

test("every quote's text fragment finds its passage on the source page", async () => {
  const found = quotes();
  expect(found.length, "no quote figures in dist/; did the build run?").toBeGreaterThan(20);
  const pages = new Map<string, Promise<string>>();
  const failures: string[] = [];
  let checked = 0;
  let optedOut = 0;
  for (const q of found) {
    const anchors = anchorsOf(q.href);
    if (!anchors) {
      optedOut++;
      continue;
    }
    const url = q.href.split("#")[0];
    if (!pages.has(url)) pages.set(url, fetchText(url));
    let text: string;
    try {
      text = await pages.get(url)!;
    } catch (e) {
      failures.push(`${q.post} | ${q.citation} | ${url}: ${(e as Error).message}`);
      continue;
    }
    checked++;
    for (const a of missing(text, anchors)) failures.push(`${q.post} | ${q.citation} | missing anchor: "${a}"`);
  }
  console.log(`${found.length} quotes, ${checked} checked against ${pages.size} pages, ${optedOut} opted out`);
  expect(failures, failures.join("\n")).toEqual([]);
});
