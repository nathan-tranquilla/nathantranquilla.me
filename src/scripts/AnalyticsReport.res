// Writes reports/analytics.json for the dev-only /analytics page: per post,
// where visits came from, time spent, Share clicks and share-link visits,
// for the last 7, 30 and 90 days and all time, plus the 7 days before this
// week ("prev7") for the morning email's week-over-week change. Each range
// also has a consultation section: /consultation visits and referring
// pages, Work With Me clicks by page and button, and forms started,
// completed and abandoned (the lead-tracking events).
//
//   rake analytics_report
//
// Needs GA4 credentials (see Ga4.res). Runs locally, or in the Traffic
// report workflow, which commits the file.
open AnalyticsModel

let ga = Ga4.ga4()

// A row's dimension values, then its metric values as numbers, in one list,
// the way the rows are destructured below.
let values = (r: Ga4Client.row): array<unknown> =>
  Array.concat(
    r.dimensionValues->Array.map(v => v.value->Obj.magic),
    r.metricValues->Array.map(v => Node.toNumber(v.value)->Obj.magic),
  )
// Element i of such a row, as whatever type the field it fills expects.
let at = (v: array<unknown>, i): 'a => v->Array.getUnsafe(i)->Obj.magic
let rowsOf = (report: Ga4Client.reportResponse) => report.rows->Nullable.toOption->Option.getOr([])->Array.map(values)

let landing = async dateRanges => {
  let report = await ga.run({
    "dateRanges": dateRanges,
    "dimensions": [{"name": "landingPage"}, {"name": "sessionDefaultChannelGroup"}, {"name": "sessionSource"}],
    "metrics": [{"name": "sessions"}],
    "dimensionFilter": Ga4.blogPaths("landingPage"),
  })
  report
  ->rowsOf
  ->Array.map((v): landing => {
    path: v->at(0),
    channel: v->at(1),
    source: v->at(2),
    sessions: v->at(3),
  })
}

let engagement = async dateRanges => {
  let report = await ga.run({
    "dateRanges": dateRanges,
    "dimensions": [{"name": "pagePath"}],
    "metrics": [{"name": "screenPageViews"}, {"name": "userEngagementDuration"}],
    "dimensionFilter": Ga4.blogPaths("pagePath"),
  })
  report
  ->rowsOf
  ->Array.map((v): engagement => {
    path: v->at(0),
    views: v->at(1),
    engagementSeconds: v->at(2),
  })
}

// Share button clicks, from the GA4 `share` event the button sends, keyed by
// the page it was clicked on. `method` (native | clipboard) is a standard
// GA4 dimension; if the property rejects it, fall back to totals only.
let shares = async dateRanges => {
  let request = dimensions =>
    ga.run({
      "dateRanges": dateRanges,
      "dimensions": dimensions,
      "metrics": [{"name": "eventCount"}],
      "dimensionFilter": {
        "andGroup": {
          "expressions": [
            (
              {
                filter: {fieldName: "eventName", stringFilter: {matchType: "EXACT", value: "share"}},
              }: Ga4.filter
            ),
            Ga4.blogPaths("pagePath"),
          ],
        },
      },
    })
  try {
    let report = await request([{"name": "pagePath"}, {"name": "method"}])
    report
    ->rowsOf
    ->Array.map((v): share => {
      path: v->at(0),
      method: v->at(1),
      count: v->at(2),
    })
  } catch {
  | JsExn(err) =>
    Console.warn(`  share method unavailable (${Node.errorMessage(err)}); reporting totals only`)
    let report = await request([{"name": "pagePath"}])
    report
    ->rowsOf
    ->Array.map((v): share => {
      path: v->at(0),
      method: "(not set)",
      count: v->at(1),
    })
  }
}

// ── Consultation funnel ──────────────────────────────────────────────────
let exact = (fieldName, value): Ga4.filter => {
  filter: {fieldName, stringFilter: {matchType: "EXACT", value}},
}
let consultationPage: Ga4.filter = {
  filter: {fieldName: "pagePath", stringFilter: {matchType: "FULL_REGEXP", value: "/consultation/?"}},
}

