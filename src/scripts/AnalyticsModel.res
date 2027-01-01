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

// ── The consultation funnel (lead tracking) ─────────────────────────────────
// /consultation visits and where they came from, Work With Me clicks (the
// work_with_me event, by page and by button: link_location) and the form's
// form_start, form_complete and form_abandon events.

type visit = {views: float, sessions: float}
type referrer = {referrer: string, views: float}
type click = {path: string, location: string, count: float}
type formEvent = {event: string, count: float}
type leadRows = {
  visits: array<visit>,
  referrers: array<referrer>,
  clicks: array<click>,
  forms: array<formEvent>,
}
type pageCount = {path: string, count: float}
type clicks = {total: float, byPage: array<pageCount>, byLocation: dict<float>}
// abandoned is started but not completed (Accept 4), derived; abandonEvents
// is the raw form_abandon count, which also counts a visitor who switched
// away and came back to send the form.
type forms = {started: float, completed: float, abandoned: float, abandonEvents: float}
type consultation = {
  views: float,
  sessions: float,
  referrers: array<referrer>,
  clicks: clicks,
  forms: forms,
}

let site = "https://nathantranquilla.me"

/** "/about" and "/about/" are one page; "/rss.xml" keeps its name. */
let pagePath = path =>
  path->String.endsWith("/") || path->String.includes(".") ? path : path ++ "/"

/** An own-site referrer as its path; an empty one (typed, bookmarked) as "(none)". */
let referrerName = r =>
  if r == "" || r == "(not set)" {
    "(none)"
  } else if r == site || r->String.startsWith(site ++ "/") {
    pagePath(r->String.sliceToEnd(~start=String.length(site))->(p => p == "" ? "/" : p))
  } else {
    r
  }

let add = (d: dict<float>, key, n) => d->Dict.set(key, d->Dict.get(key)->orZero +. n)

// Largest first, then by name.
let ranked = (d: dict<float>) => {
  let list = d->Dict.toArray
  list->Array.sort(((a, x), (b, y)) => {
    let diff = y -. x
    diff !== 0. ? diff : a->String.localeCompare(b)
  })
  list
}

let buildConsultation = ({visits, referrers, clicks, forms}: leadRows): consultation => {
  let byReferrer = Dict.make()
  referrers->Array.forEach(r => byReferrer->add(referrerName(r.referrer), r.views))
  let byPage = Dict.make()
  let byLocation = Dict.make()
  clicks->Array.forEach(c => {
    byPage->add(pagePath(c.path), c.count)
    byLocation->add(c.location, c.count)
  })
  let byEvent = Dict.make()
  forms->Array.forEach(f => byEvent->add(f.event, f.count))
  let count = event => byEvent->Dict.get(event)->orZero
  let (started, completed) = (count("form_start"), count("form_complete"))
  let counts = {
    started,
    completed,
    abandoned: Math.max(0., started -. completed),
    abandonEvents: count("form_abandon"),
  }
  {
    views: visits->Array.reduce(0., (n, v) => n +. v.views),
    sessions: visits->Array.reduce(0., (n, v) => n +. v.sessions),
    referrers: byReferrer->ranked->Array.map(((referrer, views)) => {referrer, views}),
    clicks: {
      total: clicks->Array.reduce(0., (n, c) => n +. c.count),
      byPage: byPage->ranked->Array.map(((path, count)) => {path, count}),
      byLocation: byLocation->ranked->Dict.fromArray,
    },
    forms: counts,
  }
}
