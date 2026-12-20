// Renders the NT mark (src/assets/nt-mark.ts) to the favicon PNGs in src/assets/:
// paper lines on an ink navy tile. Run after changing the mark:
// `pnpm res:build && node src/scripts/FaviconNt.res.mjs`

type browser
type page
type locator
type viewport = {width: int, height: int}
@module("@playwright/test") @scope("chromium") external launch: unit => promise<browser> = "launch"
@send external newPage: browser => promise<page> = "newPage"
@send external close: browser => promise<unit> = "close"
@send external setViewportSize: (page, viewport) => promise<unit> = "setViewportSize"
@send external setContent: (page, string) => promise<unit> = "setContent"
@send external locator: (page, string) => locator = "locator"
@send external screenshot: locator => promise<Node.buffer> = "screenshot"

// This module's own URL: the mark and the PNGs are found relative to it.
let here: string = %raw(`import.meta.url`)
let src = Node.readUrlSync(Node.makeUrl("../assets/nt-mark.ts", here), "utf8")
// Capture group i of the first match (a missing match throws, as in the original).
let group = (re, i) =>
  (re->RegExp.exec(src)->Option.getUnsafe->RegExp.Result.matches->Array.getUnsafe(i))->Option.getUnsafe
let pick = (name): array<string> =>
  Node.jsonParse(group(RegExp.fromString(`${name} = (\\[[^\\]]*\\])`), 0))
let color = key => group(RegExp.fromString(`${key}: "([^"]+)"`), 0)
let paths = pick("PATHS")
let gaps = pick("GAP_PATHS")
let passes = [(15, "#fff", paths), (9, "#000", gaps), (3, "#fff", paths)]
let strokes =
  passes
  ->Array.flatMap(((w, ink, ds)) =>
    ds->Array.map(d =>
      `<path d="${d}" stroke="${ink}" stroke-width="${w->Int.toString}" stroke-linejoin="round" fill="none"/>`
    )
  )
  ->Array.join("")

// The tile is 106 units with the lines centred in it (see FAVICON.viewBox).
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 106 106">
  <rect x="-20" y="-20" width="146" height="146" fill="${color("tile")}"/>
  <mask id="m" maskUnits="userSpaceOnUse" x="-20" y="-20" width="146" height="146">${strokes}</mask>
  <rect x="-20" y="-20" width="146" height="146" fill="${color("lines")}" mask="url(#m)"/>
</svg>`->String.replace(`viewBox="0 0 106 106"`, `viewBox="${color("viewBox")}"`)

let browser = await launch()
let page = await browser->newPage
for i in 0 to 7 {
  let px = [16, 32, 48, 96, 180, 192, 256, 512]->Array.getUnsafe(i)
  let size = px->Int.toString
  await page->setViewportSize({width: px, height: px})
  await page->setContent(
    `<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  )
  let shot = await page->locator("svg")->screenshot
  Node.writeUrlSync(Node.makeUrl(`../assets/favicon-nt-${size}.png`, here), shot)
}
await browser->close
Console.log("wrote favicon-nt-{16,32,48,96,180,192,256,512}.png")
