// Bindings for the parts of sharp (image processing) the scripts use.
type t
type resizeOptions = {fit: string}
type bufferOptions = {resolveWithObject: bool}
// `data` is a Node Buffer, read here by index like an array of bytes.
type output = {data: array<int>}

@module("sharp") external make: string => t = "default"
@send external removeAlpha: t => t = "removeAlpha"
@send external resize: (t, int, int, resizeOptions) => t = "resize"
@send external raw: t => t = "raw"
@send external toBuffer: (t, bufferOptions) => promise<output> = "toBuffer"
