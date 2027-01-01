# nathantranquilla.me

Personal site: essays on software, theology, and books. Astro + Tailwind v4, with a
little ReScript. Deployed to GitHub Pages.

---

## Working agreement

Two rules govern work here. Both are defaults, not suggestions, and both are opted
out of verbally and explicitly in the request itself.

### 1. Test-driven

**Write the failing test first. Every time, unless told otherwise in that message.**

- **Red before green.** The test must fail for the intended reason before the
  implementation exists. If a test was written after the code, break the code and
  watch it fail before trusting it. A test that is green on its first run has proven
  nothing.
- **No size exemption.** "Too small to test" is how this rule dies. A one-line
  helper gets a test.
- **Opt out is verbal and explicit**: "no test", "spike this", "just explore". The
  absence of the word *test* in a request is not an opt-out.
- **Exempt by nature:** one-off analysis scripts, read-only queries, throwaway
  exploration, and pure content or copy edits.

**When a test passes on its first run, suspect it.** Assertions scoped to rendered
output are the usual culprit: a selector that reaches into a neighbouring component,
or a check that would still hold with the feature deleted. Confirm it discriminates
before moving on. Flipping one constant is usually enough.

This applies to styling and configuration too, not just logic. A rewritten component
with a new prop is code. So is a design token change that can silently produce an
invisible button or a font that quietly falls back.

### 2. Intent-driven

**Capture Intent first, and gate it, before writing anything.** See
the user-level `intent-driven-development` skill (`~/.claude/skills/`) for the full method. In short:

```
Intent (gate) → Plan (gate) → [ Tasks → Tests(red) → Code(green) ] → Verify against Intent
```

Intent is the durable, authoritative artifact. Plan and tasks are disposable
scaffolding. Tests and code are projections of the Intent.

> **When anything is wrong or changes, edit the highest-level artifact that's wrong
> and regenerate downstream. Never let the code quietly become the real spec.**

- **Six lines, stated back for red-penning before any code**: Goal, Why, Accept,
  Non-goals, Open. That gate costs six lines and prevents a built-and-rejected
  feature.
- **Each `Accept` line becomes a test.** This is where the two rules meet: the tests
  are the executable form of the acceptance criteria, written red first.
- **When the user changes their mind, edit the Intent, not just the code.** The diff
  to the Intent is the record of why it changed, which is otherwise invisible.
- **Shipped intent goes in the commit body.** Commit messages travel with the repo;
  chat logs and `/docs` do not.
- **Skip it for decision-free changes** — renames, dead code, obvious bugs.

### 3. ReScript for new code

**Write new code in ReScript**, not JavaScript or TypeScript, whenever it can be.
A `.res` file under `src/` compiles in place to `.res.mjs` (gitignored); `rake dev`,
`rake test`, `rake build` and the report tasks compile first (`rake compile` on its
own), but a dev server already running only sees a change after `rake compile`.
Bind Node APIs in `src/scripts/Node.res`.

- **Exceptions:** Playwright specs stay TypeScript, and `.astro` components keep
  their frontmatter in TypeScript.
- **Existing JavaScript** (the rehype plugins) is not rewritten as a
  side effect. Converting it is its own change, and is asked for first.

---

## Gotchas

Things that have already cost time. None are obvious from the code.

**Drafts are not private.** `draft: true` keeps a post out of the `/blogs` listing
and off the homepage, but the file is still a route. Astro generates the page and
the sitemap lists it. Merging a draft to `main` publishes a live, crawlable page.

Unfinished posts therefore live in `/drafts` at the repo root, which is tracked but
is not a route, so a draft can be versioned without being published. Publishing means
moving the file into `src/pages/blogs/`, where its relative `layout:` path resolves.
The repo is public, so a committed draft is readable by anyone browsing GitHub; it is
simply not served on the site or indexed. Anything you would not want read at all
stays untracked.

**Never hardcode root paths for assets under `src/`.** They are hashed into
`/_astro/`, so `https://nathantranquilla.me/logo.png` 404s. Import the asset and
build the URL from its `.src`. Three URLs in the JSON-LD shipped broken this way,
and the specs passed because they only checked the fields were *defined*. Assert
that URLs resolve, not that they exist.

