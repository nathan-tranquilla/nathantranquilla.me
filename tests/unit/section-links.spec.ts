import { test, expect, type Page } from "@playwright/test";

// Intent (2026-12-17, Accept 1 revised the same day): a reader can copy a
// link to any h2/h3 in a post, and opening that link lands with the heading in
// view. The whole heading is the link (rehype-autolink-headings, behavior
// "wrap", astro.config.mjs); the "#" is drawn by CSS (::after) and is not part
// of the heading's text. On a phone a faint "#" at the heading's own size is
// always there as the tap hint; with a hovering pointer it and an underline
// appear on hover or keyboard focus. Styles in src/components/ui/prose.css;
// copy script in src/components/ui/share.ts.

const POST = "/blogs/the-eucharist-six-questions-with-patristic-sources/";
const QUESTION_1 = "question-1";
const FIRST_SOURCE = "paul-about-55-1-corinthians-1016";

const sectionLink = (page: Page, id: string) => page.locator(`.blog-body #${id} a[data-section-link]`);

// The "#" mark: the ::after of the link's last word.
const mark = (page: Page, id: string) =>
  sectionLink(page, id).locator("[data-section-tail]").evaluate((t) => {
    const s = getComputedStyle(t, "::after");
    return { content: s.content, opacity: Number(s.opacity), fontSize: s.fontSize, fontFamily: s.fontFamily };
  });

const headingFontSize = (page: Page, id: string) =>
  page.locator(`.blog-body #${id}`).evaluate((h) => getComputedStyle(h).fontSize);

test("existing heading ids are unchanged", async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator(`.blog-body h2#${QUESTION_1}`)).toHaveCount(1);
  await expect(page.locator(`.blog-body h3#${FIRST_SOURCE}`)).toHaveCount(1);
});

test("every post h2 and h3 is wholly a link to itself", async ({ page }) => {
  await page.goto(POST);
  const headings = await page.locator(".blog-body :is(h2, h3)").evaluateAll((hs) =>
    hs.map((h) => {
      const links = h.querySelectorAll("a[data-section-link]");
      const a = links[0];
      return {
        id: h.id,
        links: links.length,
        href: a?.getAttribute("href") ?? null,
        // the link holds the heading's words: nothing outside it
        sameText: a?.textContent === h.textContent,
        ariaLabel: a?.getAttribute("aria-label") ?? null,
      };
    })
  );
  expect(headings.length).toBeGreaterThan(20);
  for (const h of headings) {
    expect(h, h.id).toEqual({ id: h.id, links: 1, href: `#${h.id}`, sameText: true, ariaLabel: null });
  }
  // its accessible name is the heading text itself
  await expect(sectionLink(page, QUESTION_1)).toHaveAccessibleName("Question 1");
});

test("the '#' is drawn by CSS, not part of the heading's text", async ({ page }) => {
  await page.goto(POST);
  const heading = page.locator(`.blog-body #${QUESTION_1}`);
  expect(await heading.evaluate((h) => h.textContent)).toBe("Question 1");
  await expect(heading.locator("[aria-hidden]")).toHaveCount(0);
  expect((await mark(page, QUESTION_1)).content).toContain("#");
});

test("the heading keeps its own colour, not the link accent", async ({ page }) => {
  await page.goto(POST);
  const { link, heading, primary, accent } = await sectionLink(page, QUESTION_1).evaluate((a) => {
    const resolve = (v: string) => {
      const probe = document.createElement("span");
      probe.style.color = `var(${v})`;
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    };
    return {
      link: getComputedStyle(a).color,
      heading: getComputedStyle(a.parentElement!).color,
      primary: resolve("--text-primary"),
      accent: resolve("--accent-strong"),
    };
  });
  expect(heading).toBe(primary);
  expect(link).toBe(heading);
  expect(link).not.toBe(accent);
  const style = await sectionLink(page, QUESTION_1).evaluate((a) => {
    const s = getComputedStyle(a);
    return { family: s.fontFamily, weight: s.fontWeight, size: s.fontSize };
  });
  const h = await page.locator(`.blog-body #${QUESTION_1}`).evaluate((el) => {
    const s = getComputedStyle(el);
    return { family: s.fontFamily, weight: s.fontWeight, size: s.fontSize };
  });
  expect(style).toEqual(h);
});

