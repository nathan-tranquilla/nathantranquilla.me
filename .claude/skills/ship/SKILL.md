---
name: ship
description: Ship committed work to the live site. TRIGGER WHEN the user asks to push, ship, deploy or publish anything that moves main. Never run raw `git push` (the pre-push hook blocks it); run `rake ship`.
---

Shipping is **`rake ship`**. Raw `git push` to main is blocked by `.githooks/pre-push` and denied in
Claude's permissions. Pushing to main deploys, so confirm with the user first, as for any push.

## What it does (src/scripts/Ship.res)

1. Requires `main`. **Uncommitted changes are never shipped**: commit first.
2. Fetches and rebases onto `origin/main`. Nothing ahead means nothing to ship.
3. Checks HEAD out into a throwaway detached worktree in `/tmp`, then installs (frozen lockfile) and
   runs `rake "test[--trace=retain-on-failure]"` there on port **4331**; rake test compiles and builds
   `dist/` first. The dev server on 4321 (and a plain `rake test` on 4332) is neither reused nor
   disturbed, so a green run is against this commit, not whatever happens to be running.
4. Green: pushes that exact commit. If main moved meanwhile, it rebases only over traffic-report
   commits (`reports/`); anything else, or commits you made during the run, stops it. Re-run.
5. Red: nothing is pushed; the worktree is kept, with a Playwright trace for every failure in its
   `test-results/`. **Read the traces before re-running anything there**: a re-run overwrites them.
   Open one with `npx playwright show-trace <trace.zip>`, or unzip it and read the error and network.
6. Waits for the "Deploy to GitHub Pages" run **for the shipped SHA** and exits with its result.

`DRY=1 rake ship` runs the test pass without pushing.

## Running it

It takes a few minutes. Never `--no-verify`.

**Run it under Monitor, so the user sees each checkpoint.** The user follows from a phone, where
tool output is not shown; only chat messages are. So run `rake ship` as the Monitor command itself,
with the full log kept to a file and only the checkpoint lines as events:

```
cd <repo> && flox activate -- rake ship 2>&1 | tee <scratchpad>/ship.log \
  | grep --line-buffered -E '^(✔|✖)|^Waiting for deploy|^  [0-9]+ (passed|failed|flaky)|rake aborted'
```

Use `timeout_ms` 1800000. Every event becomes one short chat line in plain words, sent as it lands:
"Tests passed (624, 1.6 min)", "Pushed", "Deploying (run link)", "Live". On "✖" or "failed", say what
stopped it and read `ship.log` for the failing test. Do not wait for the end to report, do not
poll the log, and do not add a separate waiter (a `pgrep -f 'rake ship'` loop matches itself and
never ends). When it is live, verify against the live site: fetch the page and check the thing
that changed, then give the link.

**Then decide on the form smoke test.** After every deploy, follow the `form-smoke` skill: read the
shipped diff, run `rake "smoke[form]"` if the change could affect the consultation form, and send one
line recording the decision either way.