// /consultation views and sessions that saw it. No dimension: one row.
let visits = async dateRanges => {
  let report = await ga.run({
    "dateRanges": dateRanges,
    "metrics": [{"name": "screenPageViews"}, {"name": "sessions"}],
    "dimensionFilter": consultationPage,
  })
  report->rowsOf->Array.map((v): visit => {views: v->at(0), sessions: v->at(1)})
}

// The page a visitor was on before /consultation.
let referrers = async dateRanges => {
  let report = await ga.run({
    "dateRanges": dateRanges,
    "dimensions": [{"name": "pageReferrer"}],
    "metrics": [{"name": "screenPageViews"}],
    "dimensionFilter": consultationPage,
  })
  report->rowsOf->Array.map((v): referrer => {referrer: v->at(0), views: v->at(1)})
}

// work_with_me clicks by page and by button. link_location is a custom
// dimension (customEvent:link_location), registered in GA4 Admin; if the
// property rejects it, fall back to pages only, like shares.
let clicks = async dateRanges => {
  let request = dimensions =>
    ga.run({
      "dateRanges": dateRanges,
      "dimensions": dimensions,
      "metrics": [{"name": "eventCount"}],
      "dimensionFilter": exact("eventName", "work_with_me"),
    })
  try {
    let report = await request([
      {"name": "eventName"},
      {"name": "pagePath"},
      {"name": "customEvent:link_location"},
    ])
    report
    ->rowsOf
    ->Array.map((v): click => {path: v->at(1), location: v->at(2), count: v->at(3)})
  } catch {
  | JsExn(err) =>
    Console.warn(`  link_location unavailable (${Node.errorMessage(err)}); reporting pages only`)
    let report = await request([{"name": "eventName"}, {"name": "pagePath"}])
    report
    ->rowsOf
    ->Array.map((v): click => {path: v->at(1), location: "(not set)", count: v->at(2)})
  }
}

let forms = async dateRanges => {
  let report = await ga.run({
    "dateRanges": dateRanges,
    "dimensions": [{"name": "eventName"}],
    "metrics": [{"name": "eventCount"}],
    "dimensionFilter": {
      "filter": {
        "fieldName": "eventName",
        "inListFilter": {"values": ["form_start", "form_complete", "form_abandon"]},
      },
    },
  })
  report->rowsOf->Array.map((v): formEvent => {event: v->at(0), count: v->at(1)})
}

let consultation = async dateRanges => {
  let (visits, referrers, clicks, forms) = await Promise.all4((
    visits(dateRanges),
    referrers(dateRanges),
    clicks(dateRanges),
    forms(dateRanges),
  ))
  buildConsultation({visits, referrers, clicks, forms})
}

type rangeReport = {
  startDate: string,
  endDate: string,
  posts: dict<post>,
  consultation: AnalyticsModel.consultation,
}

let ranges: dict<rangeReport> = Dict.make()
let entries = reportRanges(None)->Dict.toArray
for i in 0 to entries->Array.length - 1 {
  let (key, {startDate, endDate}: range) = entries->Array.getUnsafe(i)
  let dateRanges = [{"startDate": startDate, "endDate": endDate}]
  let (l, e, s) = await Promise.all3((landing(dateRanges), engagement(dateRanges), shares(dateRanges)))
  let posts = buildRange({landing: l, engagement: e, shares: s})
  let consultation = await consultation(dateRanges)
  ranges->Dict.set(key, {startDate, endDate, posts, consultation})
  Console.log(`  ${key}: ${posts->Dict.keysToArray->Array.length->Int.toString} posts with data`)
}

Node.mkdirSync("reports", {"recursive": true})
Node.writeFileSync(
  "reports/analytics.json",
  Node.jsonStringify2({"generatedAt": Date.make()->Date.toISOString, "ranges": ranges}, 2) ++ "\n",
)
Console.log("Wrote reports/analytics.json")
