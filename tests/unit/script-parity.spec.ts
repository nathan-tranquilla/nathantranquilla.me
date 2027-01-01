import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

// The scripts that ship the site, guard main, build analytics and draw the
// favicons were ported from JavaScript to ReScript. Before the port, every
// script was run here on fixed inputs and what it did was recorded in
// tests/fixtures/script-parity/. Each implementation must reproduce those
// recordings exactly: the commands it runs (git, gh, pnpm and rake are fakes that
// log and replay), the GA4 requests it sends (a fake client returns canned
// rows), its stdout, stderr and exit code, and the files it writes.
//
//   RECORD=1 rake "test[tests/unit/script-parity.spec.ts]"
//
// re-records from whatever IMPL points at. That was done once, from the
// JavaScript; the recordings are the proof, so do not re-record to make a
// failure go away. The one deliberate change since: ship's worktree runs
// rake test (which compiles and builds dist/ itself) in place of
// pnpm res:build, pnpm astro build and pnpm test, and only the ship
// recordings were re-recorded for it. The second (2027-01-01): the analytics
// report gained a consultation section per range (lead tracking); its
// scenarios gained canned rows for those queries and only the
// analytics-report recordings were re-recorded, the posts part unchanged.

const IMPL = {
  ship: "src/scripts/Ship.res.mjs",
  "pre-push": "src/scripts/PrePush.res.mjs",
  ga4: "src/scripts/Ga4.res.mjs",
  "analytics-report": "src/scripts/AnalyticsReport.res.mjs",
  "traffic-sources": "src/scripts/TrafficSources.res.mjs",
  "avatar-silhouette": "src/scripts/AvatarSilhouette.res.mjs",
  "favicon-nt": "src/scripts/FaviconNt.res.mjs",
};
type Script = keyof typeof IMPL;

const ROOT = path.resolve(".");
const HELPERS = path.join(ROOT, "tests/helpers");
const FIXTURES = path.join(ROOT, "tests/fixtures/script-parity");
const RECORD = process.env.RECORD === "1";

const readLog = (file: string) =>
  fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    : [];

// The caller's environment, minus everything a script under test reads.
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (["SHIP_PUSH", "GITHUB_ACTIONS", "TEST_PORT", "CI", "DRY"].includes(k) || k.startsWith("GA4_")) delete env[k];
  }
  return env;
};

type Run = {
  args?: string[];
  env?: Record<string, string>;
  input?: string;
  answers?: Record<string, unknown>; // fake git/gh/pnpm/rake
  ga4?: { responses?: Record<string, string[][]>; reject?: Record<string, string> };
  clock?: { now: string; tick: number };
  files?: Record<string, string>; // written into the temp cwd before the run
  mkdirs?: string[];
  collect?: string[]; // files read back from the temp cwd afterwards
};

