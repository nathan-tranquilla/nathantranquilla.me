import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Rake is the only way to run the project, and each task declares what it
// needs first. Whether a step is up to date is rake's call, from its file
// tasks and their prerequisites, so these specs ask rake itself: `rake -n`
// (dry run) prints "** Execute (dry run) <task>" for every task it would run.

const ROOT = path.resolve(".");
const OLD = new Date("2026-01-01T00:00:00Z");
const NEW = new Date("2026-06-01T00:00:00Z");
const LATER = new Date("2026-09-01T00:00:00Z");

// The real Rakefile in a temp dir holding the files the graph reads.
function sandbox(files: string[]) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "rakefile-")));
  fs.copyFileSync(path.join(ROOT, "Rakefile"), path.join(dir, "Rakefile"));
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), "");
  }
  return dir;
}
const stamp = (dir: string, files: string[], when: Date) => {
  for (const f of files) fs.utimesSync(path.join(dir, f), when, when);
};
const add = (dir: string, f: string, when: Date) => {
  fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
  fs.writeFileSync(path.join(dir, f), "");
  stamp(dir, [f], when);
};

/** The tasks `rake <task>` would execute in dir, in order. */
function wouldRun(dir: string, task: string) {
  const r = spawnSync("rake", ["-n", task], { cwd: dir, encoding: "utf8" });
  expect(r.status, r.stderr).toBe(0);
  return [...(r.stdout + r.stderr).matchAll(/^\*\* Execute \(dry run\) (.+)$/gm)].map((m) => m[1]);
}

const INPUTS = ["package.json", "pnpm-lock.yaml", "rescript.json", "src/A.res", "src/scripts/B.res"];
const INSTALLED = "node_modules/.modules.yaml";
const COMPILED = "lib/rake-compile.stamp";

test.describe("install and compile run only when their inputs changed", () => {
  let dir: string;
  test.beforeEach(() => {
    dir = sandbox([...INPUTS, INSTALLED, COMPILED]);
    stamp(dir, INPUTS, OLD);
    stamp(dir, [INSTALLED], NEW);
    stamp(dir, [COMPILED], LATER);
  });
  test.afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("a fresh clone installs, then compiles", () => {
    fs.rmSync(path.join(dir, "node_modules"), { recursive: true });
    fs.rmSync(path.join(dir, "lib"), { recursive: true });
    expect(wouldRun(dir, "compile")).toEqual([INSTALLED, COMPILED, "compile"]);
  });
  test("nothing changed: both are skipped", () => {
    expect(wouldRun(dir, "compile")).toEqual(["compile"]);
    expect(wouldRun(dir, "install")).toEqual(["install"]);
  });
  test("an edited .res file recompiles without reinstalling", () => {
    stamp(dir, ["src/scripts/B.res"], new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "compile")).toEqual([COMPILED, "compile"]);
  });
  test("a new .res file recompiles", () => {
    add(dir, "src/components/C.res", new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "compile")).toEqual([COMPILED, "compile"]);
  });
  test("an edited rescript.json recompiles", () => {
    stamp(dir, ["rescript.json"], new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "compile")).toEqual([COMPILED, "compile"]);
  });
  test("an edited package.json or lockfile reinstalls", () => {
    stamp(dir, ["package.json"], new Date("2026-07-01T00:00:00Z"));
    expect(wouldRun(dir, "install")).toEqual([INSTALLED, "install"]);
    stamp(dir, ["package.json"], OLD);
    stamp(dir, ["pnpm-lock.yaml"], new Date("2026-07-01T00:00:00Z"));
    expect(wouldRun(dir, "compile")[0]).toBe(INSTALLED);
  });
});

/** Evaluates Ruby with the repo's Rakefile loaded and returns what it prints as JSON. */
function ruby(code: string) {
  const r = spawnSync("ruby", ["-rrake", "-rjson", "-e", `load "Rakefile"; puts JSON.generate(${code})`], {
    cwd: ROOT,
    encoding: "utf8",
  });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout.trim().split("\n").pop()!);
}

