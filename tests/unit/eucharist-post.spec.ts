import { test, expect } from "@playwright/test";

const URL = "/blogs/the-eucharist-six-questions-with-patristic-sources/";

test.describe("The Eucharist post", () => {
  test("renders the summary and all six questions", async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The Eucharist: Six Questions With Patristic Sources"
    );
    // The heading's own words: each ends in a "#" section link, which is not part of its text.
    const h2s = await page.locator(".blog-body h2").evaluateAll((hs) =>
      hs.map((h) => {
        const words = h.cloneNode(true) as HTMLElement;
        words.querySelectorAll("[data-section-link]").forEach((a) => a.remove());
        return words.textContent ?? "";
      })
    );
    expect(h2s.map((t) => t.trim())).toEqual([
      "Summary",
      ...[1, 2, 3, 4, 5, 6].map((n) => `Question ${n}`),
    ]);
  });

  test("is filed under Theology, not Web Development", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator('meta[property="article:section"]')).toHaveAttribute("content", "Theology");
  });

  test("links its sources with absolute http(s) URLs", async ({ page }) => {
    await page.goto(URL);
    const hrefs = await page
      .locator("main a[href^='http']")
      .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href));
    const external = hrefs.filter((h) => !h.startsWith("https://nathantranquilla.me"));
    expect(external.length).toBeGreaterThan(20);
    for (const h of external) expect(() => new globalThis.URL(h)).not.toThrow();
  });

  // Accept 5 (revised 2026-12-17): the post is laid out as per-source
  // headings, summaries as text and excerpts as real block quotes, rather than
  // bullets with "Summary:", "Excerpt:" and "Link:" sub-bullets.
  test("lays out sources as text and block quotes, not labelled bullets", async ({ page }) => {
    await page.goto(URL);
    const items = await page.locator(".blog-body li").allTextContents();
    const labelled = items.map((t) => t.trim()).filter((t) => /^(Summary:|Excerpt|Links?:)/.test(t));
    expect(labelled).toEqual([]);
  });

  test("every question section quotes at least one source", async ({ page }) => {
    await page.goto(URL);
    const counts = await page.evaluate(() => {
      const out: Record<string, number> = {};
      for (const h2 of document.querySelectorAll(".blog-body h2")) {
        const words = h2.cloneNode(true) as HTMLElement;
        words.querySelectorAll("[data-section-link]").forEach((a) => a.remove());
        const name = words.textContent?.trim() ?? "";
        if (!name.startsWith("Question")) continue;
        let n = 0;
        for (let el = h2.nextElementSibling; el && el.tagName !== "H2"; el = el.nextElementSibling) {
          if (el.matches("blockquote")) n++;
          n += el.querySelectorAll("blockquote").length;
        }
        out[name] = n;
      }
      return out;
    });
    expect(Object.keys(counts)).toHaveLength(6);
    for (const [name, n] of Object.entries(counts)) expect(n, name).toBeGreaterThan(0);
  });

  // Every source URL the post was published with, unchanged.
  const SOURCE_URLS = [
    "https://anabaptistworld.org/confession-faith-roundtable-lords-supper/",
    "https://bible.com/bible/1/ACT.2.42,46-47",
    "https://biblehub.com/encyclopedia/1_corinthians/10-16.htm",
    "https://biblehub.com/library/ambrose/works_and_letters_of_st_ambrose/chapter_ix_in_order_that.htm",
    "https://bkv.unifr.ch/en/works/cpg-1073a/versions/the-first-apology-of-justin/divisions/67",
    "https://bkv.unifr.ch/works/cpg-1025/versions/epistles-of-ignatius/divisions/22/",
    "https://bkv.unifr.ch/works/cpg-1025/versions/epistles-of-ignatius/divisions/61/",
    "https://bkv.unifr.ch/works/cpg-1076/versions/dialogue-of-justin-philosopher-and-martyr-with-trypho-a-jew/divisions/42",
    "https://bkv.unifr.ch/works/cpg-1753/versions/the-teaching-of-the-twelve-apostles/divisions/11",
    "https://bkv.unifr.ch/works/cpg-1753/versions/the-teaching-of-the-twelve-apostles/divisions/15/",
    "https://blogs.efca.org/strands-of-thought/posts/the-ordinances-and-the-efca-what-we-affirm-what-we-deny",
    "https://calvarycch.org/what-we-believe/communion/",
    "https://ccel.org/ccel/lightfoot/fathers.ii.viii.html",
    "https://ccel.org/ccel/schaff/encyc07/htm/ii.v.xlii.iv.iii.htm",
    "https://ccel.org/ccel/schaff/npnf209.iii.iv.iv.xiii.html",
    "https://centerforbaptistrenewal.com/blog/2024/7/11/thomas-granthams-robust-memorialism",
    "https://centernet.pcusa.org/wp-content/uploads/geneva1.pdf",
    "https://learn.ligonier.org/articles/battle-table",
    "https://logoslibrary.org/justin/apology1/67.html",
    "https://mbcpathway.com/?p=44815",
    "https://men.ag.org/-/media/Men/DiscipleshipResources/16-Fundamental-Truths-revised/6-Ordances-of-the-Church---revised.pdf",
    "https://plymouthbrethren.org/node/12072",
    "https://reformedworship.org/resource/lords-supper-how-often",
    "https://sb-web.s3-us-west-1.amazonaws.com/saddleback.com/connect/smallgroups/downloads/Celebrating+The+Lord_s+Supper+in+your+Small+Group.pdf",
    "https://updatedworks.com/ambrose-of-milan/de-sacramentis/",
    "https://wordandway.org/2012/09/21/closed-communion-not-in-most-southern-baptist-churches/",
    "https://www.bible.com/bible/1/act.20.7",
    "https://www.biblestudytools.com/concordances/treasury-of-scripture-knowledge/acts-2-46.html",
    "https://www.catholicculture.org/culture/library/fathers/view.cfm?recnum=2430",
    "https://www.ccel.org/ccel/schaff/npnf207.ii.iii.vii.html",
    "https://www.christianitytoday.com/?p=20237",
    "https://www.eaglebrookchurch.com/questions-about-communion/",
    "https://www.ellopos.net/elpenor/greek-texts/fathers/clement-alexandria/instructor.asp?pg=104",
    "https://www.newadvent.org/fathers/0103418.htm",
    "https://www.newadvent.org/fathers/0103502.htm",
    "https://www.newadvent.org/fathers/200182.htm",
  ];

  test("keeps every source link it was published with", async ({ page }) => {
    await page.goto(URL);
    const hrefs = await page.locator(".blog-body a").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    expect(SOURCE_URLS.filter((u) => !hrefs.includes(u))).toEqual([]);
  });

  // One distinctive phrase from each group of excerpts; each must sit inside a block quote.
  const EXCERPTS = [
    "is it not the communion of the blood of Christ",
    "which flesh suffered for our sins",
    "the heavenly bread, the bread of life",
    "is no longer common bread, but the Eucharist",
    "in the figure of Bread is given to thee His Body",
    "Take heed thou dost not think that this is a mere ointment only",
    "Shall not the word of Christ, which was able to make out of nothing",
    "The Holy Spirit is present and does those things which surpass reason",
    "medicine of immortality",
    "from which He bedews our blood",
    "the holy stream of gladness",
    "I who always sin, ought always to have the medicine",
    "a symbolic act of obedience through which believers memorialize",
    "re-presents the presence of the risen Christ",
    "Christ is spiritually, but not physically present",
    "continued stedfastly in the apostles' doctrine",
    "that your sacrifice may be pure",
    "a participation of that over which thanks have been given",
    "More megachurches took Communion during every worship service in 2015",
  ];

  test("quotes every excerpt as a block quote", async ({ page }) => {
    await page.goto(URL);
    // Smart quotes are typographic; compare with straight ones.
    const quoted = (await page.locator(".blog-body blockquote").allTextContents())
      .join("\n")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"');
    expect(EXCERPTS.filter((e) => !quoted.includes(e))).toEqual([]);
  });
});