/** Runs one implementation of a script on fixed inputs and returns everything observable. */
function observe(script: Script, run: Run, entry = path.join(ROOT, IMPL[script]), argv0: string[] = []) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "parity-")));
  try {
    const cwd = path.join(tmp, "repo");
    fs.mkdirSync(cwd);
    for (const d of run.mkdirs ?? []) fs.mkdirSync(path.join(tmp, d), { recursive: true });
    for (const [f, text] of Object.entries(run.files ?? {})) fs.writeFileSync(path.join(cwd, f), text);

    const fakeLog = path.join(tmp, "fake.log");
    const ga4Log = path.join(tmp, "ga4.log");
    fs.writeFileSync(path.join(tmp, "scenario.json"), JSON.stringify({ answers: run.answers ?? {} }));
    fs.writeFileSync(path.join(tmp, "ga4.json"), JSON.stringify(run.ga4 ?? {}));

    const nodeArgs = ["--import", path.join(HELPERS, "fake-ga4/register.mjs")];
    const env: Record<string, string | undefined> = {
      ...cleanEnv(),
      PATH: `${path.join(HELPERS, "fake-bin")}:${process.env.PATH}`,
      TMPDIR: tmp,
      FAKE_ROOT: tmp,
      FAKE_LOG: fakeLog,
      FAKE_SCENARIO: path.join(tmp, "scenario.json"),
      FAKE_GA4_LOG: ga4Log,
      FAKE_GA4_SCENARIO: path.join(tmp, "ga4.json"),
      ...run.env,
    };
    if (run.clock) {
      nodeArgs.push("--import", path.join(HELPERS, "fake-clock.mjs"));
      env.FAKE_NOW = run.clock.now;
      env.FAKE_TICK = String(run.clock.tick);
    }
    const r = spawnSync(process.execPath, [...nodeArgs, entry, ...argv0, ...(run.args ?? [])], {
      cwd,
      env,
      input: run.input ?? "",
      encoding: "utf8",
      timeout: 60_000,
    });
    const norm = (s: string) => s.split(tmp).join("<TMP>");
    const files: Record<string, string | null> = {};
    for (const f of run.collect ?? []) {
      const p = path.join(cwd, f);
      files[f] = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
    }
    return {
      args: run.args ?? [],
      exitCode: r.status,
      stdout: norm(r.stdout),
      stderr: norm(r.stderr),
      calls: readLog(fakeLog).map(({ args, cwd, env }) => ({ args, cwd, env })),
      ga4: readLog(ga4Log),
      files,
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function check(script: Script, scenario: string, observed: unknown) {
  const file = path.join(FIXTURES, script, `${scenario}.json`);
  if (RECORD) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(observed, null, 2) + "\n");
  }
  const recorded = JSON.parse(fs.readFileSync(file, "utf8"));
  expect(observed).toEqual(recorded);
}

// ── ship ──────────────────────────────────────────────────────────────────────────────────────────
const SHA = "1234567890abcdef1234567890abcdef12345678";
const REBASED = "fedcba0987654321fedcba0987654321fedcba09";
const WT = `<TMP>/nathantranquilla-ship-${SHA.slice(0, 12)}`;
const RUN_LIST = (sha: string) =>
  `gh run list --workflow Deploy to GitHub Pages --commit ${sha} --json databaseId -q .[0].databaseId`;
