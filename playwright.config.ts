import { defineConfig } from "@playwright/test";
import { testServer } from "./src/scripts/ShipLib.res.mjs";

// rake test sets TEST_PORT (4332; rake ship uses 4331), so the run never reuses or disturbs
// the dev server on 4321. rake test has compiled the ReScript already.
const server = testServer(process.env);

export default defineConfig({
  testDir: "./tests",
  // smoke tests hit the deployed site; they run from playwright.smoke.config.ts
  testIgnore: "**/smoke/**",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: `http://localhost:${server.port}`,
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    command: `flox activate -- pnpm astro dev --host --port ${server.port}`,
    url: `http://localhost:${server.port}`,
    reuseExistingServer: server.reuse,
  },
});
