---
name: blog-review
description: Review, critique and edit blog post drafts, preserving the author's voice and applying the house style (no em dashes, short paragraphs, 8th-10th grade reading level). Includes the pre-publish checklist. TRIGGER WHEN: reviewing, evaluating, or editing a blog post draft in `src/pages/blogs/`.
---

# Blog Draft Review

## Voice and Style

- Preserve the author's voice. Only fix what is asked. Do not rewrite sentences to sound "better" unless asked.
- Never use em dashes. Use colons, semicolons, periods, or restructure the sentence instead.
- Target an 8th to 10th grade reading level. Use short, clear sentences. Avoid jargon unless the audience expects it. Prefer common words over fancy ones.
- Avoid paired antithesis constructions ("it's not this, it's that"). Stacked, they are a hallmark of AI writing. Keep one only where the contrast carries the argument; cut any that exist for rhythm, and never write statement, negation, restatement as three beats.
- Do not add emojis.

## Review Process

1. **Critique first, edit second.** When asked to evaluate, give feedback without making changes. Wait for approval before editing.
2. **Fix only what is requested.** If asked to fix typos, fix typos. Do not also restructure paragraphs, add transitions, or "improve" wording.
3. **Flag issues by category:**
   - Typos and grammar
   - Sentence structure (awkward phrasing, run-ons, fragments)
   - Redundancy (same idea said twice)
   - Weak hooks or buried leads
   - Reading level (overly complex language)
   - Dangling references (e.g. "that" or "this" pointing to something removed)
4. **Section-by-section.** Review one section at a time when the post is long. Do not dump all feedback at once.
5. **Second opinion on completion.** When the author considers the draft done (or close to done), use a subagent to get a fresh critique before finalizing. The subagent should read the full post and give honest feedback on structure, hooks, clarity, and whether the post commits to a clear angle. Surface the subagent's feedback to the author for their consideration.

## Writing Conventions

- Capitalize product names correctly (Claude, Claude Code, Claude skills).
- Use colons to introduce lists, "this:" lead-ins, or a phrase that renames what came before, not em dashes. Join two complete, related sentences with a semicolon or a period, never a colon.
- Keep paragraphs short. Three to five sentences max.
- Numbered lists should use consistent parallel structure.
- Code references use backticks (e.g. `.claude/skills/`).
- **One block quote per source.** Never put two block quotes next to each other. When several passages come from the same source, join them in one block quote with `…` on its own line between them (`>`, `> …`, `>`), followed by the one `Source:` line.

## Pre-publish Checklist

Before publishing a blog post in `src/pages/blogs/`, verify the following:

1. **Slug matches title.** The filename (slug) must match the `title` frontmatter, lowercased and hyphenated. For example, a title of "Teach Claude Your Project Once, Benefit Forever" should have the filename `teach-claude-your-project-once-benefit-forever.md`. If they don't match, rename the file to match the title.
2. **Draft frontmatter is removed.** Remove the `draft` field from the frontmatter entirely, or set it to `false`. Do not leave `draft: true`.
3. **Date is set to today.** Update the `date` frontmatter to today's date in `YYYY/MM/DD` format.

## Commit Workflow

- Commit when a section is approved by the author.
- Do not batch multiple sections into one commit unless asked.
- To publish a post: run the pre-publish checklist, commit, and push. That's it.