/** Each task's prerequisites, from `rake -P`. */
function prerequisites() {
  const r = spawnSync("rake", ["-P"], { cwd: ROOT, encoding: "utf8" });
  expect(r.status, r.stderr).toBe(0);
  const graph: Record<string, string[]> = {};
  let current = "";
  for (const line of r.stdout.split("\n")) {
    const task = line.match(/^rake (\S+)$/);
    if (task) graph[(current = task[1])] = [];
    else if (line.trim()) graph[current].push(line.trim());
  }
  return graph;
}

test.describe("rake test: its own port, a fresh server, arguments passed to Playwright", () => {
  test("runs Playwright on 4332 by default", () => {
    expect(ruby(`playwright_test_command([], {})`)).toEqual([
      { TEST_PORT: "4332" },
      "pnpm", "exec", "playwright", "test", "--reporter=list",
    ]);
  });
  test("TEST_PORT overrides the port (rake ship uses 4331)", () => {
    expect(ruby(`playwright_test_command([], { "TEST_PORT" => "4331" })`)[0]).toEqual({ TEST_PORT: "4331" });
  });
  test("passes a spec and flags through", () => {
    expect(
      ruby(`playwright_test_command(["tests/unit/x.spec.ts", "--trace=retain-on-failure"], {})`).slice(-2),
    ).toEqual(["tests/unit/x.spec.ts", "--trace=retain-on-failure"]);
  });
  test("compiles, installs browsers and builds dist/ first", () => {
    expect(prerequisites().test).toEqual(["browsers", "compile", "dist/index.html"]);
  });
});

test.describe("dist/ is rebuilt for the suite only when the site changed", () => {
  const SITE = ["astro.config.mjs", "src/pages/index.astro", "public/robots.txt", "src/A.res", "drafts/x.md"];
  let dir: string;
  test.beforeEach(() => {
    dir = sandbox([...INPUTS, ...SITE, INSTALLED, COMPILED, "dist/index.html"]);
    stamp(dir, [...INPUTS, ...SITE], OLD);
    stamp(dir, [INSTALLED], NEW);
    stamp(dir, [COMPILED, "dist/index.html"], LATER);
  });
  test.afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("unchanged: skipped", () => {
    expect(wouldRun(dir, "dist/index.html")).toEqual([]);
  });
  // drafts/ is built into /drafts/<slug>/ (src/content.config.ts)
  for (const f of ["src/pages/index.astro", "public/robots.txt", "astro.config.mjs", "drafts/x.md"]) {
    test(`${f} edited: rebuilt`, () => {
      stamp(dir, [f], new Date("2026-10-01T00:00:00Z"));
      expect(wouldRun(dir, "dist/index.html")).toEqual(["dist/index.html"]);
    });
  }
  // Redrawing a committed PNG changes its bytes, so building for the suite
  // (in a fresh clone, ship's worktree or CI) must never redraw one, even
  // when the mark looks newer than the PNGs, as a checkout can leave it.
  test("never redraws the committed favicons or silhouette", () => {
    const assets = ["src/assets/nt-mark.ts", "src/assets/Profile.webp", "src/scripts/FaviconNt.res.mjs",
      "src/scripts/AvatarSilhouette.res.mjs", "src/assets/favicon-nt-16.png", "src/assets/profile-silhouette.svg"];
    for (const f of assets) add(dir, f, OLD);
    stamp(dir, ["src/assets/nt-mark.ts", "src/assets/Profile.webp"], new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "dist/index.html")).toEqual(["dist/index.html"]);
  });
  test("a compiled output rewritten does not count; the compile does", () => {
    add(dir, "src/A.res.mjs", new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "dist/index.html")).toEqual([]);
    stamp(dir, [COMPILED], new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "dist/index.html")).toEqual(["dist/index.html"]);
  });
});

