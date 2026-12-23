import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// A Claude Code PreToolUse hook (.claude/settings.json) for Bash. Running
// Playwright, Astro, ReScript or a script directly skips what the rake task
// builds first, so the hook stops it (exit 2) and names the task to run.
// Dependency commands and rake itself go through.

const HOOK = path.resolve("src/scripts/RakeOnly.res.mjs");

function hook(command: string) {
  const r = spawnSync("node", [HOOK], {
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }),
    encoding: "utf8",
  });
  return { code: r.status, stderr: r.stderr };
}

// command → the rake task the message must name
const BLOCKED: [string, string][] = [
  ["pnpm exec playwright test", "rake test"],
  ["pnpm exec playwright test tests/unit/hero.spec.ts --trace=retain-on-failure", 'rake "test[tests/unit/x.spec.ts]"'],
  ["npx playwright test", "rake test"],
  ["pnpm playwright test", "rake test"],
  ["pnpm dlx playwright test", "rake test"],
  ["pnpm test", "rake test"],
  ["pnpm run test", "rake test"],
  ["pnpm -s test:ui", "rake test"],
  ["TEST_PORT=4333 pnpm exec playwright test", "rake test"],
  ["flox activate -- pnpm exec playwright test", "rake test"],
  ["cd /tmp && flox activate -- npx playwright test", "rake test"],
  ["git status; pnpm exec playwright test", "rake test"],
  ["ls | pnpm exec playwright test", "rake test"],
  ["(pnpm exec playwright test)", "rake test"],
  ['bash -c "pnpm exec playwright test"', "rake test"],
  ["node_modules/.bin/playwright test", "rake test"],
  ["pnpm exec playwright test --config playwright.smoke.config.ts", "rake smoke"],
  ["pnpm test:smoke", "rake smoke"],
  ["pnpm exec playwright test --config playwright.sources.config.ts", "rake sources"],
  ["npx playwright install chromium", "rake browsers"],
  ["pnpm astro dev --port 4321", "rake dev"],
  ["pnpm dev", "rake dev"],
  ["npx astro build", "rake build"],
  ["pnpm build", "rake build"],
  ["pnpm run build", "rake build"],
  ["pnpm astro check", "rake build"],
  ["pnpm rescript", "rake compile"],
  ["pnpm exec rescript build -w", "rake compile"],
  ["npx rescript clean", "rake compile"],
  ["pnpm res:build", "rake compile"],
  ["pnpm run res:build", "rake compile"],
  ["node src/scripts/Ship.res.mjs", "rake ship"],
  ["flox activate -- node src/scripts/Ship.res.mjs", "rake ship"],
  ["node ./src/scripts/FetchAnalytics.res.mjs", "rake fetch_analytics"],
  ["pnpm fetch:analytics", "rake fetch_analytics"],
  ["node src/scripts/TrafficSources.res.mjs 30 --csv", 'rake "traffic[30]"'],
  ["pnpm -s traffic 30", 'rake "traffic[30]"'],
  ["node src/scripts/AnalyticsReport.res.mjs", "rake analytics_report"],
  ["pnpm analytics:report", "rake analytics_report"],
  ["node src/scripts/FaviconNt.res.mjs", "rake favicons"],
  ["node /home/x/repo/src/scripts/AvatarSilhouette.res.mjs", "rake silhouette"],
  ["node src/scripts/Ga4.res.mjs", "rake -T"],
];

const ALLOWED = [
  "rake test",
  'rake "test[tests/unit/hero.spec.ts,--update-snapshots]"',
  "flox activate -- rake build",
  "TEST_PORT=4331 rake test",
  "pnpm add -D prettier",
  "pnpm remove lucide-static",
  "pnpm install",
  "pnpm i",
  "pnpm install --frozen-lockfile",
  "pnpm why astro",
  "pnpm ls --depth 0",
  "pnpm list",
  "pnpm update astro",
  "pnpm outdated",
  "npx playwright show-trace test-results/x/trace.zip",
  "pnpm exec playwright show-trace trace.zip",
  "pnpm exec playwright show-report",
  "node -e 'console.log(1)'",
  "node tests/helpers/ga4-driver.mjs",
  "git log --oneline -3",
  'git commit -m "pnpm exec playwright test is no longer how tests run"',
  "git commit -F - <<'EOF'\nbuild: rake test\n\npnpm exec playwright test\npnpm res:build\nEOF",
  "grep -rn 'pnpm test' src",
  "echo pnpm astro dev",
  "cat package.json",
];

test.describe("the rake-only hook", () => {
  test.beforeAll(() => {
    expect(fs.existsSync(HOOK), "rake compile first").toBe(true);
  });

  for (const [command, task] of BLOCKED) {
    test(`blocks: ${command}`, () => {
      const r = hook(command);
      expect(r.code, r.stderr).toBe(2);
      expect(r.stderr).toContain(task);
    });
  }
  for (const command of ALLOWED) {
    test(`allows: ${command}`, () => {
      const r = hook(command);
      expect(r.code, r.stderr).toBe(0);
      expect(r.stderr).toBe("");
    });
  }

  test("lets through anything it cannot read as a Bash call", () => {
    for (const input of ["", "not json", JSON.stringify({ tool_name: "Read", tool_input: { file_path: "x" } })]) {
      const r = spawnSync("node", [HOOK], { input, encoding: "utf8" });
      expect(r.status, input).toBe(0);
    }
  });
});

test("the hook is wired into Claude Code's settings for Bash, keeping the permissions", () => {
  const settings = JSON.parse(fs.readFileSync(".claude/settings.json", "utf8"));
  expect(settings.permissions).toEqual({ allow: ["Bash(rake ship:*)"], deny: ["Bash(git push:*)"] });
  expect(settings.hooks.PreToolUse).toEqual([
    { matcher: "Bash", hooks: [{ type: "command", command: 'node "$CLAUDE_PROJECT_DIR/src/scripts/RakeOnly.res.mjs"' }] },
  ]);
});
