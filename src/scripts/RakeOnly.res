// Claude Code PreToolUse hook for Bash (.claude/settings.json): rake is the only way to run the project.
//
// Running Playwright, Astro, ReScript or one of the scripts directly skips what its rake task builds first,
// so the call is stopped (exit 2) with a message naming the task. Dependency commands (pnpm add, remove,
// install, why, ls, update, outdated), `playwright show-trace` and rake itself go through, as does anything
// this cannot read as such a call. Tests: tests/unit/rake-only.spec.ts.

let testTask = `rake test (one spec, or Playwright flags: rake "test[tests/unit/x.spec.ts]", rake "test[--update-snapshots]")`

let scriptTask = name =>
  switch name {
  | "Ship" => Some("rake ship")
  | "FetchAnalytics" => Some("rake fetch_analytics")
  | "TrafficSources" => Some(`rake traffic (rake "traffic[30]", CSV: rake "traffic[365,csv]")`)
  | "AnalyticsReport" => Some("rake analytics_report")
  | "RegisterGa4Dimensions" => Some("rake ga4_dimensions")
  | "FaviconNt" => Some("rake favicons")
  | "AvatarSilhouette" => Some("rake silhouette")
  | _ => None
  }

// The package.json scripts there used to be, and what replaced them.
let pnpmScriptTask = name =>
  switch name {
  | "test" | "test:ui" => Some(testTask)
  | "test:smoke" => Some("rake smoke")
  | "dev" => Some("rake dev")
  | "build" => Some("rake build")
  | "res:build" | "res:dev" | "res:clean" => Some("rake compile")
  | "fetch:analytics" => Some("rake fetch_analytics")
  | "traffic" => scriptTask("TrafficSources")
  | "analytics:report" => Some("rake analytics_report")
  | _ => None
  }

let isFlag = t => t->String.startsWith("-")
let firstArg = args => args->Array.find(t => !isFlag(t))
let tail = (a, n) => a->Array.slice(~start=n, ~end=a->Array.length)

// A tool run directly: what to run instead, if anything.
let toolTask = (tool, args) =>
  switch tool {
  | "playwright" =>
    switch firstArg(args) {
    | Some("show-trace" | "show-report") => None
    | Some("install") => Some("rake browsers")
    | _ if args->Array.some(a => a->String.includes("playwright.smoke.config")) => Some("rake smoke")
    | _ if args->Array.some(a => a->String.includes("playwright.sources.config")) => Some("rake sources")
    | _ => Some(testTask)
    }
  | "astro" =>
    switch firstArg(args) {
    | Some("dev") => Some("rake dev")
    | _ => Some("rake build (or rake dev for the dev server)")
    }
  | "rescript" | "bsc" => Some("rake compile")
  | _ => None
  }

let binName = t => {
  let parts = t->String.split("/")
  let last = parts->Array.at(-1)->Option.getOr(t)
  t->String.includes("node_modules/.bin/") || !(t->String.includes("/")) ? Some(last) : None
}

// Splits a command line into simple commands, each a list of words: quotes are honoured, operators
// (; & | && || newline parentheses) separate commands, and heredoc bodies are dropped.
let split = (line: string): array<array<string>> => {
  let commands = []
  let words = []
  let word = ref("")
  let quoted = ref(false) // the current word had quotes, so it exists even if empty
  let heredocs = []
  let endWord = () => {
    if word.contents !== "" || quoted.contents {
      words->Array.push(word.contents)
    }
    word := ""
    quoted := false
  }
  let endCommand = () => {
    endWord()
    if words->Array.length > 0 {
      commands->Array.push(words->Array.copy)
    }
    words->Array.splice(~start=0, ~remove=words->Array.length, ~insert=[])
  }
  let chars = line->String.split("")
  let n = chars->Array.length
  let i = ref(0)
  let at = k => chars->Array.get(k)->Option.getOr("")
  while i.contents < n {
    let c = at(i.contents)
    if c === "'" {
      quoted := true
      i := i.contents + 1
      while i.contents < n && at(i.contents) !== "'" {
        word := word.contents ++ at(i.contents)
        i := i.contents + 1
      }
    } else if c === "\"" {
      quoted := true
      i := i.contents + 1
      while i.contents < n && at(i.contents) !== "\"" {
        if at(i.contents) === "\\" && i.contents + 1 < n {
          i := i.contents + 1
        }
        word := word.contents ++ at(i.contents)
        i := i.contents + 1
      }
    } else if c === "\\" && i.contents + 1 < n {
      i := i.contents + 1
      word := word.contents ++ at(i.contents)
    } else if c === "<" && at(i.contents + 1) === "<" && at(i.contents + 2) !== "<" {
      // heredoc: read its delimiter, then skip its body at the next newline
      endWord()
      i := i.contents + 2
      if at(i.contents) === "-" {
        i := i.contents + 1
      }
      while at(i.contents) === " " {
        i := i.contents + 1
      }
      let delim = ref("")
      while i.contents < n && !(" \t\n;&|()<>"->String.includes(at(i.contents))) {
        let d = at(i.contents)
        if d !== "'" && d !== "\"" {
          delim := delim.contents ++ d
        }
        i := i.contents + 1
      }
      heredocs->Array.push(delim.contents)
      i := i.contents - 1
    } else if c === "\n" {
      endCommand()
      // skip each pending heredoc's body, through its delimiter line
      heredocs->Array.forEach(delim => {
        let stop = ref(false)
        while !stop.contents && i.contents < n {
          let start = i.contents + 1
          let j = ref(start)
          while j.contents < n && at(j.contents) !== "\n" {
            j := j.contents + 1
          }
          let lineText = chars->Array.slice(~start, ~end=j.contents)->Array.join("")
          i := j.contents
          if lineText->String.trim === delim {
            stop := true
          }
        }
      })
      heredocs->Array.splice(~start=0, ~remove=heredocs->Array.length, ~insert=[])
    } else if ";&|()"->String.includes(c) {
      endCommand()
    } else if c === " " || c === "\t" {
      endWord()
    } else {
      word := word.contents ++ c
    }
    i := i.contents + 1
  }
  endCommand()
  commands
}

