import { test, expect, type Page } from "@playwright/test";

// Intent (2026-12-17): the Summary at the top of the Eucharist post is a
// semantic Q&A list (a dl marked data-faq). Each answer ends with a visible
// "See more" link to its section, styled like any other link in the post; the
// question itself is plain bold text. The page carries the same Q&A as FAQPage
// JSON-LD, derived at build time from the dl (src/utils/rehype-faq.mjs), so
// the two cannot drift; the "See more" link is not part of the answer there.
// It looks like the numbered summary list it replaced: the visible changes are
// the bold text, now the full question, and the "See more" link.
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
      // each answer's text without its "See more" link
      answers: [...(dl?.querySelectorAll("dd") ?? [])].map((dd) => {
        const copy = dd.cloneNode(true) as Element;
        copy.querySelectorAll("[data-faq-more]").forEach((a) => a.remove());
        return copy.textContent ?? "";
      }),
      more: [...(dl?.querySelectorAll("dd") ?? [])].map((dd) =>
        [...dd.querySelectorAll("a")].map((a) => ({
          more: a.hasAttribute("data-faq-more"),
          href: a.getAttribute("href"),
          target: a.getAttribute("target"),
          label: a.getAttribute("aria-label"),
          text: a.textContent ?? "",
          last: dd.lastElementChild === a && !(a.nextSibling?.textContent ?? "").trim(),
          spaced: /\s$/.test(a.previousSibling?.textContent ?? ""),
        }))
      ),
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
    const { answers: dds } = await summaryPairs(page);
    expect(norm(dds[0])).toBe(
      "The sources I checked, from Paul to about AD 350, call it the body and blood of Christ. None describes it only as a memorial. They do not explain how."
    );
    expect(dds[2]).toContain("a tie to forgiveness of sins (Clement, Chrysostom, Ambrose)");
    expect(norm(dds[4])).toContain("The Didache and Justin make it every Lord’s Day.");
    expect(dds.join(" ")).not.toContain("What the Fathers believed about the Eucharist.");
  });

  test("the question is plain bold text, with no link in it", async ({ page }) => {
    await page.goto(POST);
    const { dts } = await summaryPairs(page);
    expect(dts).toHaveLength(6);
    for (const dt of dts) expect(dt.links).toEqual([]);
  });

  test("each answer ends with a See more link to its section, in the same tab", async ({ page }) => {
    await page.goto(POST);
    const { more } = await summaryPairs(page);
    expect(more).toHaveLength(6);
    for (const [i, links] of more.entries()) {
      expect(links).toEqual([
        {
          more: true,
          href: `#question-${i + 1}`,
          target: null,
          label: `See more: Question ${i + 1}`,
          text: "See more",
          last: true,
          spaced: true,
        },
      ]);
      await expect(page.locator(`.blog-body h2#question-${i + 1}`)).toHaveCount(1);
    }
  });

  // A "See" at the end of one line and "more" at the start of the next reads
  // as broken text, not a link.
  test("See more never breaks across two lines on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(POST);
    await page.evaluate(() => document.fonts.ready);
    const lines = await page
      .locator(".blog-body dl[data-faq] a[data-faq-more]")
      .evaluateAll((links) => links.map((a) => a.getClientRects().length));
    expect(lines).toEqual([1, 1, 1, 1, 1, 1]);
  });

  test("See more on item 4 goes to Question 4, below the sticky header", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(POST);
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".blog-body dl[data-faq] > div").nth(3).locator("a[data-faq-more]").click();
    await expect(page).toHaveURL(/#question-4$/);
    const place = () =>
      page.evaluate(() => {
        const header = document.querySelector("body > header, header.sticky")!.getBoundingClientRect().bottom;
        const heading = document.getElementById("question-4")!.getBoundingClientRect().top;
        return header > 0 && heading >= header && heading < innerHeight / 2;
      });
    // the jump may scroll smoothly; wait for it to land
    await expect.poll(place).toBe(true);
  });

  test("the page carries the same Q&A as FAQPage JSON-LD", async ({ page }) => {
    await page.goto(POST);
    const { dts, answers: dds } = await summaryPairs(page);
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
    for (const q of faq[0].mainEntity) expect(q.acceptedAnswer.text).not.toContain("See more");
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
          more: [...dl.querySelectorAll("dd a[data-faq-more]")].map((a) => pick(a, "color", "text-decoration-line")),
          // an ordinary link elsewhere in the post body (a Source link)
          plain: pick([...document.querySelectorAll(".blog-body p a[href^='http']")][0]!, "color", "text-decoration-line"),
        };
        ol.remove();
        return out;
      });
      expect(look.items).toHaveLength(6);
      expect(look.dl).toEqual(look.ol);
      for (const item of look.items) expect(item).toEqual(look.li);
      for (const dt of look.dts) expect(dt).toEqual({ display: "inline", ...look.strong });
      for (const dd of look.dds) expect(dd).toEqual({ display: "inline", "margin-left": "0px", "font-weight": "400" });
      expect(look.more).toHaveLength(6);
      expect(look.plain["text-decoration-line"]).toBe("underline");
      expect(look.plain.color).not.toBe(look.strong.color);
      for (const a of look.more) expect(a).toEqual(look.plain);
    });
  }
});
