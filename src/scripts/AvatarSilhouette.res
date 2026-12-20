// Traces the head-and-shoulders silhouette out of the avatar photo and writes
// it as an SVG, shown in the frame while the photo loads so the photo fades
// in "into place". Rerun when src/assets/Profile.webp changes:
//
//   node src/scripts/AvatarSilhouette.res.mjs
//
// hero.spec.ts checks the silhouette still lines up with the photo.

let src = "src/assets/Profile.webp"
let out = "src/assets/profile-silhouette.svg"
let n = 220 // trace resolution; the SVG scales to any size
let threshold = 22. // colour distance from the backdrop that counts as person
let fill = "#a6a39e" // a few shades darker than the backdrop's #b8b5b0

let {data}: Sharp.output = await Sharp.make(src)
->Sharp.removeAlpha
->Sharp.resize(n, n, {fit: "fill"})
->Sharp.raw
->Sharp.toBuffer({resolveWithObject: true})
let px = (x, y) => [0, 1, 2]->Array.map(i => data->Array.getUnsafe((y * n + x) * 3 + i)->Int.toFloat)

// The backdrop runs from the left edge's grey to the right edge's.
let edge = x => {
  let rows = [2, 10, 20, 40, 60]
  [0, 1, 2]->Array.map(i =>
    rows->Array.reduce(0., (s, y) => s +. px(x, y)->Array.getUnsafe(i)) /.
      rows->Array.length->Int.toFloat
  )
}
let (l, r) = (edge(2), edge(n - 3))
@val external hypot: (float, float, float) => float = "Math.hypot"
let isPerson = (x, y) => {
  let bg = l->Array.mapWithIndex((li, i) =>
    li +. (r->Array.getUnsafe(i) -. li) *. Int.toFloat(x) /. Int.toFloat(n - 1)
  )
  let c = px(x, y)
  let at = (a, i) => a->Array.getUnsafe(i)
  hypot(c->at(0) -. bg->at(0), c->at(1) -. bg->at(1), c->at(2) -. bg->at(2)) > threshold
}

// Each row's span: leftmost to rightmost run of at least 3 person pixels,
// which ignores specks of noise in the backdrop.
let spans: array<Nullable.t<array<float>>> = []
for y in 0 to n - 1 {
  let left = ref(Nullable.null)
  let right = ref(Nullable.null)
  let run = ref(0)
  for x in 0 to n - 1 {
    run := (isPerson(x, y) ? run.contents + 1 : 0)
    if run.contents === 3 {
      if left.contents->Nullable.isNullable {
        left := Nullable.make(Int.toFloat(x - 2))
      }
      right := Nullable.make(Int.toFloat(x))
    } else if run.contents > 3 {
      right := Nullable.make(Int.toFloat(x))
    }
  }
  spans->Array.push(
    switch (left.contents->Nullable.toOption, right.contents->Nullable.toOption) {
    | (Some(a), Some(b)) => Nullable.make([a, b])
    | _ => Nullable.null
    },
  )
}

// Start at the top of the hair: the first row of a sustained, real span.
let span = y => spans->Array.get(y)->Option.flatMap(Nullable.toOption)
let top = spans->Array.findIndexWithIndex((_, y) =>
  [0, 1, 2]->Array.every(k =>
    switch span(y + k) {
    | Some(s) => s->Array.getUnsafe(1) -. s->Array.getUnsafe(0) > 6.
    | None => false
    }
  )
)
// A missing row takes the row above's span (from the trace, not the filled-in rows).
let rows: array<array<float>> =
  spans
  ->Array.slice(~start=top)
  ->Array.mapWithIndex((s, i) =>
    switch s->Nullable.toOption {
    | Some(s) => s
    | None => spans->Array.slice(~start=top)->Array.getUnsafe(i - 1)->Obj.magic
    }
  )

// Smooth each edge: a running median so hair wisps don't spike it, then a
// short running mean so the stair-steps of the pixel grid become curves.
let median = (a: array<float>) =>
  a->Array.toSorted((p, q) => p -. q)->Array.getUnsafe(Math.Int.floor(Int.toFloat(a->Array.length) /. 2.))
let mean = (a: array<float>) => a->Array.reduce(0., (s, v) => s +. v) /. a->Array.length->Int.toFloat
let window = (a, i, r) => a->Array.slice(~start=Math.Int.max(0, i - r), ~end=i + r + 1)
let smooth = k => {
  let medians = rows->Array.mapWithIndex((_, i) => median(window(rows, i, 2)->Array.map(s => s->Array.getUnsafe(k))))
  medians->Array.mapWithIndex((_, i) => mean(window(medians, i, 3)))
}
let (lefts, rights) = (smooth(0), smooth(1))

let pt = (x, y) => `${x->Float.toFixed(~digits=1)} ${y->Float.toFixed(~digits=1)}`
let last = a => a->Array.getUnsafe(a->Array.length - 1)
let points = Array.flat([
  lefts->Array.mapWithIndex((x, i) => pt(x, Int.toFloat(top + i))),
  [pt(last(lefts), Int.toFloat(n)), pt(last(rights) +. 1., Int.toFloat(n))],
  rights->Array.mapWithIndex((x, i) => pt(x +. 1., Int.toFloat(top + i)))->Array.toReversed,
])
let nStr = Int.toString(n)
let svg = `<svg data-silhouette="" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${nStr} ${nStr}" preserveAspectRatio="none" aria-hidden="true"><path fill="${fill}" d="M${points->Array.join(
    "L",
  )}Z"/></svg>\n`
Node.writeFileSync(out, svg)
Console.log(
  `wrote ${out}: ${points->Array.length->Int.toString} points, top of head at ${(100. *.
    Int.toFloat(top) /.
    Int.toFloat(n))->Float.toFixed(~digits=1)}%`,
)