const shipAnswers = (over: Record<string, unknown> = {}) => ({
  "git rev-parse --show-toplevel": "<TMP>/repo",
  "git rev-parse --abbrev-ref HEAD": "main",
  "git status --porcelain --untracked-files=no": "",
  "git rev-list --count HEAD..origin/main": "0",
  "git rev-list --count origin/main..HEAD": "2",
  "git rev-parse HEAD": SHA,
  "git log --oneline origin/main..HEAD": "1234567 feat: one\nabcdef0 fix: two",
  "git fetch -q origin": "fetched quietly",
  [`git worktree add --detach ${WT} ${SHA}`]: { stdout: "Preparing worktree (detached HEAD 1234567)", mkdir: WT },
  [`git worktree remove --force ${WT}`]: { rmdir: WT },
  "pnpm install --frozen-lockfile": "Lockfile is up to date",
  "rake test[--trace=retain-on-failure]": "210 passed",
  [RUN_LIST(SHA)]: "4242",
  [RUN_LIST(REBASED)]: "4343",
  "gh run view 4242 --json url -q .url": "https://github.com/o/r/actions/runs/4242",
  "gh run view 4343 --json url -q .url": "https://github.com/o/r/actions/runs/4343",
  "gh run watch 4242 --exit-status --interval 10": "watch output is discarded",
  "gh run watch 4343 --exit-status --interval 10": "watch output is discarded",
  ...over,
});
const shipClock = { now: "2026-12-20T10:00:00.000Z", tick: 45_000 };
const SHIP: Record<string, Run> = {
  "not-on-main": { answers: shipAnswers({ "git rev-parse --abbrev-ref HEAD": "feature" }) },
  "nothing-to-ship": { answers: shipAnswers({ "git rev-list --count origin/main..HEAD": "0" }) },
  "tests-fail": { answers: shipAnswers({ "rake test[--trace=retain-on-failure]": { stdout: "1 failed", exit: 1 } }) },
  dry: {
    env: { DRY: "1" },
    answers: shipAnswers({ "git rev-list --count HEAD..origin/main": "3", "git rebase --autostash origin/main": "rebased" }),
  },
  normal: {
    mkdirs: [WT.replace("<TMP>/", "")],
    answers: shipAnswers({ "git status --porcelain --untracked-files=no": " M CLAUDE.md" }),
  },
  "main-moved-reports-only": {
    answers: shipAnswers({
      [`git push origin ${SHA}:refs/heads/main`]: [{ stdout: "rejected", exit: 1 }, ""],
      [`git merge-base ${SHA} origin/main`]: "0000000000000000000000000000000000000000",
      "git diff --name-only 0000000000000000000000000000000000000000 origin/main":
        "reports/analytics.json\nreports/traffic-sources.csv\n",
      "git rev-parse HEAD": [SHA, SHA, REBASED],
    }),
  },
  "main-moved-other-files": {
    answers: shipAnswers({
      [`git push origin ${SHA}:refs/heads/main`]: { exit: 1 },
      [`git merge-base ${SHA} origin/main`]: "0000000000000000000000000000000000000000",
      "git diff --name-only 0000000000000000000000000000000000000000 origin/main": "reports/analytics.json\nsrc/x.ts",
    }),
  },
  "main-moved-during-tests": {
    answers: shipAnswers({
      [`git push origin ${SHA}:refs/heads/main`]: { exit: 1 },
      [`git merge-base ${SHA} origin/main`]: "0000000000000000000000000000000000000000",
      "git diff --name-only 0000000000000000000000000000000000000000 origin/main": "reports/analytics.json",
      "git rev-parse HEAD": [SHA, REBASED],
    }),
  },
  "main-moved-again": {
    answers: shipAnswers({
      [`git push origin ${SHA}:refs/heads/main`]: { exit: 1 },
      [`git push origin ${REBASED}:refs/heads/main`]: { exit: 1 },
      [`git merge-base ${SHA} origin/main`]: "0000000000000000000000000000000000000000",
      "git diff --name-only 0000000000000000000000000000000000000000 origin/main": "reports/analytics.json",
      "git rev-parse HEAD": [SHA, SHA, REBASED],
    }),
  },
  "deploy-failed": {
    answers: shipAnswers({ "gh run watch 4242 --exit-status --interval 10": { stdout: "failed", exit: 1 } }),
  },
};
for (const [name, run] of Object.entries(SHIP)) {
  test(`ship: ${name}`, () => {
    // CI is set so the run shows ship drops it for the worktree suite.
    check("ship", name, observe("ship", { ...run, clock: shipClock, env: { CI: "true", ...run.env } }));
  });
}

// ── pre-push ──────────────────────────────────────────────────────────────────────────────────────
const A = "a".repeat(40);
const B = "b".repeat(40);
const PRE_PUSH: Record<string, Run> = {
  "push-to-main-blocked": { input: `refs/heads/main ${A} refs/heads/main ${B}\n` },
  "ship-push": { input: `refs/heads/main ${A} refs/heads/main ${B}\n`, env: { SHIP_PUSH: "1" } },
  "github-actions": { input: `refs/heads/main ${A} refs/heads/main ${B}\n`, env: { GITHUB_ACTIONS: "true" } },
  "other-branch": { input: `\n  refs/heads/x ${A}   refs/heads/x ${B}  \n\n` },
  "other-then-main": { input: `refs/heads/x ${A} refs/heads/x ${B}\nrefs/heads/main ${A} refs/heads/main ${B}` },
};
for (const [name, run] of Object.entries(PRE_PUSH)) {
  test(`pre-push: ${name}`, () => check("pre-push", name, observe("pre-push", run)));
}

