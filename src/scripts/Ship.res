// rake ship: test the exact commit in a clean worktree, push it, wait for its deploy.
//
//   rake ship          ship HEAD of main
//   DRY=1 rake ship    run the whole test pass, push nothing
//
// 1. Must be on main. Uncommitted changes are never shipped: only the commit is tested and pushed.
// 2. Fetch; rebase onto origin/main if it moved. Nothing ahead of origin means nothing to ship.
// 3. Check HEAD out into a throwaway detached worktree, install, build, and run the full suite there on
//    TEST_PORT 4331. The working tree and the dev server on 4321 are never read or touched.
// 4. Green: push that commit to main (the pre-push hook lets only SHIP_PUSH=1 through). If main moved
//    meanwhile, rebase only over traffic-report commits (reports/); anything else stops.
// 5. Wait for the "Deploy to GitHub Pages" run for the shipped SHA (never "the latest run") and exit with
//    its result.
open ShipLib

let dry = Node.processEnv->Dict.get("DRY") === Some("1")
let testPort = "4331"
let workflow = "Deploy to GitHub Pages"
let repoRoot = Node.execSync("git rev-parse --show-toplevel", {encoding: "utf8"})->String.trim

let out = (~cwd=repoRoot, cmd) => Node.execSync(cmd, {encoding: "utf8", cwd})->String.trim
let run = (~cwd=?, ~env=?, cmd) => {
  let where = switch cwd {
  | Some(c) if c !== "" && c !== repoRoot => `   (in ${c})`
  | _ => ""
  }
  Console.log(`\n▶ ${cmd}${where}`)
  Node.execSyncNoOutput(cmd, {stdio: "inherit", cwd: cwd->Option.getOr(repoRoot), ?env})
}
let stop = msg => {
  Console.error(`\n✖ ship stopped: ${msg}`)
  Node.exit(1)
}
let sleep = ms => Promise.make((resolve, _) => setTimeout(() => resolve(), ms)->ignore)

// ── 1. Preconditions ─────────────────────────────────────────────────────────────────────────────
if out("git rev-parse --abbrev-ref HEAD") !== "main" {
  stop("not on main (this repo is trunk-based).")
}
if out("git status --porcelain --untracked-files=no") !== "" {
  Console.log(
    "ℹ Uncommitted changes are not shipped. Only the commit is tested and pushed; they stay as they are.",
  )
}

// ── 2. Sync with origin ──────────────────────────────────────────────────────────────────────────
run("git fetch -q origin")
if Node.toNumber(out("git rev-list --count HEAD..origin/main")) > 0. {
  run("git rebase --autostash origin/main")
}
if Node.toNumber(out("git rev-list --count origin/main..HEAD")) === 0. {
  Console.log("\nNothing to ship: main is already at origin/main.")
  Node.exit(0)
}

let sha = out("git rev-parse HEAD")
let short = s => s->String.slice(~start=0, ~end=12)
Console.log(`\nShipping ${short(sha)}:`)
Console.log(out("git log --oneline origin/main..HEAD"))

// ── 3. Test the exact commit in a throwaway worktree ─────────────────────────────────────────────
let wt = Node.joinPath([Node.tmpdir(), `nathantranquilla-ship-${short(sha)}`])
if Node.existsSync(wt) {
  run(`git worktree remove --force ${wt}`)
}
run(`git worktree add --detach ${wt} ${sha}`)
let started = Date.now()
try {
  let env = Dict.copy(Node.processEnv)
  env->Dict.delete("CI")
  env->Dict.set("TEST_PORT", testPort)
  run(~cwd=wt, ~env, "pnpm install --frozen-lockfile")
  run(~cwd=wt, ~env, "pnpm res:build")
  // The sitemap spec asserts on dist/, as in CI.
  run(~cwd=wt, ~env, "pnpm astro build")
  run(~cwd=wt, ~env, \"WORKTREE_TEST")
} catch {
| _ => stop(testsFailedMessage(short(sha), wt))
}
let mins = ((Date.now() -. started) /. 60000.)->Float.toFixed(~digits=1)
Console.log(`\n✔ full suite passed for ${short(sha)} in ${mins} min`)
run(`git worktree remove --force ${wt}`)

if dry {
  Console.log("\nDRY=1: not pushing.")
  Node.exit(0)
}

// ── 4. Push the tested commit ────────────────────────────────────────────────────────────────────
let pushToMain = commit => {
  let env = Dict.copy(Node.processEnv)
  env->Dict.set("SHIP_PUSH", "1")
  try {
    run(~env, `git push origin ${commit}:refs/heads/main`)
    true
  } catch {
  | _ => false
  }
}

let shipped = ref(sha)
if !pushToMain(sha) {
  run("git fetch -q origin")
  let upstreamFiles =
    out(`git diff --name-only $(git merge-base ${sha} origin/main) origin/main`)
    ->String.split("\n")
    ->Array.filter(f => f !== "")
  let d = afterMainMovedDecision({
    testedSha: sha,
    headSha: out("git rev-parse HEAD"),
    upstreamFiles,
  })
  if d.action === "stop" {
    stop(d.reason->Option.getUnsafe)
  }
  run("git rebase --autostash origin/main")
  shipped := out("git rev-parse HEAD")
  Console.log(
    `main moved (reports only: ${upstreamFiles->Array.join(", ")}). Shipping the rebased ${short(
        shipped.contents,
      )}.`,
  )
  if !pushToMain(shipped.contents) {
    stop("main moved again. Re-run rake ship.")
  }
}
let shipped = shipped.contents
Console.log(`\n✔ Pushed ${short(shipped)} to main.`)

// ── 5. Wait for the deploy run for this SHA ──────────────────────────────────────────────────────
let runId = ref("")
let i = ref(0)
while i.contents < 40 && runId.contents === "" {
  runId :=
    out(`gh run list --workflow "${workflow}" --commit ${shipped} --json databaseId -q ".[0].databaseId"`)
  if runId.contents === "" {
    await sleep(3000)
  }
  i := i.contents + 1
}
let runId = runId.contents
if runId === "" {
  stop(
    `no "${workflow}" run appeared for ${short(
        shipped,
      )} within two minutes. Check gh workflow list --all.`,
  )
}

let url = out(`gh run view ${runId} --json url -q .url`)
Console.log(`\nWaiting for deploy ${url}`)
try {
  Node.execSyncNoOutput(`gh run watch ${runId} --exit-status --interval 10`, {cwd: repoRoot, stdio: "ignore"})
} catch {
| _ => stop(`deploy for ${short(shipped)} failed: ${url}`)
}
Console.log(`\n✔ Shipped ${short(shipped)} and deployed. Now check the live site for the change itself.`)
