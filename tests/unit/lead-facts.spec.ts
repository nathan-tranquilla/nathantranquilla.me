import { test, expect } from "@playwright/test";
import { facts } from "../../src/components/ui/LeadFacts.res.mjs";

// Lead tracking (intent approved 2027-01-01), Accept (5): nothing typed is
// ever sent to GA. form_complete and form_abandon carry only these facts
// about the consultation form: which fields were filled (yes/no), the work
// type (a fixed list), the email type (personal or work, the domain never
// sent) and a message length bucket.

const empty = {
  name: "", email: "", message: "", company: "", work_type: "", timeline: "", budget: "", source: "",
};

test("an untouched form is all no and none", () => {
  expect(facts(empty)).toEqual({
    name_filled: "no",
    email_filled: "no",
    company_filled: "no",
    timeline_filled: "no",
    budget_filled: "no",
    source_filled: "no",
    work_type: "none",
    email_type: "none",
    message_length: "0",
  });
});

test("a filled form says yes, with the work type and a work email", () => {
  expect(
    facts({
      name: "Jane", email: "jane@acme.io", message: "Help", company: "Acme",
      work_type: "AI", timeline: "soon", budget: "$5k", source: "blog",
    })
  ).toEqual({
    name_filled: "yes",
    email_filled: "yes",
    company_filled: "yes",
    timeline_filled: "yes",
    budget_filled: "yes",
    source_filled: "yes",
    work_type: "AI",
    email_type: "work",
    message_length: "1-49",
  });
});

test("whitespace alone is not filled", () => {
  const f = facts({ ...empty, name: "   ", company: "\n", message: "  " });
  expect(f.name_filled).toBe("no");
  expect(f.company_filled).toBe("no");
  expect(f.message_length).toBe("0");
});

test("work type is one of the fixed list, anything else is none", () => {
  for (const w of ["Web development", "AI", "Not sure"]) expect(facts({ ...empty, work_type: w }).work_type).toBe(w);
  expect(facts({ ...empty, work_type: "something typed in devtools" }).work_type).toBe("none");
});

test("free providers are personal, whatever the case", () => {
  for (const d of [
    "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com",
    "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me", "gmx.com",
    "gmx.net", "mail.com", "zoho.com", "yandex.com",
  ]) {
    expect(facts({ ...empty, email: `someone@${d}` }).email_type, d).toBe("personal");
  }
  expect(facts({ ...empty, email: " Someone@GMail.COM " }).email_type).toBe("personal");
});

test("any other domain is work; a half-typed address with no domain is none", () => {
  expect(facts({ ...empty, email: "a@nathantranquilla.me" }).email_type).toBe("work");
  expect(facts({ ...empty, email: "jane" }).email_type).toBe("none");
  expect(facts({ ...empty, email: "jane@" }).email_type).toBe("none");
  expect(facts({ ...empty, email: "jane" }).email_filled).toBe("yes");
});

test("message length falls into buckets", () => {
  const len = (n: number) => facts({ ...empty, message: "x".repeat(n) }).message_length;
  expect([len(0), len(1), len(49), len(50), len(199), len(200), len(5000)]).toEqual([
    "0", "1-49", "1-49", "50-199", "50-199", "200+", "200+",
  ]);
});

test("missing fields count as empty", () => {
  expect(facts({})).toEqual(facts(empty));
});

test("nothing typed, and not the email domain, appears anywhere in the output", () => {
  const typed = {
    name: "Zebulon Quixotic",
    email: "zebulon@quixotic-widgets.example",
    message: "Please rebuild the Quixotic storefront before spring.",
    company: "Quixotic Widgets Ltd",
    work_type: "Web development",
    timeline: "Before the thaw",
    budget: "Seventeen thousand",
    source: "A podcast about llamas",
  };
  const out = JSON.stringify(facts(typed));
  for (const [field, value] of Object.entries(typed)) {
    if (field === "work_type") continue; // a fixed list, reported by design
    expect(out, field).not.toContain(value);
  }
  for (const fragment of ["Zebulon", "zebulon", "Quixotic", "quixotic", "quixotic-widgets.example", "example", "llamas", "Seventeen", "thaw"]) {
    expect(out.toLowerCase()).not.toContain(fragment.toLowerCase());
  }
});
