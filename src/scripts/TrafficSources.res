// Where do visits to each blog post come from?
//
// Counts sessions that *landed* on a post (so internal clicks between pages
// don't count), grouped by GA4's default channel (Organic Search, Organic
// Social, Referral, Direct, ...) and by the exact source (google, t.co,
// linkedin.com, share = our short links).
//
//   rake traffic                 last 90 days
//   rake "traffic[30]"           last 30 days
//   rake "traffic[365,csv]"      CSV of every post x channel x source row
//
// Needs GA4 credentials; see Ga4.res. In practice they exist only in CI, so
// run it through the Traffic report workflow.

let days = switch Node.argv->Array.find(a => /^\d+$/->RegExp.test(a)) {
| Some(a) => Node.toNumber(a)
| None => 90.
}
let csv = Node.argv->Array.includes("--csv")

let report = await Ga4.ga4().run({
  "dateRanges": [{"startDate": `${days->Float.toString}daysAgo`, "endDate": "today"}],
  "dimensions": [{"name": "landingPage"}, {"name": "sessionDefaultChannelGroup"}, {"name": "sessionSource"}],
  "metrics": [{"name": "sessions"}, {"name": "engagedSessions"}],
  "dimensionFilter": Ga4.blogPaths("landingPage"),
  "orderBys": [{"metric": {"metricName": "sessions"}, "desc": true}],
})

type row = {post: string, channel: string, source: string, sessions: float, engaged: float}
let dim = (r: Ga4Client.row, i) => (r.dimensionValues->Array.getUnsafe(i)).value
let metric = (r: Ga4Client.row, i) => Node.toNumber((r.metricValues->Array.getUnsafe(i)).value)

let rows = report.rows->Nullable.toOption->Option.getOr([])->Array.map(r => {
  post: r->dim(0)->String.replaceRegExp(/^\/blogs\//, "")->String.replaceRegExp(/\/$/, ""),
  channel: r->dim(1),
  source: r->dim(2),
  sessions: r->metric(0),
  engaged: r->metric(1),
})

if csv {
  Console.log("post,channel,source,sessions,engaged_sessions")
  rows->Array.forEach(r =>
    Console.log(
      [r.post, r.channel, r.source, r.sessions->Float.toString, r.engaged->Float.toString]
      ->Array.map(v => `"${v}"`)
      ->Array.join(","),
    )
  )
  Node.exit(0)
}

// One block per post: channels, then the sources inside each channel.
type channel = {mutable total: float, sources: array<row>}
type post = {mutable total: float, channels: Map.t<string, channel>}
let byPost: Map.t<string, post> = Map.make()
rows->Array.forEach(r => {
  let post = byPost->Map.get(r.post)->Option.getOr({total: 0., channels: Map.make()})
  post.total = post.total +. r.sessions
  let ch = post.channels->Map.get(r.channel)->Option.getOr({total: 0., sources: []})
  ch.total = ch.total +. r.sessions
  ch.sources->Array.push(r)
  post.channels->Map.set(r.channel, ch)
  byPost->Map.set(r.post, post)
})

let sortedBy = (m: Map.t<string, 'v>, total: 'v => float) => {
  let entries = m->Map.entries->Array.fromIterator
  entries->Array.sort(((_, a), (_, b)) => total(b) -. total(a))
  entries
}
let pct = (n, whole) => `${Math.round(100. *. n /. whole)->Float.toString}%`->String.padStart(4, " ")

Console.log(`Sessions landing on blog posts, last ${days->Float.toString} days\n`)
byPost
->sortedBy(p => p.total)
->Array.forEach(((post, {total, channels})) => {
  Console.log(`${post}  (${total->Float.toString} sessions)`)
  channels
  ->sortedBy(ch => ch.total)
  ->Array.forEach(((channel, ch)) => {
    let sources =
      ch.sources->Array.map(s => `${s.source} ${s.sessions->Float.toString}`)->Array.join(", ")
    Console.log(
      `  ${pct(ch.total, total)}  ${channel->String.padEnd(16, " ")} ${ch.total
        ->Float.toString
        ->String.padStart(5, " ")}   ${sources}`,
    )
  })
  Console.log("")
})

let totals: Map.t<string, float> = Map.make()
rows->Array.forEach(r =>
  totals->Map.set(r.channel, totals->Map.get(r.channel)->Option.getOr(0.) +. r.sessions)
)
let all = rows->Array.reduce(0., (n, r) => n +. r.sessions)
Console.log(`All posts  (${all->Float.toString} sessions)`)
totals
->sortedBy(n => n)
->Array.forEach(((channel, n)) =>
  Console.log(
    `  ${pct(n, all)}  ${channel->String.padEnd(16, " ")} ${n->Float.toString->String.padStart(5, " ")}`,
  )
)