test("guides, which are not posts, get no section links", async ({ page }) => {
  await page.goto("/guides/website-buyers-guide/");
  await expect(page.locator("h2, h3").first()).toBeAttached();
  await expect(page.locator("[data-section-link]")).toHaveCount(0);
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });

  test("at rest there is no '#' and no underline; hovering the heading shows both", async ({ page }) => {
    await page.goto(POST);
    const link = sectionLink(page, QUESTION_1);
    expect((await mark(page, QUESTION_1)).opacity).toBe(0);
    await expect(link).toHaveCSS("text-decoration-line", "none");
    await page.locator(`#${QUESTION_1}`).hover();
    await expect.poll(async () => (await mark(page, QUESTION_1)).opacity).toBe(1);
    expect((await mark(page, QUESTION_1)).content).toContain("#");
    await expect(link).toHaveCSS("text-decoration-line", "underline");
  });

  test("keyboard focus shows the '#' and a visible focus mark", async ({ page }) => {
    await page.goto(POST);
    const link = sectionLink(page, QUESTION_1);
    await link.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect.poll(async () => (await mark(page, QUESTION_1)).opacity).toBe(1);
    expect((await mark(page, QUESTION_1)).content).toContain("#");
    const { outline, underline } = await link.evaluate((a) => {
      const s = getComputedStyle(a);
      return { outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0, underline: s.textDecorationLine };
    });
    expect(outline || underline === "underline").toBe(true);
  });

  test.describe("copying", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });

    test("copies the full section URL, confirms with the toast, and sets the hash", async ({ page, baseURL }) => {
      await page.goto(POST);
      await page.waitForLoadState("networkidle");
      // hovering scrolls the heading into view; measure after that
      await page.locator(`#${QUESTION_1}`).hover();
      const before = await page.evaluate(() => scrollY);
      await sectionLink(page, QUESTION_1).click();

      const toast = page.locator("[data-share-toast]");
      await expect(toast).toBeVisible();
      await expect(toast).toHaveText("Link copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}${POST}#${QUESTION_1}`);
      expect(await page.evaluate(() => location.hash)).toBe(`#${QUESTION_1}`);
      // the default jump to the anchor is prevented: the reader stays put
      expect(await page.evaluate(() => scrollY)).toBe(before);
    });
  });

  test("opening a section URL leaves the heading below the sticky header", async ({ page }) => {
    await page.goto(`${POST}#${QUESTION_1}`);
    await page.evaluate(() => document.fonts.ready);
    const { header, heading } = await page.evaluate((id) => ({
      header: document.querySelector("body > header, header.sticky")!.getBoundingClientRect().bottom,
      heading: document.getElementById(id)!.getBoundingClientRect().top,
    }), QUESTION_1);
    expect(header).toBeGreaterThan(0);
    expect(heading).toBeGreaterThanOrEqual(header);
  });

  test("an h3 section URL also lands below the header", async ({ page }) => {
    await page.goto(`${POST}#${FIRST_SOURCE}`);
    await page.evaluate(() => document.fonts.ready);
    const { header, heading } = await page.evaluate((id) => ({
      header: document.querySelector("body > header, header.sticky")!.getBoundingClientRect().bottom,
      heading: document.getElementById(id)!.getBoundingClientRect().top,
    }), FIRST_SOURCE);
    expect(heading).toBeGreaterThanOrEqual(header);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true });

  // Intent (2026-12-23): the "#" never wraps onto a line of its own; it stays
  // on the line with the heading's last word, and they wrap together.
  for (const post of [POST, "/blogs/who-may-administer-the-eucharist/"]) {
    test(`the '#' stays on the line with the last word (${post})`, async ({ page }) => {
      await page.goto(post);
      await page.evaluate(() => document.fonts.ready);
      const headings = await page.locator(".blog-body :is(h2, h3) a[data-section-link]").evaluateAll((as) =>
        as.map((a) => {
          // the last word's last character
          const walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
          let last: Text | null = null;
          for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent!.trim()) last = n as Text;
          const end = last!.textContent!.trimEnd().length;
          const r = document.createRange();
          r.setStart(last!, end - 1);
          r.setEnd(last!, end);
          const word = r.getBoundingClientRect();
          // the "#" is the last thing in the link: the link's last line is its line
          const link = a.getBoundingClientRect();
          return { id: a.parentElement!.id, gap: Math.round(link.bottom - word.bottom), lineHeight: word.height };
        })
      );
      expect(headings.length).toBeGreaterThan(5);
      const alone = headings.filter((h) => h.gap > h.lineHeight / 2).map((h) => h.id);
      expect(alone).toEqual([]);
    });
  }

  test("the last word and its '#' do not break apart", async ({ page }) => {
    await page.goto(POST);
    const tail = page.locator(`.blog-body #${QUESTION_1} a[data-section-link] [data-section-tail]`);
    await expect(tail).toHaveText("1");
    await expect(tail).toHaveCSS("white-space", "nowrap");
  });

  test("a faint '#' at the heading's own size is always visible", async ({ page }) => {
    await page.goto(POST);
    for (const id of [QUESTION_1, FIRST_SOURCE]) {
      const m = await mark(page, id);
      expect(m.content, id).toContain("#");
      expect(m.opacity, id).toBeGreaterThan(0);
      expect(m.fontSize, id).toBe(await headingFontSize(page, id));
      expect(m.fontFamily, id).toMatch(/^"?IBM Plex Mono/);
    }
  });

  test.describe("copying", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });

    for (const [where, edge] of [["left edge of its text", "left"], ["far right of the heading", "right"]] as const) {
      test(`tapping the heading (${where}) copies the section URL and shows the toast`, async ({ page, baseURL }) => {
        await page.goto(POST);
        await page.waitForLoadState("networkidle");
        const heading = page.locator(`.blog-body #${QUESTION_1}`);
        await heading.scrollIntoViewIfNeeded();
        const text = (await heading.evaluate((h) => {
          const r = document.createRange();
          r.selectNodeContents(h);
          const b = r.getClientRects()[0];
          return { x: b.x, y: b.y + b.height / 2 };
        }))!;
        const box = (await heading.boundingBox())!;
        const x = edge === "left" ? text.x + 2 : box.x + box.width - 2;
        await page.touchscreen.tap(x, text.y);

        const toast = page.locator("[data-share-toast]");
        await expect(toast).toBeVisible();
        await expect(toast).toHaveText("Link copied");
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}${POST}#${QUESTION_1}`);
        expect(await page.evaluate(() => location.hash)).toBe(`#${QUESTION_1}`);
      });
    }
  });
});

test("the /ui prose sample's headings are section links, as in a post", async ({ page }) => {
  await page.goto("/ui");
  const sample = page.locator('[data-ui-section="prose"]');
  for (const level of ["h2", "h3"]) {
    const heading = sample.locator(`.blog-body ${level}`);
    await expect(heading.locator("a[data-section-link]")).toHaveCount(1);
    const { id, href, same } = await heading.evaluate((h) => {
      const a = h.querySelector("a[data-section-link]")!;
      return { id: h.id, href: a.getAttribute("href"), same: a.textContent === h.textContent };
    });
    expect(href).toBe(`#${id}`);
    expect(same).toBe(true);
  }
});
