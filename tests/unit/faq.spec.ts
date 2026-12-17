import { test, expect, type Page } from "@playwright/test";

// Intent (2026-12-17): the Summary at the top of the Eucharist post is a
// semantic Q&A list (a dl marked data-faq). Each question links to its
// section, and the page carries the same Q&A as FAQPage JSON-LD, derived at
// build time from the dl (src/utils/rehype-faq.mjs), so the two cannot drift.
// It looks like the numbered summary list it replaced: the only visible change
// is the bold text, now the full question, and a link.
const POST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";

const QUESTIONS = [
  "What did the early Church Fathers believe about the nature of the Eucharist: truly the body and blood of Christ, or merely a memorial?",
  "When and how does the bread and wine become the body and blood of Christ?",
  "What did the Fathers believe communion accomplished for them, and why was it central to worship?",
  "Which churches today hold that the Eucharist is only a memorial, and not truly the body and blood of Christ?",
  "How often did the early Church gather around the Lord’s table?",
  "Which denominations have moved from the table to the preacher and sermon as the center of the gathering?",
];

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

// The elements between the Summary heading and the next h2.
const summaryPairs = (page: Page) =>
  page.evaluate(() => {
    const h2 = document.querySelector(".blog-body h2#summary")!;
    const els: Element[] = [];
    for (let el = h2.nextElementSibling; el && el.tagName !== "H2"; el = el.nextElementSibling) els.push(el);
    const dl = els.find((e) => e.matches("dl"));
    return {
      lists: els.flatMap((e) => [e, ...e.querySelectorAll("ol, ul, dl")]).filter((e) => e.matches("ol, ul, dl")).map((e) => e.tagName),
      faq: dl?.hasAttribute("data-faq") ?? false,
      dts: [...(dl?.querySelectorAll("dt") ?? [])].map((dt) => ({
        text: dt.textContent ?? "",
        links: [...dt.querySelectorAll("a")].map((a) => ({
          href: a.getAttribute("href"),
          target: a.getAttribute("target"),
          text: a.textContent ?? "",
        })),
      })),
      dds: [...(dl?.querySelectorAll("dd") ?? [])].map((dd) => dd.textContent ?? ""),
    };
  });

// JSON-LD as served: read from the HTML, so a script that only client JS adds
// would not count.
const servedSchemas = async (page: Page, url: string) => {
  const html = await (await page.request.get(url)).text();
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) =>
    JSON.parse(m[1])
  );
};

test.describe("the Eucharist summary as an FAQ", () => {
  test("is a dl of six question and answer pairs, not a numbered list", async ({ page }) => {
    await page.goto(POST);
    const s = await summaryPairs(page);
    expect(s.lists).toEqual(["DL"]);
    expect(s.faq).toBe(true);
    expect(s.dts.map((d) => norm(d.text))).toEqual(QUESTIONS);
    expect(s.dds).toHaveLength(6);
  });

  test("keeps each summary answer as it was, without the short bold label", async ({ page }) => {
    await page.goto(POST);
    const { dds } = await summaryPairs(page);
    expect(norm(dds[0])).toBe(
      "The sources I checked, from Paul to about AD 350, call it the body and blood of Christ. None describes it only as a memorial. They do not explain how."
    );
    expect(dds[2]).toContain("a tie to forgiveness of sins (Clement, Chrysostom, Ambrose)");
    expect(norm(dds[4])).toContain("The Didache and Justin make it every Lord’s Day.");
    expect(dds.join(" ")).not.toContain("What the Fathers believed about the Eucharist.");
  });

  test("each question links to its section, in the same tab", async ({ page }) => {
    await page.goto(POST);
    const { dts } = await summaryPairs(page);
    expect(dts).toHaveLength(6);
    for (const [i, dt] of dts.entries()) {
      expect(dt.links).toEqual([{ href: `#question-${i + 1}`, target: null, text: dt.text }]);
      await expect(page.locator(`.blog-body h2#question-${i + 1}`)).toHaveCount(1);
    }
  });

  test("the page carries the same Q&A as FAQPage JSON-LD", async ({ page }) => {
    await page.goto(POST);
    const { dts, dds } = await summaryPairs(page);
    const faq = (await servedSchemas(page, POST)).filter((s) => s["@type"] === "FAQPage");
    expect(faq).toHaveLength(1);
    expect(faq[0]["@context"]).toBe("https://schema.org");
    expect(faq[0].mainEntity).toEqual(
      dts.map((dt, i) => ({
        "@type": "Question",
        name: norm(dt.text),
        acceptedAnswer: { "@type": "Answer", text: norm(dds[i]) },
      }))
    );
  });

  test("a post without the marker has no FAQPage JSON-LD", async ({ page }) => {
    await page.goto("/blogs/the-4-pillars-of-next-gen-web-dev/");
    const schemas = await servedSchemas(page, "/blogs/the-4-pillars-of-next-gen-web-dev/");
    expect(schemas.some((s) => s["@type"] === "Article")).toBe(true);
    expect(schemas.filter((s) => s["@type"] === "FAQPage")).toEqual([]);
  });
});

