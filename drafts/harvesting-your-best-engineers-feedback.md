---
layout: ../../layouts/Blog.astro
title: Harvesting Your Best Engineers' Feedback
description: "...and enforcing it going forward."
author: Nathan Tranquilla
date: "2026/10/23"
tags: ["AI", "Coding"]
draft: true
---

Every team has a few engineers whose reviews are worth more than the rest. They catch the subtle
bug, they know why the code is shaped the way it is, and they leave the comment that saves you a
production incident. They also leave the same ten comments over and over again. Use the immutable
factory. You don't need this null check. This needs an integration test. Their time is the
scarcest resource on the team, and a good part of it goes to repeating themselves.

That feedback is institutional knowledge, and right now it's disappearing. Once a PR merges, the
comment that taught someone something is buried in a closed thread. The next contributor makes the
same mistake, and the same senior engineer types the same sentence.

With an AI agent writing a growing share of your code, there's a better option. You can harvest
that feedback, turn it into rules, and have it enforced on every PR that follows. And you don't
have to wait for new reviews to do it. The feedback is already sitting in your repository's history.

## Going Forward: Capture It As You Go

The simple version works like this. You get feedback on a PR, and you add it to the agent's rule
file (`CLAUDE.md`, `AGENTS.md`, or a skill). The next time the agent writes Java, the rule is in
front of it, and hopefully it gets followed. I wrote about this loop in
[Teach Claude Your Project Once, Benefit Forever](/blogs/teach-claude-your-project-once-benefit-forever/).

That's a good habit, but it only covers feedback from here on. Your best engineers have been
reviewing code for years. What about everything they've already said?

## Looking Back: Harvest the History

This is where it gets interesting, because the history is just data. Every inline review comment on
GitHub is available through the API, attributed to the person who wrote it and attached to the file
it was about. So the process is:

1. Pick a reviewer, or an area of the code, and pull their inline comments from the last few dozen
   or few hundred PRs.
2. Have the agent cluster the comments that say the same thing in different words.
3. Keep only what repeats. A one-off comment is an opinion; when a reviewer says the same thing
   in ten different PRs, it's a rule.

