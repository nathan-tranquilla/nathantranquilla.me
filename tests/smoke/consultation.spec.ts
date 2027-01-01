import { test, expect } from "@playwright/test";

/**
 * Submits the LIVE consultation form once, after a deploy that touched it.
 * Opt-in: `rake "smoke[form]"` only (SMOKE_FORM=1). Plain `rake smoke`, which
 * CI runs after every deploy and daily, leaves it out, since every run sends
 * a real message through Formspree to the inbox.
 *
 * Google Analytics is blocked outright, so a smoke run never shows up as a
 * visit, a form_start or a form_complete in the report.
 */
const GOOGLE_ANALYTICS = /^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com)\//;

test.describe.configure({ retries: 0 }); // each attempt is a real submission

test("the live consultation form sends through Formspree and thanks the visitor", async ({ page }) => {
  const blocked: string[] = [];
  await page.route(GOOGLE_ANALYTICS, (route) => {
    blocked.push(route.request().url());
    return route.abort();
  });

  await page.goto("/consultation");
  const form = page.getByTestId("intake-form");
  await form.getByLabel(/Name/).fill("TEST, ignore (post-deploy smoke)");
  await form.getByLabel(/Email/).fill("smoke-test@nathantranquilla.me");
  await form.getByLabel(/What do you need help with/).fill("Automated post-deploy test. Please ignore.");

  const reply = page.waitForResponse(
    (r) => r.url().startsWith("https://formspree.io/f/") && r.request().method() === "POST"
  );
  await form.getByRole("button", { name: "Submit" }).click();
  const response = await reply;

  expect(response.status(), "Formspree's reply status").toBe(200);
  expect(await response.json()).toMatchObject({ ok: true });
  await expect(page.getByRole("status")).toHaveText("Thanks, I'll get back to you within 48 hours.");
  expect(blocked.length, "the page tried to load Google Analytics, and it was stopped").toBeGreaterThan(0);
});
