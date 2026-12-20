import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Both GitHub workflows run the project the way a person does: through rake,
// whose tasks build what they need first. A step that ran a package.json
// script or a tool directly would skip that.

const WORKFLOWS = [".github/workflows/deploy.yml", ".github/workflows/traffic-report.yml"];

/** Every `command:` given to flox/activate-action, by job. */
function commands(file: string) {
  const yml = fs.readFileSync(file, "utf8");
  const jobs = yml.split(/^jobs:\n/m)[1].split(/^  (?=[a-z][\w-]*:\n)/m).filter(Boolean);
  return jobs.map((job) => ({
    job: job.split(":")[0],
    commands: [...job.matchAll(/^\s+command: (.+)$/gm)].map((m) => m[1]),
  }));
}

test("every command step in both workflows is a rake invocation", () => {
  for (const file of WORKFLOWS) {
    for (const { job, commands: cmds } of commands(file)) {
      for (const cmd of cmds) {
        for (const part of cmd.split("&&")) expect(part.trim(), `${file} ${job}: ${cmd}`).toMatch(/^rake\b/);
        // flox/activate-action wraps the command in single quotes.
        expect(cmd, `${file} ${job}`).not.toContain("'");
      }
    }
  }
});

test("the deploy jobs set up, test, build and smoke test through rake", () => {
  const jobs = Object.fromEntries(commands(WORKFLOWS[0]).map((j) => [j.job, j.commands]));
  expect(jobs.test).toEqual(["rake setup", "rake test"]);
  expect(jobs.build).toEqual(["rake build"]);
  expect(jobs.smoke).toEqual(["rake smoke"]);
});

// Run the traffic step's exact command through bash, with a stand-in rake
// that records its arguments and prints what the real task would.
test("the traffic report step writes each report from its own rake task", () => {
  const [{ commands: cmds }] = commands(WORKFLOWS[1]);
  expect(cmds).toHaveLength(1);
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "traffic-step-")));
  try {
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin);
    fs.mkdirSync(path.join(tmp, "reports"));
    // Files whose names the brackets could glob to, were they unquoted.
    fs.writeFileSync(path.join(tmp, "traffic3"), "");
    fs.writeFileSync(path.join(tmp, "traffic0"), "");
    fs.writeFileSync(
      path.join(bin, "rake"),
      `#!/bin/sh\necho "$*" >> "${tmp}/calls"\necho "report for $*"\n`,
      { mode: 0o755 },
    );
    const r = spawnSync("bash", ["-c", cmds[0]], {
      cwd: tmp,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, DAYS: "30" },
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    expect(fs.readFileSync(path.join(tmp, "calls"), "utf8")).toBe("traffic[30]\ntraffic[30,csv]\nanalytics_report\n");
    expect(fs.readFileSync(path.join(tmp, "reports/traffic-sources.txt"), "utf8")).toBe("report for traffic[30]\n");
    expect(fs.readFileSync(path.join(tmp, "reports/traffic-sources.csv"), "utf8")).toBe("report for traffic[30,csv]\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
