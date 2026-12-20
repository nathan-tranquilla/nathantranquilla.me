// rake ship: the decisions behind shipping. src/scripts/Ship.res does the orchestration.
//
// Shipping tests the exact commit in a throwaway worktree on its own port, pushes that commit to main, then
// waits for the deploy run with that SHA. No dependencies beyond the ReScript runtime: the pre-push hook
// runs it as-is.

// One line of the pre-push hook's stdin.
type update = {
  localRef: string,
  localSha: string,
  remoteRef: string,
  remoteSha: string,
}

type prePushInput = {updates: array<update>, env: dict<string>}
type prePush = {allow: bool, reason: string}

// Pre-push hook: refuse to move main unless rake ship is pushing (SHIP_PUSH=1) or CI is (GITHUB_ACTIONS=true,
// the traffic-report bot).
let prePushDecision = ({updates, env}: prePushInput): prePush => {
  let touchesMain = updates->Array.some(u => u.remoteRef === "refs/heads/main")
  if !touchesMain {
    {allow: true, reason: "does not update main"}
  } else if env->Dict.get("SHIP_PUSH") === Some("1") {
    {allow: true, reason: "rake ship"}
  } else if env->Dict.get("GITHUB_ACTIONS") === Some("true") {
    {allow: true, reason: "CI"}
  } else {
    {
      allow: false,
      reason: "pushing to main goes through `rake ship`. It tests the exact commit in a clean worktree, " ++
      "pushes it, and waits for its deploy.",
    }
  }
}

// The traffic-report bot commits only reports/, which no test or page reads, so a gap of those commits
// cannot change what was tested. Empty is not reports-only: when in doubt, stop.
let isReportsOnly = (files: array<string>) =>
  files->Array.length > 0 && files->Array.every(f => f->String.startsWith("reports/"))

type afterMainMovedInput = {testedSha: string, headSha: string, upstreamFiles: array<string>}
// {action: "stop", reason} or {action: "rebase"}.
type afterMainMoved = {action: string, reason?: string}

// main moved while ship was testing. Only the tested commit may ship: stop if HEAD moved on locally (new,
// untested commits), or if upstream gained anything but reports. Otherwise rebase over the reports gap.
let afterMainMovedDecision = ({testedSha, headSha, upstreamFiles}: afterMainMovedInput): afterMainMoved =>
  if headSha !== testedSha {
    {action: "stop", reason: "commits were made during the test run. Re-run rake ship to test them."}
  } else if !isReportsOnly(upstreamFiles) {
    {
      action: "stop",
      reason: `main moved with more than reports while testing. Re-run rake ship:\n  ${upstreamFiles->Array.join(
          "\n  ",
        )}`,
    }
  } else {
    {action: "rebase"}
  }

// JavaScript truthiness of an env var: unset and "" are both false.
let isSet = (env: dict<string>, name) =>
  switch env->Dict.get(name) {
  | None | Some("") => false
  | Some(_) => true
  }

type testServer = {port: string, reuse: bool}

// The Playwright dev server. rake test sets TEST_PORT (4332; ship 4331), so a run neither reuses nor disturbs
// the dev server on 4321.
let testServer = (env: dict<string>): testServer => {
  port: env->Dict.get("TEST_PORT")->Option.getOr("4321"),
  reuse: !isSet(env, "CI") && !isSet(env, "TEST_PORT"),
}

// The suite in ship's worktree keeps a trace of every failure. A flake on 2026-10-07 could not be diagnosed:
// its error scrolled away, and re-running the failed test in the worktree overwrote test-results/.
// rake test compiles and builds dist/ first, and keeps ship's TEST_PORT.
let \"WORKTREE_TEST" = `rake "test[--trace=retain-on-failure]"`

let testsFailedMessage = (sha, wt) =>
  [
    `tests failed for ${sha}. Nothing pushed.`,
    `  Traces: ${wt}/test-results (open one with: npx playwright show-trace <trace.zip>)`,
    `  Read them before re-running anything in that worktree: a re-run overwrites test-results.`,
  ]->Array.join("\n")