// ── ga4 (driven by tests/helpers/ga4-driver.mjs) ──────────────────────────────────────────────────
const CREDS = '{"client_email":"bot@example.iam.gserviceaccount.com","private_key":"not-a-key"}';
const GA4: Record<string, Run> = {
  env: {
    env: { GA4_SERVICE_ACCOUNT_JSON: CREDS, GA4_PROPERTY_ID: "123456" },
    ga4: { responses: { pagePath: [["/blogs/a/", "7"]] } },
  },
  "env-local": {
    env: { GA4_PROPERTY_ID: "999" },
    files: {
      ".env.local": [
        "# comment",
        `GA4_SERVICE_ACCOUNT_JSON=${CREDS}`,
        "GA4_PROPERTY_ID=111",
        "OTHER_KEY=hello",
        "   SPACED=yes   ",
        "WITH_EQUALS=a=b",
        "lower=ignored",
        "export EXPORTED=1",
        "EMPTY=",
        "",
      ].join("\n"),
    },
  },
  "missing-credentials": { env: { GA4_PROPERTY_ID: "123456" } },
};
for (const [name, run] of Object.entries(GA4)) {
  test(`ga4: ${name}`, () =>
    check("ga4", name, observe("ga4", run, path.join(HELPERS, "ga4-driver.mjs"), [path.join(ROOT, IMPL.ga4)])));
}

// ── analytics-report ──────────────────────────────────────────────────────────────────────────────
const LANDING = "landingPage,sessionDefaultChannelGroup,sessionSource";
const analyticsRows = {
  [LANDING]: [
    ["/blogs/a/", "Direct", "(direct)", "5"],
    ["/blogs/a", "Organic Social", "linkedin.com", "4"],
    ["/blogs/a/", "Referral", "share", "2"],
    ["/blogs/a/", "Unassigned", "share", "1"],
    ["/blogs/b/", "Organic Search", "google", "3"],
    ["/blogs/b/", "Referral", "t.co", "3"],
    ["/blogs/b/", "Cross-network", "(data not available)", "1"],
    ["/blogs/", "Direct", "(direct)", "9"],
    ["/blogs/Bad_Slug/", "Direct", "(direct)", "9"],
  ],
  [`${LANDING}|2015-08-14`]: [
    ["/blogs/a/", "Direct", "(direct)", "50"],
    ["/blogs/c/", "Organic Social", "t.co", "8"],
  ],
  [`${LANDING}|2026-09-13`]: [],
  pagePath: [
    ["/blogs/a/", "3", "100"],
    ["/blogs/b/", "2", "5"],
    ["/blogs/d/", "0", "0"],
  ],
  "pagePath,method": [
    ["/blogs/a/", "native", "3"],
    ["/blogs/a/", "clipboard", "2"],
    ["/blogs/b/", "(not set)", "1"],
  ],
  // the consultation funnel (lead tracking), added 2027-01-01
  "": [["12", "9"]],
  pageReferrer: [
    ["https://nathantranquilla.me/about/", "4"],
    ["https://nathantranquilla.me/about", "1"],
    ["https://www.google.com/", "3"],
    ["", "2"],
  ],
  "eventName,pagePath,customEvent:link_location": [
    ["work_with_me", "/about/", "page", "3"],
    ["work_with_me", "/blogs/a/", "header", "2"],
    ["work_with_me", "/blogs/a/", "footer", "1"],
  ],
  "eventName,pagePath": [
    ["work_with_me", "/about/", "3"],
    ["work_with_me", "/blogs/a/", "3"],
  ],
  eventName: [
    ["form_start", "5"],
    ["form_complete", "2"],
    ["form_abandon", "2"],
  ],
};
const reportClock = { now: "2026-09-26T14:00:00.000Z", tick: 1_000 };
const reportEnv = { GA4_SERVICE_ACCOUNT_JSON: CREDS, GA4_PROPERTY_ID: "123456" };
const ANALYTICS_REPORT: Record<string, Run> = {
  normal: { env: reportEnv, clock: reportClock, ga4: { responses: analyticsRows }, collect: ["reports/analytics.json"] },
  "method-rejected": {
    env: reportEnv,
    clock: reportClock,
    ga4: {
      responses: { ...analyticsRows, pagePath: [["/blogs/a/", "4", "1"], ["/blogs/e/", "2", "5"]] },
      reject: {
        "pagePath,method": "3 INVALID_ARGUMENT: Field method is not a valid dimension.",
        "eventName,pagePath,customEvent:link_location":
          "3 INVALID_ARGUMENT: Field customEvent:link_location is not a valid dimension.",
      },
    },
    collect: ["reports/analytics.json"],
  },
};
for (const [name, run] of Object.entries(ANALYTICS_REPORT)) {
  test(`analytics-report: ${name}`, () => check("analytics-report", name, observe("analytics-report", run)));
}