To see whether this holds up on a real codebase, I tried it on [Apache Kafka](https://github.com/apache/kafka).
It's popular, it's Java, and it has a strong review culture. I picked one of its most active
reviewers, Chia-Ping Tsai ([@chia7712](https://github.com/chia7712)), a PMC member who reviews
across the whole project. The pull itself is a few lines of `gh`:

```bash
# merged PRs he reviewed
gh api -X GET search/issues \
  -f q='repo:apache/kafka is:pr reviewed-by:chia7712 is:merged' \
  -f per_page=100 --jq '.items[].number' > prs.txt

# his inline comments on each one
while read n; do
  gh api --paginate "repos/apache/kafka/pulls/$n/comments" \
    --jq '.[] | select(.user.login=="chia7712" and .in_reply_to_id==null)'
done < prs.txt > comments.json
```

Across 200 recently merged PRs, 134 had inline comments from him, 303 in all. I had Claude cluster
them, and the themes came out clearly:

| Theme | PRs | Example |
|---|---|---|
| Out-of-scope finding goes to a follow-up ticket, not a wider PR | 22 | "I opened [KAFKA-21270](https://issues.apache.org/jira/browse/KAFKA-21270) to track it, since I believe it is rare :)" |
| Don't add what's already handled | 15 | "the default value is `all`, so we don't need this I think" |
| Use `List.of` / `Map.of` / `Set.of`; return immutable | 10 | "Could we return an immutable version?" |
| Log levels match the path | 7 | "a warning log is a bit too much I think. Maybe INFO is enough" |
| Public changes match the KIP | 6 | "it seems the KIP omitted that part. Please round it out :)" |
| User-visible bugs get a user-level test | 5 | "this bug is visible to users at the consumer level" |
| No new Scala in code being ported to Java | 4 | "it would be great to avoid adding more Scala code" |

What I find striking is that Kafka already has an `AGENTS.md` and a substantial Checkstyle
config, and none of these themes is in either. That's the gap. The project's agent instructions
cover how to build and test, while the knowledge that actually shows up in review lives only in
one person's head and a few hundred closed threads.

## Sort What You Harvest

Not everything you harvest should be handled the same way. I sort it into three bins.

**Hard rules go into the linter.** If a rule can be checked mechanically, don't leave it to the
agent's memory. Put it in Checkstyle, ESLint, or whatever your stack uses, so it's enforced on
every build for every contributor, human or AI.

**Soft rules go into the agent's rule file.** These are judgment calls with a clear default.
"Don't log an expected path at WARN" can't be linted, but an agent can follow it, and so can a new
hire reading the same file.

**Taste stays with humans.** Whether a change is worth making at all, or whether a design is
right, isn't a rule. Leave it to review.

In the Kafka harvest, the immutable-collections theme is the one that belongs in the hard bin, and
it shows why the bins matter. Kafka has been migrating from `Collections.singletonList` and friends
to the Java 9 factories module by module. On trunk today there are about 3,400 of the old calls,
but 3,353 of them are in just two modules, `clients` and `streams`. Everywhere else, the migration
is essentially done, and the only thing stopping the old calls from creeping back in is a reviewer
noticing.

So the rule doesn't need to wait for the whole codebase to be clean. A Checkstyle ban scoped to the
finished modules works as a ratchet. It enforces the rule going forward without a big-bang rewrite,
and each remaining module joins once it's migrated. Kafka already uses the same mechanism to ban
`System.exit`:

```xml
<module name="Regexp">
  <property name="id" value="preferImmutableFactories"/>
  <property name="format" value="Collections\.(emptyList|emptySet|emptyMap|singletonList|singleton)\("/>
  <property name="illegalPattern" value="true"/>
  <property name="ignoreComments" value="true"/>
  <property name="message" value="Use List.of(), Set.of() or Map.of() instead."/>
</module>
```

There's a detail here that explains why a human kept catching this rather than a tool. The handful
of old calls left in the "finished" modules weren't oversights. Almost all of them pass `null`,
like `Collections.singletonList(null)` in a test of null handling, and `List.of` rejects nulls.
A blind find-and-replace would break those tests. A good rule needs an escape hatch for them, which
in Kafka is a per-file entry in `suppressions.xml`.

<!-- TODO: link the fork PR once it's verified and opened. -->

The rest of the themes are soft rules, and they go into `AGENTS.md` as a short "review conventions"
section, one line per theme. For example: "If you notice an unrelated problem, mention it and
suggest a follow-up Jira rather than widening the PR."

## The Payoff

Your best engineers stop repeating themselves. The comments they've made five times get made by the
linter or headed off by the agent, and their review time goes to the things only they can judge:
design, correctness, and whether the change should exist at all.

The agent also improves with every review. Each new recurring comment is a candidate rule, and
harvesting the history gives you a head start of years instead of starting from zero.

And new contributors, human or AI, get the rules on day one instead of learning them one rejected
PR at a time.

## Where It Falls Short

**An agent rule is a suggestion; a lint rule is a guarantee.** The agent will _usually_ follow what's
in its rule file, but nothing makes it. That gap is the argument for promoting every rule you can
into a linter. I made the same case in
[Start with programmatic enforcement](/blogs/taking-responsibility-for-your-ai-generated-code/#start-with-programmatic-enforcement).

**Rule files bloat.** If every comment becomes a rule, the file turns into noise and the agent
follows none of it well. Keep only what repeats, and prune rules that stop applying.

**Credit the people the rules came from.** This is their expertise. Say so in the rule file, the
PR, or the commit message.

**It supports review; it doesn't replace it.** Harvesting the repeated comments is meant to free
your best reviewers for the comments that only they can make.
