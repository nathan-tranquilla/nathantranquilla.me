import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";

// Send a quote (intent approved 2026-12-19). Each quote in the Eucharist post
// (figure[data-quote], from src/utils/rehype-quote-sources.mjs) ends its
// caption with a small mono "Share" control. It sends three lines of text:
// the quote in curly quotes, the citation, and the ORIGINAL source's URL,
// never a link back to this site. The script is in src/components/ui/share.ts;
// the look is in src/components/ui/prose.css.

const POST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";

const CYRIL = {
  name: "Share quote: Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
  text: [
    "“Even of itself the teaching of the Blessed Paul is sufficient to give you a full assurance concerning those Divine Mysteries, of which having been deemed worthy, ye are become of the same body and blood with Christ. […] Since then He Himself declared and said of the Bread, This is My Body, who shall dare to doubt any longer? And since He has Himself affirmed and said, This is My Blood, who shall ever hesitate, saying, that it is not His blood?”",
    "Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
    "https://ccel.org/ccel/schaff/npnf207.ii.xxvi.html#:~:text=Even%20of%20itself%20the,is%20not%20His%20blood",
  ].join("\n"),
};

// No author: the caption starts with the link.
const DIDACHE = {
  name: "Share quote: Didache 14:1",
  text: [
    "“But every Lord’s day do ye gather yourselves together, and break bread, and give thanksgiving after having confessed your transgressions, that your sacrifice may be pure.”",
    "Didache 14:1",
    "https://ccel.org/ccel/schaff/anf07.viii.iii.xiv.html#:~:text=But%20every%20Lord%E2%80%99s%20day,sacrifice%20may%20be%20pure",
  ].join("\n"),
};

// Preceded by a "Section 51:" paragraph, which is not part of the quote.
const AMBROSE = {
  name: "Share quote: Ambrose of Milan, On the Mysteries 9.51",
  text: [
    "“Moses was holding a rod, he cast it down and it became a serpent. Again, he took hold of the tail of the serpent and it returned to the nature of a rod. […] The streams of Egypt were running with a pure flow of water; of a sudden from the veins of the sources blood began to burst forth, and none could drink of the river. Again, at the prophet’s prayer the blood ceased, and the nature of water returned.”",
    "Ambrose of Milan, On the Mysteries 9.51",
    "https://ccel.org/ccel/schaff/npnf210.iv.v.x.html#:~:text=Moses%20was%20holding%20a,nature%20of%20water%20returned",
  ].join("\n"),
};

// Records gtag calls and native shares. `share` is what navigator.share does:
// resolve, reject as a cancelled sheet would, or not exist at all.
async function stub(page: Page, share: "resolve" | "abort" | "none") {
  await page.addInitScript((mode) => {
    (window as any).__gtag = [];
    (window as any).gtag = (...args: unknown[]) => (window as any).__gtag.push(args);
    (window as any).__shared = [];
    (window as any).__copied = [];
    if (mode === "none") {
      delete (Navigator.prototype as any).share;
    } else {
      (navigator as any).share = async (data: unknown) => {
        (window as any).__shared.push(data);
        if (mode === "abort") throw new DOMException("Share canceled", "AbortError");
      };
    }
    // notice any copy, even where clipboard permission is not granted
    const write = navigator.clipboard?.writeText?.bind(navigator.clipboard);
    if (write) {
      navigator.clipboard.writeText = (t: string) => {
        (window as any).__copied.push(t);
        return write(t);
      };
    }
  }, share);
}

// quote_version: the first 8 hex chars of SHA-256 of the exact message text,
// computed at build time, so a share in analytics can be tied to the exact
// words sent at any commit.
const version = (text: string) => createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8);

const shareEvents = (page: Page) =>
  page.evaluate(() => (window as any).__gtag.filter((c: unknown[]) => c[0] === "event"));

const quoteButton = (page: Page, name: string) =>
  page.locator(".blog-body figure[data-quote] figcaption").getByRole("button", { name, exact: true });

