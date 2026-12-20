import { test, expect } from "@playwright/test";

// A post's address changed after it was live. GitHub Pages cannot send a
// 301, so Astro's `redirects` leaves a page at the old address that forwards
// at once (meta refresh plus a canonical link), which Google reads as a
// permanent move. Old shared links must still land on the post.
const MOVED = [["/blogs/who-may-celebrate-the-eucharist/", "/blogs/who-may-administer-the-eucharist/"]];

for (const [from, to] of MOVED) {
  test(`${from} forwards to ${to}`, async ({ page }) => {
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Who May Administer the Eucharist?");
  });
}
