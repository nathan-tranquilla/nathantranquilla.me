// Body of the fake `git`, `gh`, `pnpm` and `rake` that script-parity.spec.ts puts first
// on PATH. Nothing real runs: each call is appended to $FAKE_LOG (args, cwd and
// the env vars ship cares about) and answered from $FAKE_SCENARIO.
//
// The scenario's `answers` map "bin arg arg ..." to an answer, or to a list of
// answers used in turn (the last one repeats). An answer is a string (stdout) or
// { stdout, exit, mkdir, rmdir }, the last two standing in for side effects such
// as `git worktree add` creating its directory. Anything unlisted succeeds
// silently. "<TMP>" in a key or answer stands for $FAKE_ROOT, the run's temp
// dir, so recordings hold no machine paths.
import fs from "node:fs";

const [bin, ...args] = process.argv.slice(2);
const { FAKE_LOG, FAKE_SCENARIO, FAKE_ROOT } = process.env;
const norm = (s) => s.split(FAKE_ROOT).join("<TMP>");
const denorm = (s) => s.split("<TMP>").join(FAKE_ROOT);

const key = norm([bin, ...args].join(" "));
const prior = fs.existsSync(FAKE_LOG)
  ? fs.readFileSync(FAKE_LOG, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
const env = {};
for (const name of ["CI", "TEST_PORT", "SHIP_PUSH"]) if (name in process.env) env[name] = process.env[name];
fs.appendFileSync(FAKE_LOG, JSON.stringify({ key, args: [bin, ...args].map(norm), cwd: norm(process.cwd()), env }) + "\n");

const { answers = {} } = JSON.parse(fs.readFileSync(FAKE_SCENARIO, "utf8"));
let answer = answers[key] ?? "";
if (Array.isArray(answer)) {
  const n = prior.filter((c) => c.key === key).length;
  answer = answer[Math.min(n, answer.length - 1)];
}
if (typeof answer === "string") answer = { stdout: answer };
if (answer.mkdir) fs.mkdirSync(denorm(answer.mkdir), { recursive: true });
if (answer.rmdir) fs.rmSync(denorm(answer.rmdir), { recursive: true, force: true });
if (answer.stdout) process.stdout.write(denorm(answer.stdout) + "\n");
process.exit(answer.exit ?? 0);