let isAssignment = t => RegExp.test(/^[A-Za-z_][A-Za-z0-9_]*=/, t)

// Drops what only wraps a command: VAR=value, env, time, exec, and `flox activate [...] --`.
let rec unwrap = words =>
  switch words {
  | [] => []
  | _ =>
    let head = words->Array.getUnsafe(0)
    if isAssignment(head) || head === "env" || head === "time" || head === "exec" || head === "command" {
      unwrap(words->tail(1))
    } else if head === "flox" && words->Array.get(1) === Some("activate") {
      switch words->Array.indexOf("--") {
      | -1 => []
      | k => unwrap(words->tail(k + 1))
      }
    } else {
      words
    }
  }

let rec commandTask = (words: array<string>): option<string> => {
  let words = unwrap(words)
  switch words->Array.get(0) {
  | None => None
  | Some("bash" | "sh" | "zsh") =>
    switch words->Array.indexOf("-c") {
    | -1 => None
    | k => words->Array.get(k + 1)->Option.flatMap(lineTask)
    }
  | Some("npx") =>
    let args = words->tail(1)
    switch firstArg(args) {
    | Some(tool) => toolTask(tool, args->tail(args->Array.indexOf(tool) + 1))
    | None => None
    }
  | Some("pnpm") =>
    let args = words->tail(1)
    switch firstArg(args) {
    | Some("exec" | "dlx" | "x") =>
      let k = args->Array.findIndex(a => a === "exec" || a === "dlx" || a === "x")
      let rest = args->tail(k + 1)
      switch firstArg(rest) {
      | Some(tool) => toolTask(tool, rest->tail(rest->Array.indexOf(tool) + 1))
      | None => None
      }
    | Some("run" | "run-script") =>
      let k = args->Array.findIndex(a => a === "run" || a === "run-script")
      args->tail(k + 1)->firstArg->Option.flatMap(pnpmScriptTask)
    | Some(sub) =>
      switch toolTask(sub, args->tail(args->Array.indexOf(sub) + 1)) {
      | Some(task) => Some(task)
      | None => pnpmScriptTask(sub)
      }
    | None => None
    }
  | Some("node") =>
    switch firstArg(words->tail(1)) {
    | Some(file) =>
      switch RegExp.exec(/(?:^|\/)src\/scripts\/([A-Za-z0-9_]+)\.res\.mjs$/, file) {
      | Some(m) =>
        let name = m->RegExp.Result.matches->Array.get(0)->Option.flatMap(x => x)->Option.getOr("")
        Some(scriptTask(name)->Option.getOr("the rake task that runs it (rake -T lists them)"))
      | None => None
      }
    | None => None
    }
  | Some(head) =>
    switch binName(head) {
    | Some(tool) => toolTask(tool, words->tail(1))
    | None => None
    }
  }
}
and lineTask = (line: string): option<string> => split(line)->Array.findMap(commandTask)

let main = () => {
  let input = ref("")
  Node.stdin->Node.setEncoding("utf8")
  Node.stdin->Node.onData(c => input := input.contents ++ c)
  Node.stdin->Node.onEnd(() => {
    let command = try {
      let json: {..} = Node.jsonParse(input.contents)
      let toolInput: Nullable.t<{..}> = json["tool_input"]
      switch toolInput->Nullable.toOption {
      | Some(ti) =>
        let c: Nullable.t<string> = ti["command"]
        c->Nullable.toOption
      | None => None
      }
    } catch {
    | _ => None
    }
    switch command->Option.flatMap(lineTask) {
    | Some(task) =>
      Console.error(
        `Run the project through rake, which builds what each step needs first. Use ${task}. rake -T lists the tasks.`,
      )
      Node.exit(2)
    | None => ()
    }
  })
}

main()