**Rake is the only way in.** `package.json` has no scripts. `rake setup` makes a
fresh clone fully working (dependencies, ReScript, browser, push guard); every task
builds what it needs first and skips what is up to date. A Claude Code hook
(`src/scripts/RakeOnly.res`) stops direct `pnpm exec playwright`, `astro`,
`rescript` or `node src/scripts/...` and names the task. One spec, or Playwright
flags: `rake "test[tests/unit/x.spec.ts,--update-snapshots]"`.

**GA4 runs locally.** `rake traffic`, `rake analytics_report` and
`rake ga4_dimensions` read the key from `.env.local` (gitignored), so run them here
rather than through a workflow. `analytics_report` rewrites the tracked
`reports/analytics.json`; the daily Traffic report workflow commits its own copy, so
restore yours unless you mean to commit it. Never print `.env.local`.

**Test ports.** `rake test` runs on 4332 (`TEST_PORT` overrides; `rake ship` uses
4331) and never reuses a server, so it cannot run against `rake dev` on 4321 or
another project there. If something already holds 4332 the run fails to start:
check the port.

**The dev server goes stale.** Editing `src/layouts/Main.astro` under a running
server can produce "Unable to render Layout because it is undefined" on unrelated
pages. Restart before believing it. A clean `rake build` is the tiebreaker.

**`/docs` is gitignored.** Working notes and post outlines live there, local-only,
with no backup. New files there are not tracked and will not survive a fresh clone.
One exception, `docs/blog-backlog.md`, is tracked because it predates the ignore
rule, so the folder looks half-versioned. `git check-ignore docs` returns nothing
for the directory itself; check a file inside it instead.

**Scheduled workflows get disabled.** GitHub auto-disables the deploy workflow after
about 60 days of repository inactivity. If nothing has deployed in a while, check
`gh workflow list --all` before debugging the build.

---

## Deploys

- **Trunk-based. Commit to `main`.** No feature branches and no PRs unless
  explicitly asked for.
- **Ship with `rake ship`, never `git push`.** It tests the exact commit in a
  throwaway worktree on port 4331, pushes it, and waits for the deploy run for that
  SHA. Raw `git push` to main is blocked by `.githooks/pre-push` (installed by any
  `rake` task) and denied in Claude's permissions. See the `ship` skill.
- **Pushing to `main` deploys.** The workflow triggers on push to `main`, a daily
  6am cron, and manual dispatch. Confirm before shipping anything outward-facing.
- **Match the deploy run by SHA, not by "latest".** Querying for the most recent run
  immediately after a push returns the *previous* commit's run, which is already
  green, and reports a success that has nothing to do with the change just pushed.
  `rake ship` does this for you.
- **Verify against the live site, not the workflow status.** Fetch the page and
  check the thing that was supposed to change.
- **The repo is public.** Anything committed is published, including notes.

---

## Design

Named direction: **Swiss Editorial**. Structure from Works in Progress, palette
measured from Asterisk, logo treatment after Stripe Press.

- **Type**, all self-hosted via `@fontsource`. Literata for display, Source Serif 4
  for reading, IBM Plex Mono for navigation, dates, bylines and labels.
- **The mark** is "Joined": three parallel lines draw the N, and its last stroke
  rises into the T's crossbar. It is one colour and takes the text colour around it.
  The paths live in `src/assets/nt-mark.ts`, and the header logo and every favicon
  are drawn from them. After changing it, run `rake favicons` to
  regenerate the PNGs.
- **Palette.** Paper `#faf8f0`, yellow field `#f0eca8` used as one band rather than
  a ground, ink navy `#12233a` for surfaces, `#1a6fa8` for links, `#15161a` for
  hairline rules.
- **Square corners, no shadows.** Tailwind's `--radius-*` and `--shadow-*` scales
  are zeroed in `@theme`, so every `rounded-*` and `shadow-*` utility in the markup
  is deliberately inert. Change it in one place, not per component. `rounded-full`
  is not themeable in v4 and is handled by hand.
- **Mono for chrome, serif for content.** That pairing is the most distinctive thing
  about the design. Keep it.
- **Inventory the UI library before building UI.** Before adding or changing any
  markup under `src/` (pages, layouts, components, or HTML inside posts), list
  `src/components/ui/` and state which components apply. Reuse one if it fits;
  if nothing fits, add the new control to the library rather than hand-styling it
  in place. Five hand-rolled buttons drifted apart and two went unreadable in dark
  mode before the library existed. Run `rake dev` and open `/ui` to see every
  component and variant.
- **Buttons on dark surfaces use `variant="inverse"`.** The default navy button is
  invisible on the navy footer.
