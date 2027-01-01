// Which GA4 event parameters are registered as custom dimensions, and what a
// run has to create. Used by RegisterGa4Dimensions.res (rake ga4_dimensions).

// Every custom parameter the site sends. GA4 reports none of them until it is
// registered, and never backfills, so a new one is added here with the code
// that sends it: tests/unit/ga4-dimensions.spec.ts compares this to the code.
let sent = [
  // work_with_me (LeadTracking.res)
  "link_location",
  "link_text",
  // form_complete and form_abandon (LeadFacts.res)
  "name_filled",
  "email_filled",
  "company_filled",
  "timeline_filled",
  "budget_filled",
  "source_filled",
  "work_type",
  "email_type",
  "message_length",
  // share, for a quote (share.ts)
  "quote_version",
]

// A standard property's limit on event-scoped dimensions.
let maxEvent = 50

// A dimension as the Admin API lists it.
type registered = {parameterName: string, scope: string}

// total: the event-scoped dimensions there will be once `create` is done.
type plan = {existing: array<string>, create: array<string>, invalid: array<string>, total: int}

let isValid = name => /^[A-Za-z][A-Za-z0-9_]{0,39}$/->RegExp.test(name)

let plan = (wanted: array<string>, registered: array<registered>): plan => {
  let events = registered->Array.filter(d => d.scope == "EVENT")->Array.map(d => d.parameterName)
  let (valid, invalid) = {
    let unique = wanted->Set.fromArray->Set.values->Array.fromIterator
    (unique->Array.filter(isValid), unique->Array.filter(n => !isValid(n)))
  }
  let create = valid->Array.filter(n => !(events->Array.includes(n)))
  {
    existing: valid->Array.filter(n => events->Array.includes(n)),
    create,
    invalid,
    total: events->Array.length + create->Array.length,
  }
}