const FAVICONS = [16, 32, 48, 96, 180, 192, 256, 512].map((px) => `src/assets/favicon-nt-${px}.png`);

// What every task needs first. The generated assets are file tasks checked
// here through the graph only: redrawing a PNG changes its bytes, not its
// pixels, so a spec must never regenerate the committed files.
test("every task declares what it needs first", () => {
  const graph = prerequisites();
  const want: Record<string, string[]> = {
    setup: ["install", "compile", "browsers"],
    browsers: ["install"],
    dev: ["compile"],
    smoke: ["browsers"],
    sources: ["browsers", "compile", "dist/index.html"],
    fetch_analytics: ["compile"],
    build: ["compile", "fetch_analytics"],
    traffic: ["compile"],
    analytics_report: ["compile"],
    ga4_dimensions: ["compile"],
    favicons: FAVICONS,
    silhouette: ["src/assets/profile-silhouette.svg"],
    "src/assets/profile-silhouette.svg": ["src/assets/Profile.webp", "src/scripts/AvatarSilhouette.res.mjs"],
    "src/scripts/AvatarSilhouette.res.mjs": [COMPILED],
    "src/scripts/FaviconNt.res.mjs": [COMPILED],
  };
  for (const png of FAVICONS) want[png] = ["src/assets/nt-mark.ts", "src/scripts/FaviconNt.res.mjs"];
  for (const [task, prereqs] of Object.entries(want)) expect(graph[task], task).toEqual(prereqs);
});

test("rake -T lists the tasks people run", () => {
  const r = spawnSync("rake", ["-T"], { cwd: ROOT, encoding: "utf8" });
  const listed = [...r.stdout.matchAll(/^rake (\w+)/gm)].map((m) => m[1]);
  for (const t of ["setup", "install", "compile", "browsers", "dev", "test", "smoke", "build", "fetch_analytics",
    "ship", "traffic", "analytics_report", "ga4_dimensions", "favicons", "silhouette", "sources"]) {
    expect(listed, t).toContain(t);
  }
});

