import { defineConfig } from "@playwright/test";

// The live check of quote sources: `rake sources`, which builds dist/ first.
// It reads the built posts and fetches each quote's source page, so it needs
// no server and no browser, and stays out of `rake test` (and `rake ship`).
export default defineConfig({
  testDir: "./tests/sources",
  reporter: "list",
  timeout: 15 * 60_000,
  workers: 1,
});
