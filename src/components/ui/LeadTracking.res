// Lead tracking: the path from a "Work With Me" or "Book a Consultation"
// button to a sent consultation form, reported to GA4. LeadTracking.astro
// loads it on every page from the Main layout.
//
// Analytics only exists on the production hostname, so every call goes
// through `send`, which does nothing when window.gtag is missing.

// Browser bindings, only what the wiring below needs.
type element
type event
type url = {pathname: string, hostname: string}

@val @scope("window") @return(nullable)
external gtag: option<(string, string, dict<string>) => unit> = "gtag"
@val @scope("location") external hostname: string = "hostname"
@val @scope("document")
external addDocumentListener: (string, event => unit, bool) => unit = "addEventListener"
@get @return(nullable) external target: event => option<element> = "target"
@send @return(nullable) external closest: (element, string) => option<element> = "closest"
@get external href: element => string = "href"
@get external textContent: element => string = "textContent"
@new external makeUrl: string => url = "URL"

let send = (name, params) =>
  switch gtag {
  | Some(gtag) => gtag("event", name, params)
  | None => ()
  }

let whitespace = %re("/\s+/g")
let consultationPath = %re("/^\/consultation\/?$/")

// True for a resolved link to the consultation page on this site.
let isConsultation = (link: string) =>
  try {
    let u = makeUrl(link)
    consultationPath->RegExp.test(u.pathname) &&
      (u.hostname == hostname || u.hostname == "nathantranquilla.me")
  } catch {
  | _ => false
  }

// Which part of the page a link sits in: the site header, the site footer,
// or the page itself. GA records the page path on its own.
let locationOf = link =>
  switch (link->closest("body > header"), link->closest("body > footer")) {
  | (Some(_), _) => "header"
  | (_, Some(_)) => "footer"
  | _ => "page"
  }

let onClick = event =>
  switch event->target->Option.flatMap(t => t->closest("a[href]")) {
  | Some(link) if isConsultation(link->href) =>
    send(
      "work_with_me",
      dict{
        "link_location": locationOf(link),
        "link_text": link->textContent->String.replaceRegExp(whitespace, " ")->String.trim,
      },
    )
  | _ => ()
  }

let init = () => addDocumentListener("click", onClick, true)
