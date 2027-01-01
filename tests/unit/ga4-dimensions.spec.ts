import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { plan, sent } from "../../src/scripts/Ga4Dimensions.res.mjs";
import { facts } from "../../src/components/ui/LeadFacts.res.mjs";

// Registering GA4 event parameters as custom dimensions (intent 2027-01-01).
// GA4 rejects a report on an unregistered parameter and never backfills.

const ROOT = path.resolve(".");
const event = (...names: string[]) => names.map((parameterName) => ({ parameterName, scope: "EVENT" }));
const numbered = (n: number) => Array.from({ length: n }, (_, i) => `p_${i}`);

test.describe("the plan", () => {
  test("creates only what is missing, in order, once", () => {
    expect(plan(["a", "b", "c", "b"], event("a"))).toEqual({
      existing: ["a"], create: ["b", "c"], invalid: [], total: 3,
    });
  });

  test("a user-scoped dimension neither counts as registered nor takes an event slot", () => {
    const p = plan(["a"], [{ parameterName: "a", scope: "USER" }]);
    expect(p.create).toEqual(["a"]);
    expect(p.total).toBe(1);
  });

  test("names: a letter first, then letters, digits, underscores, at most 40", () => {
    const long = "a".repeat(40);
    expect(plan(["ok_1", long, "1a", "_a", "a-b", "a b", "", long + "a"], []).invalid).toEqual([
      "1a", "_a", "a-b", "a b", "", long + "a",
    ]);
  });
});

