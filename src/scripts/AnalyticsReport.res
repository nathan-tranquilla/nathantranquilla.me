// Writes reports/analytics.json for the dev-only /analytics page: per post,
// where visits came from, time spent, Share clicks and share-link visits,
// for the last 7, 30 and 90 days and all time, plus the 7 days before this
// week ("prev7") for the morning email's week-over-week change.
//
//   rake analytics_report
//
// Needs GA4 credentials (see Ga4.res), so it runs in the Traffic report
// workflow, which commits the file.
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

type rangeReport = {startDate: string, endDate: string, posts: dict<post>}

let ranges: dict<rangeReport> = Dict.make()
let entries = reportRanges(None)->Dict.toArray
for i in 0 to entries->Array.length - 1 {
  let (key, {startDate, endDate}: range) = entries->Array.getUnsafe(i)
  let dateRanges = [{"startDate": startDate, "endDate": endDate}]
  let (l, e, s) = await Promise.all3((landing(dateRanges), engagement(dateRanges), shares(dateRanges)))
  let posts = buildRange({landing: l, engagement: e, shares: s})
  ranges->Dict.set(key, {startDate, endDate, posts})
  Console.log(`  ${key}: ${posts->Dict.keysToArray->Array.length->Int.toString} posts with data`)
}

Node.mkdirSync("reports", {"recursive": true})
Node.writeFileSync(
  "reports/analytics.json",
  Node.jsonStringify2({"generatedAt": Date.make()->Date.toISOString, "ranges": ranges}, 2) ++ "\n",
)
Console.log("Wrote reports/analytics.json")
