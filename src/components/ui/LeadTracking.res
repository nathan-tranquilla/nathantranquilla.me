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

// The consultation form (data-lead-form). The first input sends form_start;
// leaving the page once started and not sent (pagehide, or the tab hidden)
// sends form_abandon with the field facts of LeadFacts.res, never the text.
// Both are sent at most once per page view.
type formData

@val @scope("document") @return(nullable)
external leadForm: (@as("form[data-lead-form]") _, unit) => option<element> = "querySelector"
@new external formData: element => formData = "FormData"
@val @scope("Object") external fromEntries: formData => dict<string> = "fromEntries"
@send external on: (element, string, event => unit) => unit = "addEventListener"
@val @scope("window")
external addWindowListener: (string, event => unit) => unit = "addEventListener"
@val @scope("document") external visibilityState: string = "visibilityState"

type state = {
  mutable started: bool,
  mutable sending: bool,
  mutable completed: bool,
  mutable abandoned: bool,
}

// Sending: the form posts in the background and, once the service says OK,
// gives way to the thank-you (a Callout in a <template data-lead-thanks>,
// moved into the page's role="status" region). A failed or refused request
// falls back to the native submit, so no lead is lost; that path is counted
// as neither complete nor abandoned. The submit event only fires once native
// validation has passed; with JavaScript off the form posts as it always has.
type response = {ok: bool}
type urlSearchParams
type fetchOptions = {method: string, body: urlSearchParams, headers: dict<string>}

@new external urlSearchParams: formData => urlSearchParams = "URLSearchParams"
@val external fetch: (string, fetchOptions) => promise<response> = "fetch"
@get external action: element => string = "action"
@send external preventDefault: event => unit = "preventDefault"
@send external nativeSubmit: element => unit = "submit"
@send external remove: element => unit = "remove"
@send external append: (element, element) => unit = "append"
@get external content: element => element = "content"
@val @scope("document") @return(nullable)
external querySelector: string => option<element> = "querySelector"


let factsOf = form => form->formData->fromEntries->LeadFacts.facts

let initForm = form => {
  let state = {started: false, sending: false, completed: false, abandoned: false}
  form->on("input", _ =>
    if !state.started {
      state.started = true
      send("form_start", dict{})
    }
  )
  let leave = _ =>
    if state.started && !state.completed && !state.abandoned {
      state.abandoned = true
      let params = factsOf(form)
      params->Dict.set("transport_type", "beacon")
      send("form_abandon", params)
    }
  let thank = () =>
    switch (querySelector("template[data-lead-thanks]"), querySelector("[data-lead-status]")) {
    | (Some(template), Some(status)) => status->append(template->content)
    | _ => ()
    }
  let sendForm = async () => {
    let facts = factsOf(form)
    let ok = try {
      let response = await fetch(
        form->action,
        {
          method: "POST",
          body: form->formData->urlSearchParams,
          headers: dict{"Accept": "application/json"},
        },
      )
      response.ok
    } catch {
    | _ => false
    }
    if ok {
      state.completed = true
      send("form_complete", facts)
      form->remove
      thank()
    } else {
      // handed to the browser: whether it lands is Formspree's to count
      state.abandoned = true
      form->nativeSubmit
    }
  }
  form->on("submit", e => {
    e->preventDefault
    if !state.sending {
      state.sending = true
      sendForm()->ignore
    }
  })
  addWindowListener("pagehide", leave)
  addDocumentListener("visibilitychange", e => visibilityState == "hidden" ? leave(e) : (), false)
}

let init = () => {
  addDocumentListener("click", onClick, true)
  switch leadForm() {
  | Some(form) => initForm(form)
  | None => ()
  }
}