async function open(page: Page) {
  await page.goto(POST);
  await page.waitForLoadState("networkidle");
}

test.describe("the control", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });

  test("every quote's caption ends with one Share button named for its source", async ({ page }) => {
    await open(page);
    const figures = page.locator(".blog-body figure[data-quote]");
    expect(await figures.count()).toBeGreaterThan(20);
    const rows = await figures.evaluateAll((fs) =>
      fs.map((f) => {
        const cap = f.querySelector("figcaption")!;
        const buttons = cap.querySelectorAll("button");
        const b = buttons[0];
        return {
          count: buttons.length,
          last: b ? cap.lastElementChild === b : false,
          type: b?.getAttribute("type"),
          hidden: b ? b.hidden : null,
          text: b?.textContent?.trim(),
          label: b?.getAttribute("aria-label") ?? "",
        };
      })
    );
    for (const r of rows) {
      expect(r).toMatchObject({ count: 1, last: true, type: "button", hidden: false, text: "Share" });
      expect(r.label).toMatch(/^Share quote: \S/);
    }
    for (const q of [CYRIL, DIDACHE, AMBROSE]) await expect(quoteButton(page, q.name)).toHaveCount(1);
  });

  test("posts without quoteSources get no quote Share control", async ({ page }) => {
    await page.goto("/blogs/the-reality-of-rescript-optimization-claims/");
    await expect(page.locator(".blog-body blockquote").first()).toBeAttached();
    await expect(page.locator(".blog-body button")).toHaveCount(0);
  });

  test("is set in IBM Plex Mono", async ({ page }) => {
    await open(page);
    const font = await quoteButton(page, CYRIL.name).evaluate((b) => getComputedStyle(b).fontFamily);
    expect(font).toMatch(/IBM Plex Mono/);
  });

  // Title case, then a share icon (Lucide's square-arrow-out-up-right), about
  // a cap high. The name is unchanged.
  test("reads Share in title case, followed by one hidden share icon a cap high", async ({ page }) => {
    await open(page);
    const button = quoteButton(page, CYRIL.name);
    await button.scrollIntoViewIfNeeded();
    await button.focus();
    const look = await button.evaluate((b) => {
      const svgs = b.querySelectorAll("svg");
      const s = svgs[0];
      return {
        transform: getComputedStyle(b).textTransform,
        rendered: (b as HTMLElement).innerText.trim(),
        svgs: svgs.length,
        hidden: s?.getAttribute("aria-hidden"),
        last: b.lastElementChild === s,
        fontSize: parseFloat(getComputedStyle(b).fontSize),
        height: s ? s.getBoundingClientRect().height : 0,
      };
    });
    expect(look.transform).toBe("none");
    expect(look.rendered).toBe("Share");
    expect(look.svgs).toBe(1);
    expect(look.hidden).toBe("true");
    expect(look.last).toBe(true);
    expect(Math.abs(look.height - look.fontSize * 0.7)).toBeLessThan(2.5);
    await expect(button).toHaveAccessibleName(CYRIL.name);
  });

  // One underline runs under the word and its icon, so they read as one
  // control: a bottom border on the button, not a text decoration that stops
  // at the word (and no second line under the word).
  test("one underline runs under both the word and the icon", async ({ page }) => {
    await open(page);
    const button = quoteButton(page, CYRIL.name);
    await button.scrollIntoViewIfNeeded();
    await button.focus();
    const m = await button.evaluate((b) => {
      const c = getComputedStyle(b);
      const range = document.createRange();
      range.selectNodeContents(b.firstChild!);
      const text = range.getBoundingClientRect();
      const box = b.getBoundingClientRect();
      const svg = b.querySelector("svg")!.getBoundingClientRect();
      return {
        decoration: c.textDecorationLine,
        border: parseFloat(c.borderBottomWidth),
        borderStyle: c.borderBottomStyle,
        boxLeft: box.left,
        boxRight: box.right,
        textLeft: text.left,
        svgRight: svg.right,
      };
    });
    expect(m.decoration).toBe("none");
    expect(m.border).toBeGreaterThan(0);
    expect(m.borderStyle).toBe("solid");
    expect(m.boxLeft).toBeLessThanOrEqual(m.textLeft + 0.5);
    expect(m.svgRight).toBeLessThanOrEqual(m.boxRight + 0.5);
    expect(m.boxRight - m.svgRight).toBeLessThan(2);
  });

  test("on desktop it waits for the quote to be hovered or the button focused", async ({ page }) => {
    await open(page);
    const button = quoteButton(page, CYRIL.name);
    const opacity = () => button.evaluate((b) => Number(getComputedStyle(b).opacity));
    await button.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    expect(await opacity()).toBe(0);

    await button.locator("xpath=ancestor::figure").locator("blockquote").hover();
    await expect.poll(opacity).toBeGreaterThan(0.9);

    await page.mouse.move(0, 0);
    await expect.poll(opacity).toBe(0);
    await button.focus();
    await expect.poll(opacity).toBeGreaterThan(0.9);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true });

  test("it is always there, faint", async ({ page }) => {
    await open(page);
    const button = quoteButton(page, CYRIL.name);
    await expect(button).toBeVisible();
    const opacity = await button.evaluate((b) => Number(getComputedStyle(b).opacity));
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
  });
});

