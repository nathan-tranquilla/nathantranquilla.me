import { defineConfig } from "@playwright/test";

// Against the deployed site, not a local server. Run with `rake smoke`; SMOKE_URL overrides the site
// (rake passes it on as PLAYWRIGHT_SMOKE_URL). Kept out of `rake test`, which tests localhost by design
// and so can never prove production analytics. Retries absorb Pages propagation lag right after a deploy.
//
// CI runs `rake smoke` after every deploy and on the daily cron, so tests/smoke/consultation.spec.ts,
// which submits the live consultation form, is left out unless SMOKE_FORM=1 (`rake "smoke[form]"`).
export const smokeConfig = (env: Record<string, string | undefined>) =>
  defineConfig({
    testDir: "./tests/smoke",
    testIgnore: env.SMOKE_FORM === "1" ? [] : ["**/consultation.spec.ts"],
    reporter: "line",
    retries: 2,
    timeout: 60_000,
    use: { baseURL: env.PLAYWRIGHT_SMOKE_URL || "https://nathantranquilla.me" },
    projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  });

export default smokeConfig(process.env);