// The look of the numbered list it replaced, measured off an ol in the same
// post body, so the two cannot drift apart.
test.describe("the FAQ looks like the numbered summary list", () => {
  for (const width of [375, 1280]) {
    test(`numbered items, bold question, answer running on after it (${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(POST);
      const look = await page.evaluate(() => {
        const dl = document.querySelector(".blog-body dl[data-faq]")!;
        // a reference ordered list, styled by the same prose rules
        const ol = document.createElement("ol");
        ol.innerHTML = "<li><strong>Label.</strong> Answer</li>";
        dl.parentElement!.insertBefore(ol, dl);
        const li = ol.querySelector("li")!;
        const strong = ol.querySelector("strong")!;
        const items = [...dl.children];
        const pick = (el: Element, ...props: string[]) =>
          Object.fromEntries(props.map((p) => [p, getComputedStyle(el).getPropertyValue(p)]));
        const box = ["margin-top", "margin-bottom", "padding-left", "line-height", "color", "font-family", "font-size"];
        const out = {
          ol: pick(ol, "margin-top", "margin-bottom", "padding-left"),
          dl: pick(dl, "margin-top", "margin-bottom", "padding-left"),
          li: pick(li, "display", "list-style-type", ...box),
          items: items.map((it) => pick(it, "display", "list-style-type", ...box)),
          strong: pick(strong, "font-weight", "color", "font-family", "font-size"),
          dts: [...dl.querySelectorAll("dt")].map((dt) => pick(dt, "display", "font-weight", "color", "font-family", "font-size")),
          dds: [...dl.querySelectorAll("dd")].map((dd) => pick(dd, "display", "margin-left", "font-weight")),
          links: [...dl.querySelectorAll("dt a")].map((a) => pick(a, "color", "text-decoration-line")),
        };
        ol.remove();
        return out;
      });
      expect(look.items).toHaveLength(6);
      expect(look.dl).toEqual(look.ol);
      for (const item of look.items) expect(item).toEqual(look.li);
      for (const dt of look.dts) expect(dt).toEqual({ display: "inline", ...look.strong });
      for (const dd of look.dds) expect(dd).toEqual({ display: "inline", "margin-left": "0px", "font-weight": "400" });
      for (const a of look.links) expect(a).toEqual({ color: look.strong.color, "text-decoration-line": "none" });
    });
  }

  test("the question link underlines on hover and on keyboard focus", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST);
    const link = page.locator(".blog-body dl[data-faq] dt a").first();
    const line = () => link.evaluate((a) => getComputedStyle(a).textDecorationLine);
    expect(await line()).toBe("none");
    await link.hover();
    expect(await line()).toBe("underline");
    await page.mouse.move(0, 0);
    expect(await line()).toBe("none");
    await link.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(await line()).toBe("underline");
  });
});