test.describe("sending", () => {
  test.use({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });

  test("without navigator.share it copies the text and says Quote copied", async ({ page }) => {
    await stub(page, "none");
    await open(page);
    await quoteButton(page, CYRIL.name).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CYRIL.text);
    const toast = page.locator("[data-share-toast]");
    await expect(toast).toBeVisible();
    await expect(toast).toHaveText("Quote copied");
  });

  test("sends a GA4 share event marked as a quote, keyed on its citation, without the quote's words", async ({ page }) => {
    await stub(page, "none");
    await open(page);
    await quoteButton(page, CYRIL.name).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(CYRIL.text);
    const events = await shareEvents(page);
    expect(events).toEqual([
      [
        "event",
        "share",
        {
          method: "clipboard",
          content_type: "quote",
          item_id: "Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
          quote_version: version(copied),
        },
      ],
    ]);
    expect(events[0][2].quote_version).toMatch(/^[0-9a-f]{8}$/);
    expect(JSON.stringify(events)).not.toMatch(/Blessed Paul|Divine Mysteries|npnf207/);
  });

  // A quote with no marks of its own (Ignatius, Ephesians 20) is wrapped in
  // curly quotes, and so is one with marks only inside (Clement, The
  // Instructor 2.2). One that already opens and closes with marks is sent as
  // it is; no post has one now, so that case is in quote-builder.spec.ts.
  for (const [name, check] of [
    [
      "Share quote: Ignatius of Antioch, Ephesians 20",
      (line: string) => {
        expect(line).toMatch(/^“breaking one/);
        expect(line).toMatch(/Jesus Christ\.”$/);
      },
    ],
    [
      "Share quote: Clement of Alexandria, The Instructor 2.2",
      (line: string) => {
        expect(line).toMatch(/^“And He blessed/);
        expect(line).toMatch(/gladness\.”$/);
      },
    ],
  ] as const) {
    test(`wraps the quote in curly marks when it brings none of its own: ${name}`, async ({ page }) => {
      await stub(page, "none");
      await open(page);
      await quoteButton(page, name).click();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      check(copied.split("\n")[0]);
    });
  }

  test("on desktop it copies even where navigator.share exists, and never opens the share sheet", async ({ page }) => {
    await stub(page, "resolve");
    await open(page);
    await quoteButton(page, CYRIL.name).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CYRIL.text);
    expect(await page.evaluate(() => (window as any).__shared)).toEqual([]);
    await expect(page.locator("[data-share-toast]")).toHaveText("Quote copied");
    const events = await shareEvents(page);
    expect(events.map((e: any[]) => e[2].method)).toEqual(["clipboard"]);
  });

});

