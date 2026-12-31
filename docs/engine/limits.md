---
reference:
  group: concept
  order: 6
  keys: [limits]
  summary: "How large a document may be: the limits a host can set, and the ones nothing can."
---

# Limits

The engine reads documents it does not trust, so each thing that can grow has
a limit. This page lists the limits the program that runs the engine (the
host) can set, then the ones that are fixed, with the reason.

## Limits a host can set

A value is a whole number from 1 to the largest value. A limit the host does
not set keeps its default.

The command line sets them with a flag for each
([below](#on-the-command-line)), the MCP server takes the same flags when it
starts ([below](#in-the-mcp-server)), a program that calls the C ABI passes them
with each call ([below](#in-the-c-abi)), a web page gives them to the browser
engine ([below](#in-the-browser)), and a Rust program uses
`shojiku_authoring::Limits`. Every SDK has a setting ([below](#in-the-sdks)).
The Designer uses the defaults: with those, make the document smaller, for
example by splitting it or using smaller images.

<!-- rf:table:start limits#settable (generated from the `limits.rs` of each crate — edit it, then `make reference:generate`) -->
| Key | Default | Largest value | Hosts | What it limits |
| --- | --- | --- | --- | --- |
| `maxTemplateBytes` | 16,777,216 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The largest template, in bytes. Its text with aliases expanded may be as many bytes. |
| `maxDefinitionsBytes` | 16,777,216 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The largest definitions, in bytes. Their text with aliases expanded may be as many bytes. |
| `maxParamsBytes` | 16,777,216 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The largest params, in bytes. Their text with aliases expanded may be as many bytes. |
| `maxInputDepth` | 120 | 120 | `cli`, `mcp`, `capi`, `wasm` | The most lists and mappings, one inside the other, a template, definitions or params may nest. It can only be lowered. |
| `maxInputNodes` | 4,000,000 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most keys, values, lists and mappings a template, definitions or params may hold, with aliases expanded. |
| `maxInputAliasEvents` | 100,000 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most events (a value, a key, the start or the end of a list or a mapping) the aliases of a template, definitions or params may repeat in all. |
| `maxSchemaDepth` | 16 | 64 | `cli`, `mcp`, `capi`, `wasm` | The most objects and arrays, one inside the other, definitions may declare. |
| `maxSchemaNodes` | 4,096 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most fields definitions may declare, objects, arrays and the items of arrays included. |
| `maxSchemaEnumValues` | 256 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most values the `enum` of one field may list. |
| `maxSchemaDisplayFormats` | 256 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most formats the `displayFormats` of one field may list. |
| `maxSchemaKeyPathChars` | 1,000 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The longest key path of definitions (`order.lines.name`), in characters. |
| `maxPages` | 500 | 4,294,967,294 | `cli`, `mcp`, `capi`, `wasm` | The most pages one document may have. |
| `maxListEntries` | 1,000 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most entries one list draws; the entries past it are counted in the list's overflow line. |
| `maxImageBytes` | 8,388,608 | 2,147,483,647 | `cli`, `mcp`, `capi`, `wasm` | The most bytes one image may have: a file, the decoded payload of a data URI, or SVG markup in the source string. |
| `maxImagePixels` | 40,000,000 | 178,956,970 | `cli`, `mcp`, `capi`, `wasm` | The most pixels, width times height, one raster image may have. The decoder of a format can have a lower limit of its own, which this one does not raise. |
| `maxSvgNodes` | 10,000 | 4,294,967,295 | `cli`, `mcp`, `capi`, `wasm` | The most elements read from one SVG image, counting groups and the elements that are skipped. |
| `maxCellImages` | 1,000 | 1,000,000 | `cli`, `mcp`, `capi`, `wasm` | The most images loaded for the cells of one template, over all its tables and repeats. An image that several rows name counts once for each. One that the decoder of its format refuses counts at most once, however many rows name it. |
| `maxPreviewPixels` | 64,000,000 | 536,870,911 | `cli`, `mcp`, `capi`, `wasm` | The most pixels one page of a preview may have: its width times its height, each the page size in points times the scale, rounded up. |
| `maxInlineBytes` | 524,288 | 4,294,967,295 | `mcp` | The most bytes one source passed inline in a tool call may have. The request that carries it is held to `maxLineBytes`, so raise both. |
| `maxLineBytes` | 1,048,576 | 4,294,967,295 | `mcp` | The most bytes one request may have, as the line of JSON that carries it. |
| `maxRequestBytes` | 4,194,304 | 4,294,967,295 | `capi` | The most bytes one request may have, as the JSON that carries the sources. |
<!-- rf:table:end -->

The same list is in the output of `shojiku capabilities`, as `limits`
(capability key `capabilities.limits`): `key`, `default`, `most` (the largest
value), `description` and `hosts`, the hosts that accept the key. `hosts` holds
`cli`, `mcp`, `capi` or `wasm`. The Ruby, Python, .NET, Java and JS SDKs use
`capi`; the PHP and Go SDKs use `cli`. A reader ignores a word it does not know.

Before you raise one:

- The largest value is a range, not a promise that a document of that size
  fits in memory. The host that raises a limit answers for the memory and the
  time a document takes.
- A GIF or a WebP is decoded once when the document is prepared, to see that
  it can be drawn, and again when it is drawn. So a higher `maxImagePixels`
  costs time and memory in `inspect` too, not only in a PDF or a preview.
- Do not raise `maxInputAliasEvents` for documents you do not trust. It is what
  keeps a small document from becoming a very large one.
- Running out of memory can stop the whole process instead of giving an error.
  A service that raises limits should give the engine a process with a memory
  limit of its own.

## On the command line

`validate`, `formats`, `inspect`, `render` and `preview` take a flag for each
limit, which is its key in lower case with hyphens:

```sh
shojiku render --templates templates.yml --params params.json \
  --max-pages=1000 --output out.pdf
```

`--limit KEY=VALUE` sets the same limit under the key itself, and can be given
more than once: `--limit maxPages=1000 --limit maxListEntries=5000`. A program
that reads the keys from `capabilities` can pass them on in this form.

- Each of these commands takes every limit, so one list of flags does for all of
  them. A limit the command does not use changes nothing: `validate` makes no
  pages, so `--max-pages` has no effect on it.
- An unknown key, a value outside the range, a value of `--limit` that is not a
  whole number and a limit given twice, in either form, are refused before any
  file is read. The command prints the mistakes on one line, in the order given
  and cut at 400 characters, and ends with exit code 1. In the `--report` of
  `render` the `failure` has the `class` `usage` and the `kind` `invalid_limit`.
- A flag that does not exist, a limit's own flag whose value is not a whole
  number (`--max-pages=many`), is negative or does not fit in 64 bits, and a
  `--limit` with no `=` end with exit code 2, like any other wrong flag, and
  write no report.

`shojiku render --help` lists the flags with the default and the largest value
of each; `-h` leaves them out. Capability key: `cli.limits`.

## In the MCP server

`shojiku-mcp` takes the same flag for each limit when it starts, and two more
for what a client sends to it:

```sh
shojiku-mcp --max-pages=1000 --max-inline-bytes=2097152 --max-line-bytes=8388608
```

- The limits hold for every call until the server ends. No argument of a tool
  sets one: the client that calls the tools is what the limits guard against.
- A value outside the range, one that is not a whole number, a limit given twice
  and a flag that does not exist stop the server from starting. It prints what
  is wrong and ends with exit code 2.
- `maxInlineBytes` is for a source passed as text (`template`, `definitions` or
  `params`), each on its own. A source passed as a path (`templatePath`) is not
  held to it. Both are held to the size limit of the document
  (`maxTemplateBytes` and the like).
- **Raise `maxLineBytes` together with `maxInlineBytes`.** A call is one line of
  JSON that holds all its inline sources, and text is longer in JSON: a line
  break or a `"` takes 2 bytes, and a client that writes `\uXXXX` uses 6 bytes
  for a character. Give the line more than the sources together. `maxLineBytes`
  holds for every request, `initialize` too.
- The `capabilities` tool answers `effective` too, the value in effect of each
  limit the server takes, so an agent can see what it may send. The descriptions
  of the inline arguments in `tools/list` have the `maxInlineBytes` and the
  `maxLineBytes` in effect.
- The preview tool answers at most 20 pages at a time, whatever `maxPages` is.
  Pass `page` for one page of a longer document.

`shojiku-mcp --help` lists the flags; `-h` leaves them out. Capability key: `mcp.limits`.

## In the C ABI

The operations that read a document (`validate`, `render` and `preview`) each
have a second function, with `_with` at the end of its name. It takes a JSON
object of options before the request:

```c
const char *options = "{\"limits\":{\"maxPages\":1000,\"maxRequestBytes\":8388608}}";
shojiku_render_with((const uint8_t *)options, strlen(options),
                    request, request_len, &result);
```

- The options are an argument of their own, and the request has no key for them:
  whoever sends the document could set its own limits there. A request with
  `limits` is refused. Do not build the options from what comes with a document.
- Each `_with` operation takes every key; one it does not use changes nothing.
- `maxRequestBytes` is for the request itself, which holds the sources as JSON
  text. Give it more than the sources together: text is longer in JSON.
- A call without options (a null pointer), and a call of the function without
  `_with`, runs under the defaults.
- Wrong limits are a non-zero status, with an error of the `kind`
  `invalid_limit` whose message lists the mistakes in the order given, cut at
  400 characters. The request is not read then.
- The Node.js addon has `renderWith(options, request)` with the same two
  arguments.

The header, `shojiku.h`, has the details. Capability key: `capi.limits`. A
library without that key does not have these functions.

## In the SDKs

A client takes the limits when it is built, and keeps them for every document it
makes:

```ruby
Shojiku::Client.new(templates: "app/templates", limits: { max_pages: 1000 })
```

| SDK | For one client | For every client |
| --- | --- | --- |
| Ruby | `limits: { max_pages: 1000 }` | `config.limits = …` |
| Python | `limits={"max_pages": 1000}` | `configure(limits=…)` |
| .NET | `limits: new Dictionary<string, long> { ["maxPages"] = 1000 }` | `config.Limits = …` |
| Java | `.limits(Map.of("maxPages", 1000L))` | `config.withLimits(…)` |
| JS | `limits: { maxPages: 1000 }` | `configure({ limits: … })` |
| PHP | `limits: ['maxPages' => 1000]` | `Configuration::configure(['limits' => …])` |
| Go | `WithLimits(map[string]int64{"maxPages": 1000})` | `Configure(WithLimits(…))` |

- The limits are the application's. Do not take them from what comes with a
  document.
- The limits of a client replace the configured ones as a whole set, so a limit
  left out is at its default and an empty set resets them all.
- A wrong key or value is the SDK's usage error at the first document, with
  every mistake in its message, cut at 400 characters. In Ruby, Python and JS, a
  `limits` that is not a map, or that JSON cannot hold, is one when the client is
  built. In PHP so is a value that is not an integer (`'1000'`, `true`), and in
  PHP and Go a key that a command line cannot carry: one with `=` or a null byte
  in it, one that is not UTF-8, or one over 1,000 bytes.
- Signing and verifying do not use the limits.
- Not every limit makes the result a failure: see
  [what happens past a limit](#what-happens-past-a-limit).
- Ruby, Python, .NET, Java and JS load the engine library. They take the keys
  whose `hosts` has `capi`; Ruby and Python spell them in snake case. Sources
  over `maxRequestBytes` are a usage error, also in a client that sets no limits.
  With an engine library that lacks `capi.limits`, a client that sets limits gets
  the ABI mismatch error at the first document. A client that sets none works as
  before.
- PHP and Go run the command line. They take the keys whose `hosts` has `cli`,
  and need one with the capability key `cli.limits`. With an older one, a client
  that sets limits gets `IncompatibleEngineException` (PHP) or
  `ErrIncompatibleEngine` (Go) from the first document. A client that sets none
  works as before.

## In the browser

`setLimits` of the browser engine takes an object of the limits:

```js
engine.setLimits({ maxPages: 1000 });
```

- The limits hold for every call after it. Each call of `setLimits` replaces the
  whole set, so a limit left out is back at its default and `{}` resets them all.
- A wrong limit throws an error with the `code` `invalid_limit`. Its `message`
  lists the mistakes in the order given, cut at 400 characters; its `args` are
  for the first one: the `key`, and for a value out of the range also `given`
  and `most`. The limits stay as they were.
- Only a plain object is accepted. Anything else, such as a `Map`, throws an
  error with the same `code`, and its `args` are empty.
- The browser engine has no limits of its own. It returns at most 20 pages of
  raw pixels at a time, whatever `maxPages` is.
- When a browser runs out of memory the engine stops, and the page has to load it
  again. The largest value of a limit does not take that into account.

Capability key: `wasm.limits`. Without it the method does not exist.

## What happens past a limit

- **A document over a limit is not read** (`parse_error`). It holds for the
  keys that start with `maxTemplate`, `maxDefinitions`, `maxParams`,
  `maxInput` and `maxSchema`.
- **More pages than `maxPages`** is an error (`page_overflow`), and no document
  is returned.
- **List entries past `maxListEntries`** are not drawn; the list's
  `overflowText` counts them. No diagnostic is reported.
- **An image over `maxImageBytes`, `maxImagePixels` or `maxSvgNodes`** is
  refused: an error for a template `src:` (`invalid_image_asset`), a warning
  for a value of the params (`invalid_image_data`).
- **Cell images past `maxCellImages`** are skipped. One warning says so
  (`cell_image_assets_capped`), and each image left out where it would be drawn
  is a `missing_asset` warning too.
- **A preview page over `maxPreviewPixels`** makes the preview fail. A lower
  `scale` makes the page smaller.
- **An inline source over `maxInlineBytes`, or a line over `maxLineBytes`**, is
  a JSON-RPC error of the MCP server (`-32602` and `-32700`). The server goes on
  with the next line. The error for a line has no `id`, because the line was not
  read.
- **A request over `maxRequestBytes`** is the status `SHOJIKU_ERR_TOO_LARGE` of
  the C ABI, and is not read.

The diagnostic has the key of the limit as `args.setting` and the value in
effect as `args.max`. The one-line text of the diagnostic ends with the key,
such as `` (`maxPages`) ``, and so does the one-line error for a document that
is not read, for a preview page over the limit or for what is sent to the MCP
server or the C ABI. None of them names a key when the limit is fixed or already
at its largest value. A `parse_error` then has no `args.max` either, which is so
by default for `maxInputDepth`; the other codes keep it at the largest value. An
image can also be over a fixed limit of its decoder
([below](#when-another-limit-comes-first)), which raising the key does not
change. Capability key: `diagnostics.args.setting`.

## When another limit comes first

- An image in the params as a `data:` URI is part of the params, so it counts
  towards `maxParamsBytes` too. A `data:` URI is about a third larger than the
  image.
- The text of a document with its aliases expanded is held to the size limit of
  that document, and so is the text under its anchors. Up to twice
  `maxInputAliasEvents` values may be under anchors.
- A document inside a request is held to the size limit of the host too: for
  the MCP server `maxInlineBytes` and `maxLineBytes`, for the C ABI
  `maxRequestBytes`, also in an SDK that uses it.
- `maxInputDepth` counts the lists and mappings of the file itself. One level
  of `properties` takes two of them and one level of `items` takes one, so
  deep definitions can go over it before they go over `maxSchemaDepth`:
  definitions made only of nested objects can have 59 levels, whatever
  `maxSchemaDepth` is.
- One key written as `key: value` has at most 1,024 characters, its quotes
  included, and a `key:` of a template at most 1,000
  ([template.md](template.md#limitations)), whatever `maxSchemaKeyPathChars`
  is.
- The decoder of an image format has limits of its own: a JPEG of at most
  16,384 px on a side, a GIF of at most 12,500,000 px, and a PNG each of whose
  rows, with its color profile and text, is at most 64 MiB
  ([image.md](image.md)). An image over one is refused with the same codes as
  an image over `maxImagePixels`, but without `setting`: no setting raises
  them.
- A PDF over 64 MiB is made, but the C ABI, and the SDKs that use it, refuse to
  sign or verify it.

## Limits that cannot be set

| Limit | Why it is fixed |
| --- | --- |
| `maxInputDepth` above its default, `maxSchemaDepth` above 64, 32 levels of containers, 32 levels of SVG groups | the engine follows nested parts one level at a time, so how deep they go has to have an end |
| 1,024 namespace declarations (`xmlns`) in one SVG, 256 other attributes on one element, 256 bytes in one namespace name | they bound the work of the XML reader before `maxSvgNodes` can count anything; most drawings have far fewer |
| 1,000,000 array elements looked at for a cell image, with or without an image | it bounds the walk over the params, not the images; `cell_image_assets_capped` then has this number as `max` and no `setting` |
| 1,000 errors and 1,000 warnings from each check, 1,000 `svg_unsupported` warnings for one SVG | the report stays short enough to read; it says when there are more ([diagnostics.md](diagnostics.md)) |
| Counts inside a template: 256 named styles, formats, spans of a text and bindings of an item, 64 grid tracks, 4,096 cells of a `char_grid`, and the others each page names | they are part of what a template may say, so the same template is accepted everywhere |
| 1,000,000 pt for a length, 14,400 pt for a side of the page | what is drawn stays within the numbers the output formats hold |
| 1,024 bytes in a QR code, 2,048 bytes in a link | the params choose the value, and one item adds no more than this to the page |
| The size of what is sent to the C ABI beside a request: 64 KiB for the options and 64 MiB for a PDF to sign or verify | it belongs to the host and not to the document |

## Limitations

- A limit is for one document. What several renders at the same time use
  together is for the host to bound.
- A host that builds the image store itself (Rust's `AssetsInput::Prebuilt`)
  is not held to the image limits.
- The numbers other pages give for these limits are the defaults.

## See also

- [diagnostics.md](diagnostics.md) — every code, and the arg `setting`
- [flow.md](flow.md) — how a document becomes pages
- [image.md](image.md) — image sources and the SVG subset
- [definitions.md](definitions.md) — what definitions may declare