test.describe("rake traffic: the report on stdout, as the script printed it", () => {
  test("days and csv become the script's arguments", () => {
    const script = ["node", "src/scripts/TrafficSources.res.mjs"];
    expect(ruby(`traffic_command(nil, nil)`)).toEqual(script);
    expect(ruby(`traffic_command("30", nil)`)).toEqual([...script, "30"]);
    expect(ruby(`traffic_command("365", "csv")`)).toEqual([...script, "365", "--csv"]);
  });

  // GA4 is faked (tests/helpers/fake-ga4), so the report is fixed. The
  // traffic-report workflow redirects rake's stdout into reports/, so rake's
  // own messages must not land there.
  test("stdout is byte for byte the script's own", () => {
    const tmp = fs.mkdtempSync(path.join(tmpdir(), "rake-traffic-"));
    try {
      fs.writeFileSync(
        path.join(tmp, "ga4.json"),
        JSON.stringify({ responses: { "landingPage,sessionDefaultChannelGroup,sessionSource": [
          ["/blogs/a/", "Organic Search", "google", "40", "30"],
          ["/blogs/b/", "Direct", "(direct)", "5", "1"],
        ] } }),
      );
      const env = {
        ...process.env,
        NODE_OPTIONS: `--import ${path.join(ROOT, "tests/helpers/fake-ga4/register.mjs")}`,
        FAKE_GA4_LOG: path.join(tmp, "ga4.log"),
        FAKE_GA4_SCENARIO: path.join(tmp, "ga4.json"),
        GA4_SERVICE_ACCOUNT_JSON: '{"client_email":"bot@example.com","private_key":"k"}',
        GA4_PROPERTY_ID: "1",
      };
      const direct = spawnSync("node", ["src/scripts/TrafficSources.res.mjs", "30", "--csv"], { cwd: ROOT, env, encoding: "utf8" });
      expect(direct.status, direct.stderr).toBe(0);
      expect(direct.stdout).toContain("google");
      const viaRake = spawnSync("rake", ["traffic[30,csv]"], { cwd: ROOT, env, encoding: "utf8" });
      expect(viaRake.status, viaRake.stderr).toBe(0);
      expect(viaRake.stdout).toBe(direct.stdout);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// Rake is the only way in: package.json keeps the dependencies and nothing to run.
test("package.json has no scripts", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  expect(pkg).not.toHaveProperty("scripts");
  expect(Object.keys(pkg.dependencies).length).toBeGreaterThan(0);
});

// The live check of quote sources fetches every source page, so it runs only
// when asked (rake sources), from its own config, never in rake test (and so
// never in rake ship, which runs rake test).
test.describe("rake sources: the live quote-source check, kept out of the suite", () => {
  test("runs Playwright on the sources config, passing a spec and flags through", () => {
    expect(ruby(`sources_command([])`)).toEqual(["pnpm", "exec", "playwright", "test", "--config", "playwright.sources.config.ts"]);
    expect(ruby(`sources_command(["--reporter=line"])`).slice(-1)).toEqual(["--reporter=line"]);
  });
  test("the suite's config ignores tests/sources, and the sources config runs only it", async () => {
    const suite = (await import("../../playwright.config.ts")).default;
    expect([suite.testIgnore].flat()).toContain("**/sources/**");
    const sources = (await import("../../playwright.sources.config.ts")).default;
    expect(sources.testDir).toBe("./tests/sources");
  });
});

// rake smoke checks the deployed site (SMOKE_URL overrides it). CI runs plain
// `rake smoke` after every deploy and on the daily cron, so the live
// consultation-form submission is opt-in: only `rake "smoke[form]"` sends it,
// and the smoke config leaves it out unless SMOKE_FORM=1.
test.describe("rake smoke: the deployed site, the live form only when asked", () => {
  const CONFIG = ["pnpm", "exec", "playwright", "test", "--config", "playwright.smoke.config.ts"];
  test("targets the live site by default, without the form", () => {
    expect(ruby(`smoke_command([], {})`)).toEqual([{ PLAYWRIGHT_SMOKE_URL: "https://nathantranquilla.me" }, ...CONFIG]);
  });
  test("SMOKE_URL overrides the site", () => {
    expect(ruby(`smoke_command([], { "SMOKE_URL" => "https://example.test" })`)[0]).toEqual({
      PLAYWRIGHT_SMOKE_URL: "https://example.test",
    });
  });
  test("smoke[form] runs only the live form submission", () => {
    expect(ruby(`smoke_command(["form"], {})`)).toEqual([
      { PLAYWRIGHT_SMOKE_URL: "https://nathantranquilla.me", SMOKE_FORM: "1" },
      ...CONFIG,
      "tests/smoke/consultation.spec.ts",
    ]);
  });
  test("the smoke config ignores the form spec unless SMOKE_FORM=1, and takes its URL from the env", async () => {
    const { smokeConfig } = await import("../../playwright.smoke.config.ts");
    const plain = smokeConfig({});
    expect(plain.use?.baseURL).toBe("https://nathantranquilla.me");
    expect([plain.testIgnore].flat()).toContain("**/consultation.spec.ts");
    const form = smokeConfig({ SMOKE_FORM: "1", PLAYWRIGHT_SMOKE_URL: "https://example.test" });
    expect(form.use?.baseURL).toBe("https://example.test");
    expect([form.testIgnore].flat().filter(Boolean)).toEqual([]);
  });
  test("the suite's config never runs tests/smoke", async () => {
    const suite = (await import("../../playwright.config.ts")).default;
    expect([suite.testIgnore].flat()).toContain("**/smoke/**");
  });
});
