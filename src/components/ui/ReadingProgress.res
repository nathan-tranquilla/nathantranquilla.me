// UI library: ReadingProgress. The thin bar under the header on a post that
// fills as the reader scrolls through the article text. ReadingProgress.astro
// renders the bar and loads this module, which keeps its fill in step with
// the scroll.

// Where the reader is in the text, from 0 to 1. All lengths in CSS pixels,
// `top` and `bottom` in document coordinates (the text's edges plus scrollY).
// Empty until the top of the text has scrolled up to the bottom of the header
// (`offset`); full once the end of the text reaches the bottom of the screen,
// whatever follows it (comments, footer). Text that already fits is full.
type geometry = {
  top: float,
  bottom: float,
  scrollY: float,
  viewport: float,
  offset: float,
}

let progress = ({top, bottom, scrollY, viewport, offset}) => {
  let start = top -. offset
  let end_ = bottom -. viewport
  if end_ <= start {
    1.0
  } else {
    Math.max(0.0, Math.min(1.0, (scrollY -. start) /. (end_ -. start)))
  }
}

// Browser bindings, only what the wiring below needs.
type element
type rect = {top: float, bottom: float}
type listenerOptions = {passive: bool}

@val @scope("document")
external querySelectorAll: string => array<element> = "querySelectorAll"
@val @scope("Array") external fromNodeList: array<element> => array<element> = "from"
@val @scope("document") @return(nullable)
external querySelector: string => option<element> = "querySelector"
@send @return(nullable)
external querySelectorIn: (element, string) => option<element> = "querySelector"
@send external getBoundingClientRect: element => rect = "getBoundingClientRect"
@get external dataset: element => dict<string> = "dataset"
@val @scope("window") external scrollY: float = "scrollY"
@val @scope("window") external innerHeight: float = "innerHeight"
@val @scope("window")
external addEventListener: (string, unit => unit, listenerOptions) => unit = "addEventListener"
@val external requestAnimationFrame: (unit => unit) => unit = "requestAnimationFrame"
@get external style: element => {..} = "style"
@send external setProperty: ({..}, string, string) => unit = "setProperty"

// Sets one bar's fill from where its target text is now.
let update = (bar, text, fill) => {
  let r = text->getBoundingClientRect
  let y = scrollY
  let p = progress({
    top: r.top +. y,
    bottom: r.bottom +. y,
    scrollY: y,
    viewport: innerHeight,
    // the bar sits flush under the header, so its top is the header's bottom
    offset: (bar->getBoundingClientRect).top,
  })
  fill->style->setProperty("transform", `scaleX(${Float.toString(p)})`)
}

// Wires every bar on the page whose data-target names an element. At most
// one update per frame, however many scroll events arrive in it.
let init = () => {
  querySelectorAll(`[data-ui="reading-progress"][data-target]`)
  ->fromNodeList
  ->Array.forEach(bar => {
    let text = bar->dataset->Dict.get("target")->Option.flatMap(querySelector)
    let fill = bar->querySelectorIn("[data-reading-progress-fill]")
    switch (text, fill) {
    | (Some(text), Some(fill)) => {
        let pending = ref(false)
        let schedule = () =>
          if !pending.contents {
            pending := true
            requestAnimationFrame(() => {
              pending := false
              update(bar, text, fill)
            })
          }
        addEventListener("scroll", schedule, {passive: true})
        addEventListener("resize", schedule, {passive: true})
        update(bar, text, fill)
      }
    | _ => ()
    }
  })
}
