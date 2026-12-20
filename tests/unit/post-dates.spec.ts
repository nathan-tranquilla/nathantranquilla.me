import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
// Compiled from src/utils/PostDates.res (rake test compiles it first).
import * as PostDates from "../../src/utils/PostDates.res.mjs";

// Intent (2026-12-20): a post's published and updated dates come from git
// history, never typed by hand. "Updated" moves only when what a reader sees
// changes: the title or the markdown body. Whitespace is collapsed, so
// reflowing text doesn't count; other frontmatter doesn't count at all.

const post = ({
  title = "A Post",
  tags = '["ReScript"]',
  description = "About things.",
  body = "Some words here.\n\nA [link](https://example.com/a).\n",
  extra = "",
} = {}) =>
  `---\nlayout: ../../layouts/Blog.astro\ntitle: "${title}"\ndescription: "${description}"\ntags: ${tags}\n${extra}---\n\n${body}`;

test.describe("PostDates.fingerprint", () => {
  const base = PostDates.fingerprint(post());

  test("is a SHA-256 hex digest", () => {
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });

  test("changes when a word in the body changes", () => {
    expect(PostDates.fingerprint(post({ body: "Some other words here.\n\nA [link](https://example.com/a).\n" }))).not.toBe(base);
  });

  test("changes when a link URL changes", () => {
    expect(PostDates.fingerprint(post({ body: "Some words here.\n\nA [link](https://example.com/b).\n" }))).not.toBe(base);
  });

  test("changes when the title changes", () => {
    expect(PostDates.fingerprint(post({ title: "A Better Post" }))).not.toBe(base);
  });

  test("ignores reflowed text and whitespace", () => {
    expect(PostDates.fingerprint(post({ body: "Some words\nhere.\n\n\nA   [link](https://example.com/a).   \n\n" }))).toBe(base);
  });

  // Revised Accept 2 (2026-12-20): only the reader's words and the link
  // addresses count. Markdown and HTML formatting doesn't.
  const words = (body: string) => PostDates.fingerprint(post({ body }));
  const prose = "## Why it matters\n\nSome **bold** words and a [link](https://example.com/a).\n\n- one item\n\n> a quote\n";

  test("ignores heading levels", () => {
    expect(words(prose.replace("## Why", "### Why"))).toBe(words(prose));
  });

  test("ignores emphasis, list and blockquote markers", () => {
    expect(words(prose.replace("**bold**", "_bold_"))).toBe(words(prose));
    expect(words(prose.replace("**bold**", "bold"))).toBe(words(prose));
    expect(words(prose.replace("- one item", "* one item").replace("> a quote", "a quote"))).toBe(words(prose));
  });

  test("ignores HTML tags and attributes other than link hrefs", () => {
    const plain = '<p>Book a call <a href="/consultation">today</a>.</p>\n';
    const button = '<p>Book a call <a href="/consultation" data-ui="button" data-variant="primary" class="btn">today</a>.</p>\n';
    const wrapped = '<div data-ui="callout"><p>Book a call <a href="/consultation">today</a>.</p></div>\n';
    expect(words(button)).toBe(words(plain));
    expect(words(wrapped)).toBe(words(plain));
  });

  test("still counts a changed word or href inside HTML", () => {
    const plain = '<p>Book a call <a href="/consultation">today</a>.</p>\n';
    expect(words(plain.replace("today", "now"))).not.toBe(words(plain));
    expect(words(plain.replace("/consultation", "/contact"))).not.toBe(words(plain));
  });

  test("ignores an image's address (not a link), but counts its alt text", () => {
    const img = "![A chart of build times](/images/chart.png)\n";
    expect(words(img.replace("chart.png", "chart.webp"))).toBe(words(img));
    expect(words(img.replace("A chart", "A graph"))).not.toBe(words(img));
  });

  test("still counts a changed word or markdown link URL", () => {
    expect(words(prose.replace("Some", "Many"))).not.toBe(words(prose));
    expect(words(prose.replace("https://example.com/a", "https://example.com/b"))).not.toBe(words(prose));
  });

  test("ignores tags, description, layout and flags", () => {
    expect(
      PostDates.fingerprint(
        post({ tags: '["ReScript", "TypeScript"]', description: "Something else.", extra: "hash: abc123\nfaqFlag: true\n" }),
      ),
    ).toBe(base);
    expect(PostDates.fingerprint(post().replace("../../layouts/Blog.astro", "../../layouts/Other.astro"))).toBe(base);
  });
});

