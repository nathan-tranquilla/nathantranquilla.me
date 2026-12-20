// Turns flattened GA4 rows into one record per blog post, for the dev-only
// /analytics page. Pure, so it is tested offline; AnalyticsReport.res runs
// the queries in CI and feeds this.

let column = dict{
  "Direct": "direct",
  "Organic Social": "social",
  "Organic Search": "search",
  "Referral": "referral",
}

/** "/blogs/some-post/" -> "some-post"; anything that isn't a post -> null. */
let postSlug = (path: Nullable.t<string>): Nullable.t<string> =>
  switch path->Nullable.toOption {
  | None => Nullable.null
  | Some(p) =>
    switch /^\/blogs\/([a-z0-9-]+)\/?$/->RegExp.exec(p) {
    | Some(m) =>
      switch m->RegExp.Result.matches->Array.get(0) {
      | Some(Some(slug)) => Nullable.make(slug)
      | _ => Nullable.null
      }
    | None => Nullable.null
    }
  }

type source = {source: string, sessions: float}
type shares = {mutable native: float, mutable clipboard: float, mutable total: float}
type post = {
  mutable sessions: float,
  channels: dict<float>,
  mutable sources: array<source>,
  mutable shortLinkVisits: float,
  mutable views: float,
  mutable engagedSecondsPerView: Null.t<float>,
  shares: shares,
}

let blank = (): post => {
  sessions: 0.,
  channels: dict{"direct": 0., "social": 0., "search": 0., "referral": 0., "other": 0.},
  sources: [],
  shortLinkVisits: 0.,
  views: 0.,
  engagedSecondsPerView: Null.null,
  shares: {native: 0., clipboard: 0., total: 0.},
}

type landing = {path: string, channel: string, source: string, sessions: float}
type engagement = {path: string, views: float, engagementSeconds: float}
type share = {path: string, method: string, count: float}
type rows = {landing: array<landing>, engagement: array<engagement>, shares: array<share>}

// JavaScript's `a ?? 0` for a number read from an object.
let orZero = (v: option<float>) => v->Option.getOr(0.)

let buildRange = ({landing, engagement, shares}: rows): dict<post> => {
  let posts: dict<post> = Dict.make()
  let sources: dict<dict<float>> = Dict.make()
  let seconds: dict<float> = Dict.make()
  let post = path => {
    let slug = postSlug(Nullable.make(path))->Nullable.toOption
    switch slug {
    | Some(s) if posts->Dict.get(s)->Option.isNone => posts->Dict.set(s, blank())
    | _ => ()
    }
    slug
  }

  landing->Array.forEach(r =>
    switch post(r.path) {
    | None => ()
    | Some(slug) => {
        let p = posts->Dict.getUnsafe(slug)
        p.sessions = p.sessions +. r.sessions
        let key = column->Dict.get(r.channel)->Option.getOr("other")
        p.channels->Dict.set(key, p.channels->Dict.getUnsafe(key) +. r.sessions)
        if r.source === "share" {
          p.shortLinkVisits = p.shortLinkVisits +. r.sessions
        }
        if r.channel !== "Direct" {
          if sources->Dict.get(slug)->Option.isNone {
            sources->Dict.set(slug, Dict.make())
          }
          let s = sources->Dict.getUnsafe(slug)
          s->Dict.set(r.source, s->Dict.get(r.source)->orZero +. r.sessions)
        }
      }
    }
  )

  engagement->Array.forEach(r =>
    switch post(r.path) {
    | None => ()
    | Some(slug) => {
        let p = posts->Dict.getUnsafe(slug)
        p.views = p.views +. r.views
        seconds->Dict.set(slug, seconds->Dict.get(slug)->orZero +. r.engagementSeconds)
      }
    }
  )

  shares->Array.forEach(r =>
    switch post(r.path) {
    | None => ()
    | Some(slug) => {
        let s = (posts->Dict.getUnsafe(slug)).shares
        switch r.method {
        | "native" => s.native = s.native +. r.count
        | "clipboard" => s.clipboard = s.clipboard +. r.count
        | _ => ()
        }
        s.total = s.total +. r.count
      }
    }
  )

  posts->Dict.forEachWithKey((p, slug) => {
    let list =
      sources
      ->Dict.get(slug)
      ->Option.getOr(Dict.make())
      ->Dict.toArray
      ->Array.map(((source, sessions)) => {source, sessions})
    // b.sessions - a.sessions || a.source.localeCompare(b.source): 0 and NaN fall through.
    list->Array.sort((a, b) => {
      let d = b.sessions -. a.sessions
      d !== 0. && !Float.isNaN(d) ? d : a.source->String.localeCompare(b.source)
    })
    p.sources = list
    if p.views > 0. {
      p.engagedSecondsPerView = Null.make(Math.round(seconds->Dict.get(slug)->orZero /. p.views))
    }
  })
  posts
}

// The earliest date the GA4 Data API accepts.
let allTime = "2015-08-14"

type range = {startDate: string, endDate: string}

/**
 * Report date ranges, inclusive, ending today. "7" and "prev7" are two
 * back-to-back seven-day weeks, so week-over-week compares like with like.
 */
let reportRanges = (now: option<Date.t>): dict<range> => {
  let now = switch now {
  | Some(d) => d
  | None => Date.make()
  }
  let day = n =>
    Date.fromTime(now->Date.getTime -. Int.toFloat(n) *. 86400000.)
    ->Date.toISOString
    ->String.slice(~start=0, ~end=10)
  let today = day(0)
  dict{
    "7": {startDate: day(6), endDate: today},
    "prev7": {startDate: day(13), endDate: day(7)},
    "30": {startDate: day(29), endDate: today},
    "90": {startDate: day(89), endDate: today},
    "all": {startDate: allTime, endDate: today},
  }
}