// ── traffic-sources ───────────────────────────────────────────────────────────────────────────────
const trafficRows = {
  [LANDING]: [
    ["/blogs/a/", "Organic Search", "google", "40", "30"],
    ["/blogs/a/", "Direct", "(direct)", "25", "10"],
    ["/blogs/b/", "Organic Social", "linkedin.com", "33", "20"],
    ["/blogs/a/", "Organic Social", "t.co", "20", "4"],
    ["/blogs/b/", "Referral", "share", "33", "11"],
    ["/blogs/a/", "Organic Search", "bing", "5", "5"],
    ["/blogs/c", "Unassigned", "(not set)", "1", "0"],
    ["/blogs/b/", "Organic Social", "t.co", "1", "1"],
  ],
};
const trafficEnv = { GA4_SERVICE_ACCOUNT_JSON: CREDS, GA4_PROPERTY_ID: "123456" };
const TRAFFIC: Record<string, Run> = {
  default: { env: trafficEnv, ga4: { responses: trafficRows } },
  "days-30": { env: trafficEnv, args: ["30"], ga4: { responses: trafficRows } },
  "days-365-csv": { env: trafficEnv, args: ["365", "--csv"], ga4: { responses: trafficRows } },
  "no-rows": { env: trafficEnv },
};
for (const [name, run] of Object.entries(TRAFFIC)) {
  test(`traffic-sources: ${name}`, () => check("traffic-sources", name, observe("traffic-sources", run)));
}

// ── generated assets: the committed files are the recording ───────────────────────────────────────
test("avatar-silhouette: rewrites the committed SVG byte for byte", () => {
  const tmp = fs.mkdtempSync(path.join(tmpdir(), "parity-avatar-"));
  try {
    fs.mkdirSync(path.join(tmp, "src/assets"), { recursive: true });
    fs.copyFileSync("src/assets/Profile.webp", path.join(tmp, "src/assets/Profile.webp"));
    const r = spawnSync(process.execPath, [path.join(ROOT, IMPL["avatar-silhouette"])], { cwd: tmp, encoding: "utf8" });
    check("avatar-silhouette", "default", { exitCode: r.status, stdout: r.stdout, stderr: r.stderr });
    expect(fs.readFileSync(path.join(tmp, "src/assets/profile-silhouette.svg"), "utf8")).toBe(
      fs.readFileSync("src/assets/profile-silhouette.svg", "utf8")
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// The script finds the mark and writes the PNGs relative to itself, so it runs from a
// copy of the repo's layout: its own directory, src/assets/nt-mark.ts and node_modules.
test("favicon-nt: redraws the committed PNGs pixel for pixel", async () => {
  test.setTimeout(120_000);
  const tmp = fs.mkdtempSync(path.join(tmpdir(), "parity-favicon-"));
  try {
    const rel = IMPL["favicon-nt"];
    const dir = path.dirname(rel);
    fs.mkdirSync(path.join(tmp, dir), { recursive: true });
    fs.mkdirSync(path.join(tmp, "src/assets"), { recursive: true });
    for (const f of fs.readdirSync(dir)) if (f.endsWith(".mjs")) fs.copyFileSync(path.join(dir, f), path.join(tmp, dir, f));
    fs.copyFileSync("src/assets/nt-mark.ts", path.join(tmp, "src/assets/nt-mark.ts"));
    fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(tmp, "node_modules"));
    const r = spawnSync(process.execPath, [path.join(tmp, rel)], { cwd: tmp, encoding: "utf8" });
    check("favicon-nt", "default", { exitCode: r.status, stdout: r.stdout, stderr: r.stderr });
    for (const px of [16, 32, 48, 96, 180, 192, 256, 512]) {
      const pixels = async (file: string) => {
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        return { width: info.width, height: info.height, data: data.toString("base64") };
      };
      const drawn = await pixels(path.join(tmp, `src/assets/favicon-nt-${px}.png`));
      const committed = await pixels(`src/assets/favicon-nt-${px}.png`);
      expect(drawn, `favicon-nt-${px}.png`).toEqual(committed);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