// The parameters the site's code sends, read from the code itself.
test.describe("the checked-in list", () => {
  // GA4 reports these without registration; transport_type is a gtag setting.
  const BUILT_IN = ["method", "content_type", "item_id", "transport_type"];

  test("only the known files send events", () => {
    const files = (fs.readdirSync(path.join(ROOT, "src"), { recursive: true }) as string[])
      .filter((f) => /\.(res|ts|tsx|js|mjs|astro|md)$/.test(f) && !f.endsWith(".res.mjs"))
      .filter((f) => /gtag\??\.?\(\s*["']event["']/.test(fs.readFileSync(path.join(ROOT, "src", f), "utf8")));
    // a new sender must be added here and to the scan below
    expect(files.sort()).toEqual(["components/ui/LeadTracking.res", "components/ui/share.ts"]);
  });

  test("holds exactly the custom parameters the code sends", () => {
    const read = (f: string) => fs.readFileSync(path.join(ROOT, "src/components/ui", f), "utf8");
    const lead = read("LeadTracking.res");
    const inSends = [...lead.matchAll(/send\(\s*"\w+",\s*dict\{([^}]*)\}/g)]
      .flatMap((m) => [...m[1].matchAll(/"(\w+)":/g)].map((k) => k[1]));
    const set = [...lead.matchAll(/params->Dict\.set\("(\w+)"/g)].map((m) => m[1]);
    const share = read("share.ts");
    const gtagKeys = share.match(/"event", "share", \{([^}]*)\}/)![1]
      .split(",").map((k) => k.trim()).filter((k) => k && !k.startsWith("..."));
    const extras = [...share.matchAll(/trackShare\([^;]*?\{([^}]*)\}\);/g)]
      .flatMap((m) => [...m[1].matchAll(/(\w+):/g)].map((k) => k[1]));
    // each scan found something, so none of them passes by matching nothing
    expect(inSends).toContain("link_location");
    expect(gtagKeys).toContain("method");
    expect(extras).toContain("quote_version");
    const all = new Set([...inSends, ...set, ...Object.keys(facts({})), ...gtagKeys, ...extras]);
    expect([...sent].sort()).toEqual([...all].filter((k) => !BUILT_IN.includes(k)).sort());
  });
});

test.describe("the script, against a fake Admin API", () => {
  function run(scenario: object, env: Record<string, string> = {}) {
    const tmp = fs.mkdtempSync(path.join(tmpdir(), "ga4-dimensions-"));
    try {
      const log = path.join(tmp, "log");
      fs.writeFileSync(log, "");
      fs.writeFileSync(path.join(tmp, "scenario.json"), JSON.stringify(scenario));
      const r = spawnSync(
        "node",
        ["--import", path.join(ROOT, "tests/helpers/fake-ga4/register.mjs"), path.join(ROOT, "src/scripts/RegisterGa4Dimensions.res.mjs")],
        {
          cwd: tmp, // no .env.local here
          encoding: "utf8",
          env: {
            ...process.env,
            FAKE_GA4_LOG: log,
            FAKE_GA4_SCENARIO: path.join(tmp, "scenario.json"),
            GA4_SERVICE_ACCOUNT_JSON: '{"client_email":"bot@example.com"}',
            GA4_PROPERTY_ID: "42",
            ...env,
          },
        },
      );
      const calls = fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const created = calls.filter((c) => c.request?.method === "POST").map((c) => c.request);
      return { status: r.status, out: r.stdout + r.stderr, calls, created };
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  test("registers every missing parameter, event scoped, and reports the slots", () => {
    const r = run({ dimensions: event("link_location") });
    expect(r.status, r.out).toBe(0);
    expect(r.calls[0].auth.scopes).toEqual(["https://www.googleapis.com/auth/analytics.edit"]);
    expect(r.created.map((c) => c.data.parameterName)).toEqual(sent.filter((n: string) => n !== "link_location"));
    expect(r.created[0]).toEqual({
      url: "https://analyticsadmin.googleapis.com/v1beta/properties/42/customDimensions",
      method: "POST",
      data: { parameterName: "link_text", displayName: "link_text", scope: "EVENT" },
    });
    expect(r.out).toContain("= link_location: already registered");
    expect(r.out).toContain("+ link_text: registered");
    expect(r.out).toContain(`Event dimensions: ${sent.length} of 50`);
  });

  test("works on a property with nothing registered", () => {
    const r = run({});
    expect(r.status, r.out).toBe(0);
    expect(r.created).toHaveLength(sent.length);
  });

  test("a second run creates nothing", () => {
    const r = run({ dimensions: event(...sent) });
    expect(r.status, r.out).toBe(0);
    expect(r.created).toEqual([]);
  });

  test("50 is allowed; past 50 creates nothing and fails", () => {
    expect(run({ dimensions: event(...numbered(50 - sent.length)) }).status).toBe(0);
    const r = run({ dimensions: event(...numbered(51 - sent.length)) });
    expect(r.status).toBe(1);
    expect(r.created).toEqual([]);
    expect(r.out).toContain("51 of 50");
  });

  test("one refused name is logged and fails the run; the others are registered", () => {
    const r = run({ createErrors: { link_text: "nope" } });
    expect(r.status).toBe(1);
    expect(r.out).toContain("! link_text: nope");
    expect(r.created).toHaveLength(sent.length);
    expect(r.out).toContain(`Event dimensions: ${sent.length - 1} of 50`);
  });

  test("no permission to list: says why, and fails", () => {
    const r = run({ listError: "PERMISSION_DENIED" });
    expect(r.status).toBe(1);
    expect(r.out).toContain("PERMISSION_DENIED");
    expect(r.created).toEqual([]);
  });

  test("missing credentials fail the run", () => {
    const r = run({}, { GA4_PROPERTY_ID: "" });
    expect(r.status).toBe(1);
    expect(r.out).toContain("GA4_PROPERTY_ID");
  });
});

test("the workflow is manual and runs the rake task with the repo's secrets", () => {
  const yml = fs.readFileSync(path.join(ROOT, ".github/workflows/ga4-dimensions.yml"), "utf8");
  expect(yml).toMatch(/^on:\n  workflow_dispatch:\n\n/m);
  expect(yml).toContain("command: rake ga4_dimensions");
  expect(yml).toContain("secrets.GA4_SERVICE_ACCOUNT_JSON");
  expect(yml).toContain("secrets.GA4_PROPERTY_ID");
});
