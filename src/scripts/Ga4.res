// GA4 Data API client for the analytics scripts. Credentials come from the
// environment or .env.local (gitignored) locally, and from the repo's secrets in CI.

// A request is any GA4 runReport request; property and limit are filled in.
// The client and the response's types are Ga4Client's.
type t = {run: 'request. 'request => promise<Ga4Client.reportResponse>}

type credentials = {json: string, propertyId: string}

// The service account and property; exits with a message when either is missing.
let credentials = (): credentials => {
  if Node.existsSync(".env.local") {
    Node.readFileSync(".env.local", "utf8")
    ->String.split("\n")
    ->Array.forEach(line =>
      switch /^([A-Z0-9_]+)=(.*)$/->RegExp.exec(line->String.trim) {
      | Some(m) =>
        let groups = m->RegExp.Result.matches->Array.map(g => g->Option.getUnsafe)
        let (key, value) = (groups->Array.getUnsafe(0), groups->Array.getUnsafe(1))
        if !(Node.processEnv->Node.hasKey(key)) {
          Node.processEnv->Dict.set(key, value)
        }
      | None => ()
      }
    )
  }
  let json = Node.processEnv->Dict.get("GA4_SERVICE_ACCOUNT_JSON")
  let propertyId = Node.processEnv->Dict.get("GA4_PROPERTY_ID")
  switch (json, propertyId) {
  | (Some(json), Some(propertyId)) if json !== "" && propertyId !== "" => {json, propertyId}
  | _ =>
    Console.error("Set GA4_SERVICE_ACCOUNT_JSON and GA4_PROPERTY_ID (env or .env.local).")
    Node.exit(1)
  }
}

let ga4 = (): t => {
  let {json, propertyId} = credentials()
  let client = Ga4Client.makeClient({"credentials": Ga4Client.parseCredentials(json)})
  let property = `properties/${propertyId}`
  {
    run: request =>
      client
      ->Ga4Client.runReport(Object.assign({"property": property, "limit": 10000}->Obj.magic, request->Obj.magic))
      ->Promise.thenResolve(r => r->Array.getUnsafe(0)),
  }
}

type stringFilter = {matchType: string, value: string}
type fieldFilter = {fieldName: string, stringFilter: stringFilter}
type filter = {filter: fieldFilter}

/** A GA4 filter: the dimension starts with /blogs/. */
let blogPaths = (fieldName): filter => {
  filter: {fieldName, stringFilter: {matchType: "BEGINS_WITH", value: "/blogs/"}},
}
