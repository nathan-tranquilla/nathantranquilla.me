// Lead tracking: what GA may learn about a consultation form. Nothing typed
// is ever sent, only these facts, on form_complete and form_abandon:
//
//   <field>_filled   "yes" | "no"   name, email, company, timeline, budget, source
//   work_type        the select's value if it is one of the fixed list, else "none"
//   email_type       "personal" (a free provider) | "work" | "none" (no domain yet)
//   message_length   "0" | "1-49" | "50-199" | "200+"
//
// The email domain is only compared against the list, never returned.

let workTypes = ["Web development", "AI", "Not sure"]

let freeProviders = [
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "gmx.com",
  "gmx.net",
  "mail.com",
  "zoho.com",
  "yandex.com",
]

let value = (values, key) => values->Dict.get(key)->Option.getOr("")->String.trim

let filled = (values, key) => value(values, key) == "" ? "no" : "yes"

let emailType = email =>
  switch email->String.lastIndexOf("@") {
  | -1 => "none"
  | at =>
    switch email->String.slice(~start=at + 1, ~end=String.length(email))->String.toLowerCase {
    | "" => "none"
    | domain => freeProviders->Array.includes(domain) ? "personal" : "work"
    }
  }

let lengthBucket = n =>
  if n == 0 {
    "0"
  } else if n < 50 {
    "1-49"
  } else if n < 200 {
    "50-199"
  } else {
    "200+"
  }

let facts = (values: dict<string>): dict<string> => {
  let workType = value(values, "work_type")
  dict{
    "name_filled": filled(values, "name"),
    "email_filled": filled(values, "email"),
    "company_filled": filled(values, "company"),
    "timeline_filled": filled(values, "timeline"),
    "budget_filled": filled(values, "budget"),
    "source_filled": filled(values, "source"),
    "work_type": workTypes->Array.includes(workType) ? workType : "none",
    "email_type": emailType(value(values, "email")),
    "message_length": lengthBucket(value(values, "message")->String.length),
  }
}
