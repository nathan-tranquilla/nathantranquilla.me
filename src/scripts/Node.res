// Node.js API bindings for build scripts

// fs module
@module("fs") external readFileSync: (string, string) => string = "readFileSync"
@module("fs") external writeFileSync: (string, string) => unit = "writeFileSync"
@module("fs") external mkdirSync: (string, {"recursive": bool}) => unit = "mkdirSync"
@module("fs") external existsSync: string => bool = "existsSync"

// path module
@module("path") @variadic external joinPath: array<string> => string = "join"
@module("path") external dirname: string => string = "dirname"

// url module
@module("url") external fileURLToPath: string => string = "fileURLToPath"

// process
@val external processEnv: dict<string> = "process.env"

// import.meta.url — no direct ReScript binding available
let importMetaUrl: string = %raw(`import.meta.url`)

// JSON helpers
@val external jsonParse: string => 'a = "JSON.parse"
@val external jsonStringify: 'a => string = "JSON.stringify"
@val external jsonStringify2: ('a, @as(json`null`) _, int) => string = "JSON.stringify"

// crypto module
type hash
@module("crypto") external createHash: string => hash = "createHash"
@send external hashUpdate: (hash, string) => hash = "update"
@send external hashDigest: (hash, string) => string = "digest"

let sha256Hex = (s: string) => createHash("sha256")->hashUpdate(s)->hashDigest("hex")

// child_process module
type execOptions = {
  encoding: string,
  maxBuffer?: int,
  stdio?: array<string>,
}
@module("child_process")
external execFileSync: (string, array<string>, execOptions) => string = "execFileSync"

// more of the path module
@module("path") external relativePath: (string, string) => string = "relative"
@module("fs") external realpathSync: string => string = "realpathSync"

// process: exit, argv and stdin
@val external exit: int => 'a = "process.exit"
@val external argv: array<string> = "process.argv"
type readable
@val external stdin: readable = "process.stdin"
@send external setEncoding: (readable, string) => unit = "setEncoding"
@send external onData: (readable, @as("data") _, string => unit) => unit = "on"
@send external onEnd: (readable, @as("end") _, unit => unit) => unit = "on"

// `key in obj`, as JavaScript tests it
let hasKey: (dict<'a>, string) => bool = %raw(`(obj, key) => key in obj`)

// JavaScript's Number(x): "" is 0, "12abc" is NaN
@val external toNumber: string => float = "Number"

// The message of whatever was thrown, as `err.message` reads it (undefined for a non-Error).
@get external errorMessage: JsExn.t => string = "message"

// child_process.execSync, through a shell: captured output, or inherited/ignored stdio
type execSyncOptions = {
  encoding?: string,
  cwd?: string,
  stdio?: string,
  env?: dict<string>,
}
@module("child_process") external execSync: (string, execSyncOptions) => string = "execSync"
@module("child_process") external execSyncNoOutput: (string, execSyncOptions) => unit = "execSync"

// os module
@module("os") external tmpdir: unit => string = "tmpdir"

// URLs, and fs calls that take one (a file URL) in place of a path
type url
@new external makeUrl: (string, string) => url = "URL"
@module("fs") external readUrlSync: (url, string) => string = "readFileSync"
type buffer
@module("fs") external writeUrlSync: (url, buffer) => unit = "writeFileSync"
