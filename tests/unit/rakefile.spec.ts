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
  const SITE = ["astro.config.mjs", "src/pages/index.astro", "public/robots.txt", "src/A.res"];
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
  for (const f of ["src/pages/index.astro", "public/robots.txt", "astro.config.mjs"]) {
    test(`${f} edited: rebuilt`, () => {
      stamp(dir, [f], new Date("2026-10-01T00:00:00Z"));
      expect(wouldRun(dir, "dist/index.html")).toEqual(["dist/index.html"]);
    });
  }
  test("a compiled output rewritten does not count; the compile does", () => {
    add(dir, "src/A.res.mjs", new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "dist/index.html")).toEqual([]);
    stamp(dir, [COMPILED], new Date("2026-10-01T00:00:00Z"));
    expect(wouldRun(dir, "dist/index.html")).toEqual(["dist/index.html"]);
  });
});
