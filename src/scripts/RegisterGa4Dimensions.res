// Registers the event parameters in Ga4Dimensions.sent as GA4 custom
// dimensions, creating only the missing ones (rake ga4_dimensions). In
// practice it runs in CI, which has the credentials: the ga4-dimensions
// workflow. Skill: register-ga4-dimensions.

open Ga4Client.Admin

type listed = {customDimensions?: array<Ga4Dimensions.registered>}
type dimension = {parameterName: string, displayName: string, scope: string}

let fail = message => {
  Console.error(message)
  Node.exit(1)
}

let max = Ga4Dimensions.maxEvent->Int.toString

let main = async () => {
  let {json, propertyId} = Ga4.credentials()
  let auth = makeAuth({
    "credentials": Ga4Client.parseCredentials(json),
    "scopes": [editScope],
  })
  let client = await auth->getClient
  let url = `${base}/properties/${propertyId}/customDimensions`
  let {data}: response<listed> = await client->get({"url": `${url}?pageSize=200`})

  let plan = Ga4Dimensions.plan(Ga4Dimensions.sent, data.customDimensions->Option.getOr([]))
  if plan.invalid->Array.length > 0 {
    fail(`Not valid GA4 parameter names: ${plan.invalid->Array.join(", ")}. Nothing registered.`)
  }
  if plan.total > Ga4Dimensions.maxEvent {
    fail(`This would make ${plan.total->Int.toString} of ${max} event dimensions. Nothing registered.`)
  }

  plan.existing->Array.forEach(n => Console.log(`= ${n}: already registered`))
  let failures = ref(0)
  for i in 0 to plan.create->Array.length - 1 {
    let name = plan.create->Array.getUnsafe(i)
    try {
      await client->post({
        "url": url,
        "method": "POST",
        "data": {parameterName: name, displayName: name, scope: "EVENT"},
      })
      Console.log(`+ ${name}: registered`)
    } catch {
    | JsExn(err) =>
      failures := failures.contents + 1
      Console.error(`! ${name}: ${Node.errorMessage(err)}`)
    }
  }
  Console.log(`Event dimensions: ${(plan.total - failures.contents)->Int.toString} of ${max}`)
  if failures.contents > 0 {
    fail(`${failures.contents->Int.toString} not registered.`)
  }
}

try {
  await main()
} catch {
| JsExn(err) => fail(`GA4 Admin API: ${Node.errorMessage(err)}`)
}
