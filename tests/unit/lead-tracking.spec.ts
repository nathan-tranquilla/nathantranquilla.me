import { test, expect, type Page } from "@playwright/test";

// Lead tracking (intent approved 2027-01-01): the path from a "Work With Me"
// or "Book a Consultation" button to a sent consultation form. Analytics only
// loads on the production hostname, so window.gtag is stubbed here and every
// call is recorded into window.__gtag.

async function stubGtag(page: Page) {
  await page.addInitScript(() => {
    (window as any).__gtag = [];
    (window as any).gtag = (...args: unknown[]) => (window as any).__gtag.push(args);
  });
}

// Stops the link from navigating away (the listener runs after the page's own
// on document), so the recorded calls survive the click.
async function holdNavigation(page: Page) {
  await page.evaluate(() => window.addEventListener("click", (e) => e.preventDefault()));
}

const events = (page: Page, name: string) =>
  page.evaluate(
    (n) => (window as any).__gtag.filter((c: unknown[]) => c[0] === "event" && c[1] === n),
    name
  );

test.describe("work_with_me", () => {
  test.use({ viewport: { width: 1200, height: 800 } });

  test("the header button sends which button it was", async ({ page }) => {
    await stubGtag(page);
    await page.goto("/about");
    await holdNavigation(page);
    await page.locator("header").getByRole("link", { name: "Work With Me" }).click();
    expect(await events(page, "work_with_me")).toEqual([
      ["event", "work_with_me", { link_location: "header", link_text: "Work With Me" }],
    ]);
  });

  test("the footer link and button say footer", async ({ page }) => {
    await stubGtag(page);
    await page.goto("/about");
    await holdNavigation(page);
    const links = page.locator("footer").getByRole("link", { name: "Work With Me" });
    await expect(links).toHaveCount(2);
    await links.nth(0).click();
    await links.nth(1).click();
    expect(await events(page, "work_with_me")).toEqual([
      ["event", "work_with_me", { link_location: "footer", link_text: "Work With Me" }],
      ["event", "work_with_me", { link_location: "footer", link_text: "Work With Me" }],
    ]);
  });

  test("a button in the page itself says page", async ({ page }) => {
    await stubGtag(page);
    await page.goto("/about");
    await holdNavigation(page);
    await page.locator("main").getByRole("link", { name: "Work With Me" }).click();
    expect(await events(page, "work_with_me")).toEqual([
      ["event", "work_with_me", { link_location: "page", link_text: "Work With Me" }],
    ]);
  });

  test("a post's markdown button counts too", async ({ page }) => {
    await stubGtag(page);
    await page.goto("/blogs/taking-responsibility-for-your-ai-generated-code/");
    await holdNavigation(page);
    await page.locator("main").getByRole("link", { name: "Book a consultation" }).click();
    expect(await events(page, "work_with_me")).toEqual([
      ["event", "work_with_me", { link_location: "page", link_text: "Book a consultation" }],
    ]);
  });

  test("absolute and trailing-slash links to /consultation count", async ({ page }) => {
    await stubGtag(page);
    await page.goto("/about");
    await page.evaluate(() => {
      for (const href of ["https://nathantranquilla.me/consultation", "/consultation/"]) {
        const a = document.createElement("a");
        a.href = href;
        a.textContent = "Extra";
        document.querySelector("main")!.append(a);
      }
    });
    await holdNavigation(page);
    const extras = page.locator("main").getByRole("link", { name: "Extra" });
    await extras.nth(0).click();
    await extras.nth(1).click();
    expect(await events(page, "work_with_me")).toHaveLength(2);
  });

  test("other links send nothing", async ({ page }) => {
    await stubGtag(page);
    await page.goto("/about");
    await holdNavigation(page);
    await page.locator("footer").getByRole("link", { name: "About" }).click();
    expect(await events(page, "work_with_me")).toEqual([]);
  });

  test("without gtag a click still navigates and throws nothing", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/about");
    await page.locator("header").getByRole("link", { name: "Work With Me" }).click();
    await expect(page).toHaveURL(/\/consultation\/?$/);
    expect(errors).toEqual([]);
  });
});

// Accept (2) and (3): the first input in the consultation form sends
// form_start once; leaving a started, unsent form sends form_abandon once,
// with the field facts only (tests/unit/lead-facts.spec.ts), by beacon.
const TYPED = {
  name: "Zebulon Quixotic",
  email: "zebulon@quixotic-widgets.example",
  message: "Please rebuild the Quixotic storefront before spring.",
};

async function fillSome(page: Page) {
  const form = page.getByTestId("intake-form");
  await form.getByLabel(/Name/).fill(TYPED.name);
  await form.getByLabel(/Email/).fill(TYPED.email);
  await form.getByLabel(/What do you need help with/).fill(TYPED.message);
  await form.getByLabel(/Type of work/).selectOption("AI");
}

const leave = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("pagehide")));

const hide = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });

const expectNothingTyped = (calls: unknown) => {
  const sent = JSON.stringify(calls).toLowerCase();
  for (const v of [...Object.values(TYPED), "zebulon", "quixotic", "example"]) {
    expect(sent).not.toContain(v.toLowerCase());
  }
};

test.describe("the consultation form", () => {
  test.beforeEach(async ({ page }) => {
    await stubGtag(page);
    await page.goto("/consultation");
  });

  test("typing sends exactly one form_start", async ({ page }) => {
    expect(await events(page, "form_start")).toEqual([]);
    await fillSome(page);
    expect(await events(page, "form_start")).toEqual([["event", "form_start", {}]]);
  });

  test("leaving a started form sends one form_abandon with the facts and nothing typed", async ({ page }) => {
    await fillSome(page);
    await leave(page);
    await hide(page);
    await leave(page);
    const abandons = await events(page, "form_abandon");
    expect(abandons).toEqual([
      [
        "event",
        "form_abandon",
        {
          name_filled: "yes",
          email_filled: "yes",
          company_filled: "no",
          timeline_filled: "no",
          budget_filled: "no",
          source_filled: "no",
          work_type: "AI",
          email_type: "work",
          message_length: "50-199",
          transport_type: "beacon",
        },
      ],
    ]);
    expectNothingTyped(await page.evaluate(() => (window as any).__gtag));
  });

  test("switching away (visibility hidden) counts as leaving", async ({ page }) => {
    await fillSome(page);
    await hide(page);
    expect(await events(page, "form_abandon")).toHaveLength(1);
  });

  test("leaving an untouched form sends nothing", async ({ page }) => {
    await leave(page);
    await hide(page);
    expect(await events(page, "form_abandon")).toEqual([]);
    expect(await events(page, "form_start")).toEqual([]);
  });
});