// The native share sheet is for touch devices only (pointer: coarse), the
// same rule as the post's own Share button in Blog.astro.
test.describe("sending on a touch device", () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true, permissions: ["clipboard-read", "clipboard-write"] });

  for (const q of [CYRIL, DIDACHE, AMBROSE]) {
    test(`shares exactly the quote, citation and source URL: ${q.name}`, async ({ page, baseURL }) => {
      await stub(page, "resolve");
      await open(page);
      await quoteButton(page, q.name).click();
      const shared = await page.evaluate(() => (window as any).__shared);
      expect(shared).toEqual([{ text: q.text }]);
      expect(Object.keys(shared[0])).toEqual(["text"]);
      const all = JSON.stringify(shared);
      expect(all).not.toContain("nathantranquilla.me");
      expect(all).not.toContain(new URL(baseURL!).host);
      expect(await page.evaluate(() => (window as any).__copied)).toEqual([]);
    });
  }


  test("cancelling the share sheet neither copies nor shows a toast", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (e) => errors.push(e));
    await stub(page, "abort");
    await open(page);
    await quoteButton(page, DIDACHE.name).click();
    expect(await page.evaluate(() => (window as any).__shared)).toHaveLength(1);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as any).__copied)).toEqual([]);
    await expect(page.locator("[data-share-toast]")).toBeHidden();
    expect(errors).toEqual([]);
  });


  test("with navigator.share the event's method is native, and each quote has its own version", async ({ page }) => {
    await stub(page, "resolve");
    await open(page);
    await quoteButton(page, DIDACHE.name).click();
    await quoteButton(page, CYRIL.name).click();
    const shared: { text: string }[] = await page.evaluate(() => (window as any).__shared);
    expect(shared.map((s) => s.text)).toEqual([DIDACHE.text, CYRIL.text]);
    const events = await shareEvents(page);
    expect(events).toEqual([
      ["event", "share", { method: "native", content_type: "quote", item_id: "Didache 14:1", quote_version: version(shared[0].text) }],
      [
        "event",
        "share",
        {
          method: "native",
          content_type: "quote",
          item_id: "Cyril of Jerusalem, Catechetical Lecture 22 (Mystagogical 4), section 1",
          quote_version: version(shared[1].text),
        },
      ],
    ]);
    expect(events[0][2].quote_version).not.toBe(events[1][2].quote_version);
  });
});

test("without JavaScript no Share control shows, and the citation link remains", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(POST);
  const figures = page.locator(".blog-body figure[data-quote]");
  expect(await figures.count()).toBeGreaterThan(20);
  await expect(page.locator(".blog-body figcaption button:visible")).toHaveCount(0);
  await expect(page.locator(".blog-body figcaption").getByRole("button")).toHaveCount(0);
  await expect(
    page.locator(".blog-body figcaption a[href^='https://ccel.org/ccel/schaff/npnf207.ii.xxvi.html#:~:text=']").first()
  ).toBeVisible();
  await context.close();
});

// A link inside the closing parenthetical (Cyprian, Epistle 39, points to the
// letter's first page) must not keep the parenthetical in the citation. Link
// text that holds parentheses of its own (Cyril's "(Mystagogical 4)") stays.
test("the closing parenthetical is trimmed from the citation even when it holds a link", async ({ page }) => {
  await page.goto("/blogs/who-may-administer-the-eucharist/");
  const cyprian = page.locator("figure[data-quote] button[data-quote-share][data-citation^='Cyprian of Carthage, Epistle 39']");
  await expect(cyprian).toHaveCount(1);
  await expect(cyprian).toHaveAttribute("data-citation", "Cyprian of Carthage, Epistle 39, section 5");
  await expect(cyprian).toHaveAttribute("aria-label", "Share quote: Cyprian of Carthage, Epistle 39, section 5");
  await page.goto(POST);
  await expect(quoteButton(page, CYRIL.name)).toHaveAttribute("data-text", CYRIL.text);
});
