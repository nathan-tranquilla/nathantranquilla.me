import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// A fresh clone works through rake alone: a report task installs and
// compiles what it needs and still prints only the report, rake setup makes
// the clone fully working, and rake build builds the site. Nothing is run
// beforehand. Slow (a real install, compile and build), so it runs once.

const ROOT = path.resolve(".");
const REF = "HEAD";

test("a fresh clone runs a report, sets up and builds through rake alone", () => {
  test.setTimeout(600_000);
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "fresh-clone-")));
  const repo = path.join(tmp, "repo");
  try {
    const env: Record<string, string | undefined> = { ...process.env };
    for (const k of Object.keys(env)) if (k.startsWith("GA4_") || ["TEST_PORT", "CI", "DRY"].includes(k)) delete env[k];
    const run = (cmd: string, args: string[], extra: Record<string, string> = {}) => {
      const r = spawnSync(cmd, args, { cwd: repo, env: { ...env, ...extra }, encoding: "utf8", timeout: 480_000 });
      expect(r.status, `${cmd} ${args.join(" ")}\n${r.stdout}\n${r.stderr}`).toBe(0);
      return r;
    };

    expect(spawnSync("git", ["clone", "-q", ROOT, repo]).status).toBe(0);
    run("git", ["checkout", "-q", "--detach", spawnSync("git", ["rev-parse", REF], { encoding: "utf8" }).stdout.trim()]);
    expect(fs.existsSync(path.join(repo, "node_modules"))).toBe(false);

    // GA4 faked, as in script-parity.spec.ts.
    fs.writeFileSync(
      path.join(tmp, "ga4.json"),
      JSON.stringify({ responses: { "landingPage,sessionDefaultChannelGroup,sessionSource": [
        ["/blogs/a/", "Organic Search", "google", "40", "30"],
      ] } }),
    );
    const ga4 = {
      NODE_OPTIONS: `--import ${path.join(ROOT, "tests/helpers/fake-ga4/register.mjs")}`,
      FAKE_GA4_LOG: path.join(tmp, "ga4.log"),
      FAKE_GA4_SCENARIO: path.join(tmp, "ga4.json"),
      GA4_SERVICE_ACCOUNT_JSON: '{"client_email":"bot@example.com","private_key":"k"}',
      GA4_PROPERTY_ID: "1",
    };
    const report = run("rake", ["traffic[30]"], ga4);
    const direct = run("node", ["src/scripts/TrafficSources.res.mjs", "30"], ga4);
    expect(direct.stdout).toContain("google");
    expect(report.stdout).toBe(direct.stdout);

    run("rake", ["setup"]);
    expect(run("git", ["config", "core.hooksPath"]).stdout.trim()).toBe(".githooks");
    expect(fs.existsSync(path.join(repo, "src/scripts/PrePush.res.mjs"))).toBe(true);

    // Without GA4 credentials the build goes ahead with no view counts, as it always has.
    const build = run("rake", ["build"]);
    expect(build.stdout).toContain("GA4 credentials not configured");
    expect(fs.existsSync(path.join(repo, "dist/sitemap-0.xml"))).toBe(true);
    expect(run("git", ["status", "--porcelain"]).stdout).toBe("");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
