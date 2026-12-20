// git pre-push hook body (.githooks/pre-push): only `rake ship` (or CI) may move main. See ShipLib.res.

let input = ref("")
Node.stdin->Node.setEncoding("utf8")
Node.stdin->Node.onData(c => input := input.contents ++ c)
Node.stdin->Node.onEnd(() => {
  let updates =
    input.contents
    ->String.split("\n")
    ->Array.filter(l => l->String.trim !== "")
    ->Array.map((l): ShipLib.update => {
      let parts = l->String.trim->String.splitByRegExp(/\s+/)->Array.map(p => p->Option.getUnsafe)
      {
        localRef: parts->Array.getUnsafe(0),
        localSha: parts->Array.getUnsafe(1),
        remoteRef: parts->Array.getUnsafe(2),
        remoteSha: parts->Array.getUnsafe(3),
      }
    })
  let d = ShipLib.prePushDecision({updates, env: Node.processEnv})
  if !d.allow {
    Console.error(`\n✖ push blocked: ${d.reason}\n`)
    Node.exit(1)
  }
})