// Intent (2026-12-17): the Eucharist post's source links open in a new tab,
// so a reader checking a source keeps their place. Opt-in per post with the
// frontmatter flag externalLinksInNewTab, applied at build time
// (src/utils/rehype-external-links-new-tab.mjs). Other posts are unchanged.
test.describe("links that leave the site", () => {
  type Link = { href: string; target: string | null; rel: string | null };
  const links = (page: import("@playwright/test").Page, filter = "") =>
    page.locator(`.blog-body a${filter}`).evaluateAll((els) =>
      els.map((a) => ({
        href: (a as HTMLAnchorElement).href,
        target: a.getAttribute("target"),
        rel: a.getAttribute("rel"),
      }))
    );
  const isExternal = (l: Link, origin: string) =>
    /^https?:/.test(l.href) && new globalThis.URL(l.href).origin !== origin;

  test("every source link in the Eucharist post opens in a new tab, safely", async ({ page, baseURL }) => {
    await page.goto(URL);
    const all: Link[] = await links(page);
    const external = all.filter((l) => isExternal(l, new globalThis.URL(baseURL!).origin));
    expect(external.length).toBeGreaterThan(20);
    const wrong = external.filter(
      (l) => l.target !== "_blank" || !/\bnoopener\b/.test(l.rel ?? "") || !/\bnoreferrer\b/.test(l.rel ?? "")
    );
    expect(wrong).toEqual([]);
  });

  test("its section links and same-site links stay in the tab", async ({ page, baseURL }) => {
    await page.goto(URL);
    const all: Link[] = await links(page);
    const internal = all.filter((l) => !isExternal(l, new globalThis.URL(baseURL!).origin));
    expect(internal.length).toBeGreaterThan(20); // the "#" on every heading
    expect(internal.filter((l) => l.target !== null || l.rel !== null)).toEqual([]);
  });

  test("a post without the flag keeps its links as they were", async ({ page }) => {
    // eight external links, none with a target today
    await page.goto("/blogs/the-reality-of-rescript-optimization-claims/");
    const plain: Link[] = await links(page);
    expect(plain.filter((l) => /^https?:/.test(l.href) && !l.href.includes("localhost")).length).toBeGreaterThan(5);
    expect(plain.filter((l) => l.target !== null || l.rel !== null)).toEqual([]);

    // two hand-written new-tab links, exactly as published; its markdown links stay plain.
    // (Its quote-of-the-day embed injects a link of its own, a different one each
    // day, so the embed's container is left out.)
    await page.goto("/blogs/when-two-ai-pipelines-meet--turning-curated-data-into-a-daily-api/");
    const mixed: Link[] = (await links(page, ":not([data-office-qotd] a)"));
    expect(mixed.filter((l) => l.target !== null || l.rel !== null)).toEqual([
      { href: "https://theofficelines.com/quote/03_15_3", target: "_blank", rel: null },
      { href: "https://theofficelines.com/quote/03_15_3", target: "_blank", rel: null },
    ]);
    expect(mixed.filter((l) => l.href.startsWith("https://theofficelines.com/api")).length).toBeGreaterThan(0);
  });
});