// A tiny repo built inside the test, with commit dates set by hand. Each
// date carries a -05:00 offset late in the evening, when it is already the
// next day in UTC: the committer's own calendar date is the one that counts
// (Accept 7), whatever the build machine's time zone.
test.describe("PostDates.forPost: dates from git history", () => {
  // One repo, built up commit by commit: the tests share it, so run in order.
  test.describe.configure({ mode: "serial" });
  let root: string;
  const TODAY = "2026/12/31";
  const git = (date: string | null, ...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "T",
        GIT_AUTHOR_EMAIL: "t@example.com",
        GIT_COMMITTER_NAME: "T",
        GIT_COMMITTER_EMAIL: "t@example.com",
        ...(date ? { GIT_AUTHOR_DATE: `${date}T23:30:00-05:00`, GIT_COMMITTER_DATE: `${date}T23:30:00-05:00` } : {}),
      },
    });
  const write = (rel: string, src: string) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), src);
  };
  const commit = (date: string, msg: string) => {
    git(null, "add", "-A");
    git(date, "commit", "-q", "-m", msg);
  };
  const OLD = "src/pages/blogs/old-name.md";
  const NEW = "src/pages/blogs/new-name.md";

  test.beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "post-dates-"));
    git(null, "init", "-q", "-b", "main");
    write("README.md", "repo\n");
    commit("2025-12-01", "init");
    // Committed while still a draft: not published yet.
    write(OLD, post({ extra: "draft: true\n" }));
    commit("2026-01-01", "draft");
    // The draft flag comes off: this is the publish date.
    write(OLD, post());
    commit("2026-01-05", "publish");
    // Only tags change: readers see nothing new.
    write(OLD, post({ tags: '["ReScript", "Theology"]' }));
    commit("2026-01-10", "retag");
    // Renamed, content untouched.
    git(null, "mv", OLD, NEW);
    commit("2026-01-15", "rename");
  });

  test.afterAll(() => rmSync(root, { recursive: true, force: true }));

  test("published skips draft commits, survives a rename; a tag-only change doesn't count as updated", () => {
    expect(PostDates.forPost(root, NEW, TODAY)).toEqual({ published: "2026/01/05", updated: "2026/01/05" });
  });

  test("a body change moves updated; a later reflow doesn't; an uncommitted change counts as today", () => {
    write(NEW, post({ tags: '["ReScript", "Theology"]', body: "Some new words here.\n\nA [link](https://example.com/a).\n" }));
    commit("2026-01-20", "reword");
    expect(PostDates.forPost(root, NEW, TODAY)).toEqual({ published: "2026/01/05", updated: "2026/01/20" });

    write(NEW, post({ tags: '["ReScript", "Theology"]', body: "Some new words\nhere.\n\nA [link](https://example.com/a).\n" }));
    commit("2026-01-25", "reflow");
    expect(PostDates.forPost(root, NEW, TODAY)).toEqual({ published: "2026/01/05", updated: "2026/01/20" });

    write(NEW, post({ tags: '["ReScript", "Theology"]', body: "Changed, not yet committed.\n" }));
    expect(PostDates.forPost(root, NEW, TODAY)).toEqual({ published: "2026/01/05", updated: TODAY });
    git(null, "checkout", "--", NEW);
    expect(PostDates.forPost(root, NEW, TODAY)).toEqual({ published: "2026/01/05", updated: "2026/01/20" });
  });

  test("a live post that was never committed is published today", () => {
    write("src/pages/blogs/brand-new.md", post());
    expect(PostDates.forPost(root, "src/pages/blogs/brand-new.md", TODAY)).toEqual({ published: TODAY, updated: TODAY });
  });
});

test("PostDates.today is the build machine's local date, as YYYY/MM/DD", () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  expect(PostDates.today()).toBe(`${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`);
});

test("PostDates.forFile finds the repo from an absolute path, from any working directory", () => {
  const root = process.cwd();
  const file = path.join(root, "src/pages/blogs/the-eucharist-six-questions-with-patristic-sources.md");
  const here = process.cwd();
  process.chdir(tmpdir());
  try {
    expect(PostDates.forFile(file)).toEqual(
      PostDates.forPost(root, "src/pages/blogs/the-eucharist-six-questions-with-patristic-sources.md", PostDates.today()),
    );
  } finally {
    process.chdir(here);
  }
});

// A shallow clone has one commit, which would date every post today. Every
// CI job that builds the site must check out the full history.
test("every deploy job that builds the site checks out full git history", () => {
  const yml = readFileSync(".github/workflows/deploy.yml", "utf8");
  const jobs = yml.split(/^jobs:\n/m)[1].split(/^  (?=[a-z][\w-]*:\n)/m).filter(Boolean);
  // rake test builds dist/ for the suite; rake build is the deploy build.
  const building = jobs.filter((job) => /command: rake (build|test)\b/.test(job));
  expect(building.map((job) => job.split(":")[0])).toEqual(["test", "build"]);
  for (const job of building) {
    expect(job, job.split(":")[0]).toMatch(/uses: actions\/checkout@v\d+\n\s+with:\n\s+fetch-depth: 0\n/);
  }
});
