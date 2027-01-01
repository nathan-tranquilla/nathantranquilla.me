---
name: form-smoke
description: Decide, after every ship, whether the change could affect the consultation form, and if so submit the live form once with `rake "smoke[form]"`. TRIGGER WHEN a `rake ship` has just deployed (the ship skill hands off here), or the user asks whether the form still works.
---

# Form smoke

The consultation form (`/consultation`) is the site's only source of leads. Tests check our side of
it with Formspree's captured replies; only a live submission proves the deployed form still reaches
Formspree. That submission lands in Nathan's inbox as "TEST, ignore (post-deploy smoke)", so it runs
when a ship could have affected the form, not on every ship.

This workflow is AI-driven: nobody runs it by hand. The decision is yours, made the same way every
time, by the steps below. **When unsure, run it.** A wrong run costs one test email; a wrong skip
costs leads that never arrive.

## 1. Read what shipped

After the ship prints `✔ Shipped <sha> and deployed`, read exactly the commits it pushed:

```
git diff --stat <origin/main before the ship>..<shipped sha>
git diff <before>..<sha>
```

The "before" SHA is the commit the ship rebased onto (the previous deploy). Read the diff itself,
not only the file names.

## 2. Always run: any of these changed

- `src/pages/consultation.astro` (the form, its action, the thank-you Callout)
- `src/components/ui/LeadTracking.res` or `src/components/ui/LeadFacts.res` (background submit,
  events, field facts)
- `src/layouts/Main.astro` (loads the tracking script on every page)
- `src/components/ui/Button.astro` (renders the Submit button), `src/components/ui/Callout.astro`,
  `src/components/Container.astro`
- `tests/fixtures/formspree/`, `tests/helpers/formspree.ts`, `tests/smoke/consultation.spec.ts`
- any added or removed line containing `formspree.io`
- `package.json`, `pnpm-lock.yaml`, `astro.config.mjs`, `rescript.json`, or anything else that
  changes how every page is built
- the global stylesheet, when the change touches form, input, button or `[hidden]` rules

## 3. Otherwise, ask these questions of the diff

Run if the answer to any is yes, or maybe:

1. Could it change what the form renders: its fields, names, `required`, or the Submit button?
2. Could it change which scripts load on `/consultation`, or stop one from running?
3. Could it change where the form posts, or how the response is read?
4. Could it hide or cover the form, or break the page's layout on a phone?

## 4. Examples

| Change | Decision |
|---|---|
| Edits under `drafts/` or a post in `src/pages/blogs/` | Skip |
| `reports/*.json` from the traffic workflow | Skip |
| A new UI library component nothing on `/consultation` uses | Skip |
| A header nav tweak | Ask the questions; usually skip |
| `Button.astro` restyled | Run |
| Astro or any dependency upgraded | Run |
| A rehype plugin change (posts only) | Skip |

## 5. Run it

```
cd /home/nathantranquilla/git/nathantranquilla.me && flox activate -- rake "smoke[form]"
```

It blocks Google Analytics during the run, so no test lead reaches the analytics. It expects
Formspree to accept the submission (200, `ok: true`) and the thank-you Callout to appear.

If it fails, the deploy is live and the form may be broken: say so at once, in plain words, read the
Playwright output and trace, and fix forward. Do not retry blindly; each retry is another email.

## 6. Record the decision: one line, every ship

Always send one chat line, whichever way it goes, so every decision is visible on the phone:

- `✔ Form smoke: ran, passed (Button.astro changed)`
- `✖ Form smoke: ran, FAILED (form did not reach Formspree); the live form may be broken`
- `✔ Form smoke: skipped (only drafts/ changed)`

Name the file or reason that decided it. Never skip silently.
