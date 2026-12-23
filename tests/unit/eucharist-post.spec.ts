import { test, expect } from "@playwright/test";

const URL = "/blogs/the-eucharist-six-questions-with-patristic-sources/";

test.describe("The Eucharist post", () => {
  test("renders the summary and all six questions", async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "What the Early Church Fathers Believed About the Eucharist"
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "The early Church Fathers on the Eucharist: the real presence, the consecration, and what communion gives, quoted and linked from Paul to John of Damascus."
    );
    // The heading's own words. Each heading is a section link; its "#" is
    // drawn by CSS, so it is not part of the text.
    const h2s = await page.locator(".blog-body h2").evaluateAll((hs) => hs.map((h) => h.textContent ?? ""));
    expect(h2s.map((t) => t.trim())).toEqual([
      "Summary",
      ...[1, 2, 3, 4, 5, 6].map((n) => `Question ${n}`),
      "Notes",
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
        const name = h2.textContent?.trim() ?? "";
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

  // Every source URL the post was published with, unchanged (less Dialogue
  // with Trypho 41, Didache 10:3 and Clement's Instructor 2.2, dropped from
  // Question 3 on 2026-12-22), and the Question 3 sources added that day (Ambrose's De Sacramentis now
  // from the 1919 Thompson scan).
  const SOURCE_URLS = [
    "https://anabaptistworld.org/confession-faith-roundtable-lords-supper/",
    "https://bible.com/bible/1/ACT.2.42,46-47",
    "https://biblehub.com/encyclopedia/1_corinthians/10-16.htm",
    "https://ccel.org/ccel/schaff/npnf210.iv.v.x.html",
    "https://ccel.org/ccel/schaff/anf01.viii.ii.lxvi.html",
    "https://ccel.org/ccel/schaff/anf01.v.ii.xx.html",
    "https://ccel.org/ccel/schaff/anf01.v.v.vii.html",
    "https://ccel.org/ccel/schaff/anf07.viii.iii.xiv.html",
    "https://blogs.efca.org/strands-of-thought/posts/the-ordinances-and-the-efca-what-we-affirm-what-we-deny",
    "https://calvarycch.org/what-we-believe/communion/",
    "https://ccel.org/ccel/lightfoot/fathers.ii.viii.html",
    "https://ccel.org/ccel/schaff/encyc07/htm/ii.v.xlii.iv.iii.htm",
    "https://ccel.org/ccel/schaff/npnf209.iii.iv.iv.xiii.html",
    "https://centerforbaptistrenewal.com/blog/2024/7/11/thomas-granthams-robust-memorialism",
    "https://centernet.pcusa.org/wp-content/uploads/geneva1.pdf",
    "https://learn.ligonier.org/articles/battle-table",
    "https://ccel.org/ccel/schaff/anf01.viii.ii.lxvii.html",
    "https://mbcpathway.com/?p=44815",
    "https://men.ag.org/-/media/Men/DiscipleshipResources/16-Fundamental-Truths-revised/6-Ordances-of-the-Church---revised.pdf",
    "https://plymouthbrethren.org/node/12072",
    "https://reformedworship.org/resource/lords-supper-how-often",
    "https://web.archive.org/web/20190922183139/https://sb-web.s3-us-west-1.amazonaws.com/saddleback.com/connect/smallgroups/downloads/Celebrating+The+Lord_s+Supper+in+your+Small+Group.pdf",
    "https://archive.org/details/stambroseonmyste00ambr/page/116/mode/1up",
    "https://ccel.org/ccel/schaff/anf05.iv.v.iv.html",
    "https://ccel.org/ccel/schaff/anf05.iv.iv.liii.html",
    "https://wordandway.org/2012/09/21/closed-communion-not-in-most-southern-baptist-churches/",
    "https://www.bible.com/bible/1/act.20.7",
    "https://www.biblestudytools.com/concordances/treasury-of-scripture-knowledge/acts-2-46.html",
    "https://ccel.org/ccel/schaff/npnf207.ii.xxvi.html",
    "https://ccel.org/ccel/schaff/npnf207.ii.xxv.html",
    "https://www.christianitytoday.com/?p=20237",
    "https://www.eaglebrookchurch.com/questions-about-communion/",
    "https://ccel.org/ccel/schaff/npnf208.ix.xciv.html",
    "https://ccel.org/ccel/schaff/npnf205.xi.ii.xxxix.html",
    "https://ccel.org/ccel/schaff/npnf107.iii.xxvii.html",
    "https://ccel.org/ccel/schaff/anf01.ix.vi.xix.html",
    "https://ccel.org/ccel/schaff/anf01.ix.vii.iii.html",
    "https://ccel.org/ccel/schaff/npnf110.iii.LXXVIII.html",
  ];

  test("keeps every source link it was published with", async ({ page }) => {
    await page.goto(URL);
    // A quote's source link carries a text fragment; the URL before it is the one published.
    const hrefs = await page
      .locator(".blog-body a")
      .evaluateAll((els) => els.map((e) => (e.getAttribute("href") ?? "").replace(/#(:~:.*)?$/, "")));
    expect(SOURCE_URLS.filter((u) => !hrefs.includes(u))).toEqual([]);
  });

  // Intent (2026-12-22): tapping a quote's source opens the page at the
  // quoted passage, highlighted (src/components/ui/TextFragment.res).
  test("every quote's source link opens the source at the passage", async ({ page }) => {
    await page.goto(URL);
    const hrefs = await page
      .locator(".blog-body figure[data-quote] figcaption a:first-of-type")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThan(30);
    // Switched off with a bare `#` where `rake sources` cannot read the page:
    // PDFs, a page scan, and bible.com, which refuses automated requests.
    expect(hrefs.filter((h) => !/#:~:text=[^,]+(,[^,]+)?$/.test(h))).toEqual([
      "https://archive.org/details/stambroseonmyste00ambr/page/116/mode/1up#",
      "https://bible.com/bible/1/ACT.2.42,46-47#",
      "https://www.bible.com/bible/1/act.20.7#",
      "https://men.ag.org/-/media/Men/DiscipleshipResources/16-Fundamental-Truths-revised/6-Ordances-of-the-Church---revised.pdf#",
      "https://web.archive.org/web/20190922183139/https://sb-web.s3-us-west-1.amazonaws.com/saddleback.com/connect/smallgroups/downloads/Celebrating+The+Lord_s+Supper+in+your+Small+Group.pdf#",
    ]);
  });

  // One distinctive phrase from each group of excerpts; each must sit inside a block quote.
  const EXCERPTS = [
    "is it not the communion of the blood of Christ",
    "which flesh suffered for our sins",
    "the heavenly bread, the bread of life",
    "is no longer common bread, but the Eucharist",
    "in the figure of Bread is given to thee His Body",
    "But beware of supposing this to be plain ointment",
    "Moses was holding a rod, he cast it down and it became a serpent",
    "Shall not the word of Christ, which was able to make out of nothing",
    "Why do you seek the order of nature in the Body of Christ",
    "The Holy Spirit is present and does those things which surpass reason",
    "medicine of immortality",
    "how can they affirm that the flesh is incapable of receiving the gift of God",
    "to share frequently in life, is the same thing as to have manifold life",
    "the immortal Body, by being within that which receives it",
    "O mystery of piety! O sign of unity! O bond of charity!",
    "for the safeguarding of soul and body",
    "I, who am always sinning, ought always to have a remedy",
    "be separated from Christ's body",
    "that it may be a safeguard to the receivers",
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
    expect(internal.length).toBeGreaterThan(20); // every heading is a section link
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

// Intent (2026-12-19): every quote block in the Eucharist post carries its
// source inside the block, in smaller type. Built at build time by
// src/utils/rehype-quote-sources.mjs (opt-in per post, frontmatter
// quoteSources): a block quote and the "Source:" paragraph right after it
// become <figure data-quote><blockquote/><figcaption/></figure>. The HTML spec
// puts attribution outside the blockquote, hence figure and figcaption.
test.describe("quote sources", () => {
  // Revision (2026-12-19): the caption is a citation (author, the linked
  // document, then translation and site as plain text); the "Source:" label
  // in the markdown is only the plugin's pairing marker and is stripped.
  test("every block quote is a figure with its source as the caption", async ({ page }) => {
    await page.goto(URL);
    const shape = await page.locator(".blog-body blockquote").evaluateAll((bqs) =>
      bqs.map((bq) => {
        const fig = bq.parentElement!;
        return {
          figure: fig.matches("figure[data-quote]"),
          children: [...fig.children].map((c) => c.tagName),
          caption: fig.querySelector(":scope > figcaption")?.textContent?.trim() ?? "",
        };
      })
    );
    expect(shape.length).toBeGreaterThan(30);
    const wrong = shape.filter(
      (s) => !s.figure || s.children.join() !== "BLOCKQUOTE,FIGCAPTION" || s.caption.length < 10 || /^Source/i.test(s.caption)
    );
    expect(wrong).toEqual([]);
    await expect(page.locator(".blog-body figure[data-quote]")).toHaveCount(shape.length);
  });

  test("no Source paragraph is left straight after a quote", async ({ page }) => {
    await page.goto(URL);
    const stray = await page.locator(".blog-body blockquote + p, .blog-body figure[data-quote] + p").evaluateAll((ps) =>
      ps.map((p) => p.textContent?.trim() ?? "").filter((t) => /^Sources?:/.test(t))
    );
    // Every quote's Source line was taken into its figure.
    expect(stray).toEqual([]);
  });

  // Accept 4: Source lines that follow the author's own summary text, not a
  // quote, stay plain paragraphs. (The intent listed five; the Reformed
  // churches' "Sources:" line under the PCUSA summary is a sixth.)
  const AFTER_SUMMARY = [
    "Short answer: Several branches do",
    "The signs",
    "PCUSA page:",
    "A public-domain encyclopedia says the 1215 Lateran Council",
    "57% of Southern Baptist churches",
  ];

  test("Source lines after summary text stay plain paragraphs", async ({ page }) => {
    await page.goto(URL);
    const plain = await page.evaluate(() =>
      [...document.querySelectorAll(".blog-body > p")]
        .filter((p) => /^Sources?:/.test(p.textContent?.trim() ?? ""))
        .map((p) => (p.previousElementSibling?.tagName === "P" ? p.previousElementSibling.textContent!.trim() : `<${p.previousElementSibling?.tagName}>`))
    );
    const norm = (s: string) => s.replace(/[“”]/g, '"');
    expect(plain.map(norm).map((t) => AFTER_SUMMARY.find((s) => t.startsWith(s)) ?? t)).toEqual(AFTER_SUMMARY);
  });

  test("the source sits inside the quote's rule, smaller, in mono", async ({ page }) => {
    await page.goto(URL);
    const fig = page.locator(".blog-body figure[data-quote]").first();
    const look = await fig.evaluate((f) => {
      const bq = f.querySelector("blockquote")!;
      const cap = f.querySelector("figcaption")!;
      const s = (el: Element) => getComputedStyle(el);
      return {
        figureBorder: s(f).borderLeftWidth,
        quoteBorder: s(bq).borderLeftWidth,
        quoteSize: parseFloat(s(bq.querySelector("p")!).fontSize),
        capSize: parseFloat(s(cap).fontSize),
        capFamily: s(cap).fontFamily,
        capStyle: s(cap).fontStyle,
        capAlign: s(cap).textAlign,
        capLeft: cap.getBoundingClientRect().left,
        quoteLeft: bq.getBoundingClientRect().left,
        figLeft: f.getBoundingClientRect().left,
        capLinkSize: parseFloat(s(cap.querySelector("a")!).fontSize),
      };
    });
    expect(look.figureBorder).toBe("3px");
    expect(look.quoteBorder).toBe("0px");
    expect(look.capSize).toBe(12); // 0.75rem
    expect(look.capSize).toBeLessThan(look.quoteSize);
    expect(look.capLinkSize).toBe(look.capSize);
    expect(look.capFamily).toContain("IBM Plex Mono");
    expect(look.capStyle).toBe("normal");
    expect(["left", "start"]).toContain(look.capAlign);
    expect(look.capLeft).toBeGreaterThan(look.figLeft + 3);
    expect(look.capLeft).toBe(look.quoteLeft);
  });

  test("links in a caption still open in a new tab", async ({ page }) => {
    await page.goto(URL);
    const links = await page
      .locator(".blog-body figure[data-quote] figcaption a")
      .evaluateAll((as) => as.map((a) => [a.getAttribute("target"), a.getAttribute("rel")]));
    expect(links.length).toBeGreaterThan(30);
    expect(links.filter(([t, r]) => t !== "_blank" || !/noopener/.test(r ?? ""))).toEqual([]);
  });

  test("Acts 2:42 and 2:46 each carry their own source", async ({ page }) => {
    await page.goto(URL);
    const caps = await page.locator(".blog-body figure[data-quote]").evaluateAll((fs) =>
      fs
        .filter((f) => /apostles' doctrine|apostles’ doctrine|from house to house/.test(f.textContent ?? ""))
        .map((f) => {
          // the caption's citation, less the quote's Share control (quote-share.spec.ts)
          const cap = f.querySelector("figcaption")!.cloneNode(true) as Element;
          cap.querySelector("button[data-quote-share]")?.remove();
          // the source URL, less the text fragment that opens it at the passage
          return [cap.textContent!.trim(), f.querySelector("figcaption a")!.getAttribute("href")!.replace(/#(:~:.*)?$/, "")];
        })
    );
    expect(caps).toEqual([
      ["Luke, Acts 2:42 (KJV translation, bible.com)", "https://bible.com/bible/1/ACT.2.42,46-47"],
      ["Luke, Acts 2:46 (KJV translation, biblestudytools.com)", "https://www.biblestudytools.com/concordances/treasury-of-scripture-knowledge/acts-2-46.html"],
    ]);
  });

  // The link names the document, not the website; the site follows as plain
  // text, its hostname without "www.". A few sources have no document title
  // in the post yet, so their link is still the hostname (PENDING_TITLES).
  const PENDING_TITLES: string[] = [];

  test("a caption links the document and names the site in plain text", async ({ page }) => {
    await page.goto(URL);
    const caps = await page.locator(".blog-body figure[data-quote] > figcaption").evaluateAll((cs) =>
      cs.map((c) => {
        const a = c.querySelector("a")!;
        const plain = [...c.childNodes].filter((n) => n !== a).map((n) => n.textContent).join("");
        return { link: a.textContent!.trim(), host: new URL(a.href).hostname.replace(/^www\./, ""), plain };
      })
    );
    expect(caps.length).toBeGreaterThan(30);
    const bareHost = (t: string) => /^[a-z0-9.-]+\.(org|com|ch|net)$/i.test(t);
    const pending = caps.filter((c) => PENDING_TITLES.includes(c.host));
    const done = caps.filter((c) => !PENDING_TITLES.includes(c.host));
    expect(done.filter((c) => bareHost(c.link) || !c.plain.includes(c.host))).toEqual([]);
    // pending ones are exactly the hostname link, until the author supplies titles
    expect(pending.filter((c) => c.link !== c.host)).toEqual([]);
  });

  test("a post without the flag keeps its quotes as they were", async ({ page }) => {
    await page.goto("/blogs/the-reality-of-rescript-optimization-claims/");
    await expect(page.locator(".blog-body blockquote").first()).toBeVisible();
    await expect(page.locator(".blog-body figure[data-quote]")).toHaveCount(0);
    const border = await page.locator(".blog-body blockquote").first().evaluate((el) => getComputedStyle(el).borderLeftWidth);
    expect(border).toBe("3px");
  });
});
