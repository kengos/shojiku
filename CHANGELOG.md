# Changelog

Notable changes to Shojiku, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Every published version ships as one set — the engine, the CLI, the
Docker image and all seven SDKs carry the same version number, so an
entry here applies to whichever of them you use unless it says otherwise.
A release's [GitHub Release](https://github.com/kengos/shojiku/releases)
page carries the same notes with the install instructions and the
platform binaries.

## [Unreleased]
### Added

- **Every SDK can read a template's definitions from a file you name.** One
  name, such as `definitions.json`, holds for the whole template root, in
  place of `definitions.yml`. Once you name a file, every template must have
  it: a template without it is a failed result (`definitions_unreadable`),
  and so is a file that is a link out of the template root
  (`definitions_escapes_root`). A link inside the root works, so templates
  can share one file. A name no template could use, such as
  `../definitions.yml`, is a usage error when the client is built. If you do
  not set it, the file is `definitions.yml`, and a template may leave it
  out.
  - Ruby: `definitions_file:` in `Client.new` and `Shojiku.configure`.
  - Python: `definitions_file=` in `Client` and `shojiku.configure`.
  - JS: `definitionsFile` in `new Client` and `configure`.
  - .NET: `definitionsFile:` in `new ShojikuClient`,
    `config.DefinitionsFile` in `Configuration.Configure`. Applications need
    recompiling, because the constructor has a new last parameter.
  - Java: `definitionsFile(…)` on the client builder,
    `config.withDefinitionsFile(…)` in `Configuration.configure`. The public
    record `Config` has a new last component, so code that calls `new
    Config(…)` no longer compiles, and code already compiled against the old
    constructor fails when it runs; use the `withXxx` methods.
  - PHP: `definitionsFile:` in `new Client`, `['definitionsFile' => …]` in
    `Configuration::configure`.
  - Go: `WithDefinitionsFile(…)` in `NewClient` and `Configure`.

- **`invalid_size_bound` warning.** A negative `minWidth`, `maxWidth`,
  `minHeight` or `maxHeight` is now reported, and ignored (see Changed).

- **Rust: the limits on the documents read, pages, list entries, images and
  the PNG preview can be set.**
  `shojiku_authoring::Limits::from_pairs([("maxPages", n)])` makes the limits.
  `load_sources`, `load_template` and `validate_strings` take `limits.input`,
  and `prepare` takes the whole in `PrepareCtx.limits`. A value is from 1 to
  the largest value of its key, and a key left out keeps its default, which is
  the number used before:

  | Key | Default | Largest value |
  | --- | --- | --- |
  | `maxTemplateBytes` | 16,777,216 | 4,294,967,295 |
  | `maxDefinitionsBytes` | 16,777,216 | 4,294,967,295 |
  | `maxParamsBytes` | 16,777,216 | 4,294,967,295 |
  | `maxInputDepth` | 120 | 120 |
  | `maxInputNodes` | 4,000,000 | 4,294,967,295 |
  | `maxInputAliasEvents` | 100,000 | 4,294,967,295 |
  | `maxSchemaDepth` | 16 | 64 |
  | `maxSchemaNodes` | 4,096 | 4,294,967,295 |
  | `maxSchemaEnumValues` | 256 | 4,294,967,295 |
  | `maxSchemaDisplayFormats` | 256 | 4,294,967,295 |
  | `maxSchemaKeyPathChars` | 1,000 | 4,294,967,295 |
  | `maxPages` | 500 | 4,294,967,294 |
  | `maxListEntries` | 1,000 | 4,294,967,295 |
  | `maxImageBytes` | 8,388,608 | 2,147,483,647 |
  | `maxImagePixels` | 40,000,000 | 178,956,970 |
  | `maxSvgNodes` | 10,000 | 4,294,967,295 |
  | `maxCellImages` | 1,000 | 1,000,000 |
  | `maxPreviewPixels` | 64,000,000 | 536,870,911 |

  `maxInputDepth` can only be lowered. Because of it, definitions made only of
  nested objects can have 59 levels, whatever `maxSchemaDepth` is. Do not raise
  `maxInputAliasEvents` for documents you do not trust: it is what keeps a
  small document from expanding into a very large one. An image written in the
  params as a `data:` URI counts into `maxParamsBytes` too.

  What a limit does is as before. A diagnostic's `max` is the value in
  effect, except that `cell_image_assets_capped` gives 1,000,000 when that
  many array elements were looked at for an image. The decoder of an image
  format can have a lower limit of its own than `maxImagePixels`, which a
  higher value does not raise. A preview page of more pixels than
  `maxPreviewPixels` is `RenderPngError::TooManyPixels`. An asset store the
  host built itself (`AssetsInput::Prebuilt`) is not held to the image limits.

  `Limits::from_json_pairs` reads the same pairs as JSON values,
  `Limits::specs()` lists every key with its default and largest value, and a
  refused pair is a `LimitError` (unknown key, not a whole number, given
  twice, out of range); all of them come back together, in the order given. A
  JSON value must be written as an integer: `1000.0`, `1e3` and a number past
  `u64::MAX` are not whole numbers here. `shojiku_core::InputLimits`, `shojiku_layout::LayoutLimits`,
  `shojiku_image::ImageLimits` and `shojiku_render_png::PngLimits` hold the
  same limits for a caller of `parse_template_with`,
  `parse_definitions_with`, `parse_params_with`, `layout`, `prepare_assets` and `render_png`. A
  largest value is a range, not a promise that a document of that size fits in
  memory: the host that raises a limit answers for the memory. The CLI and the
  MCP server have flags, the C ABI has an argument, the browser engine has a
  method, and every SDK has a setting (next entries).
- **CLI: a flag for each limit.** `validate`, `formats`, `inspect`, `render` and
  `preview` take `--max-pages=1000` and a flag like it for every key of the
  table above, and `--limit KEY=VALUE` (repeatable), which names the key itself:
  `--limit maxPages=1000`. Every one of these commands takes every limit, and
  one the command does not use changes nothing. An unknown key, a value out of
  range and a limit given twice are refused before any file is read, together on
  one line of at most 400 characters, with exit code 1; `--report` gives them as
  class `usage`, kind `invalid_limit`. A value of a limit's own flag that is not
  a whole number, is negative or does not fit in 64 bits is exit code 2 with no
  report. `--help` lists each flag with its default and largest value
  (capability `cli.limits`).
  - Rust: `ValidateArgs`, `FormatsArgs` and `RenderishArgs` of `shojiku_cli`
    have a new public field `limits` (`LimitArgs`), so code that builds one
    needs it. `CliError` has a new variant `InvalidLimit`, so a `match` without a
    `_` arm needs it.
  - Rust: `shojiku-authoring` has a new feature `clap`, off by default, with
    `limits::flags`: a clap flag for each limit, and the values a command line
    gave them. Without it, `LimitRow::flag` and `LimitRow::flag_help` give the
    flag of a limit and its help text, and `limits::refusals` puts a list of
    `LimitError` on one line.
- **MCP server: a flag for each limit, given when it starts.** `shojiku-mcp
  --max-pages=1000` and a flag like it for every key of the table above, and two
  for what a client sends, which were fixed before: `--max-inline-bytes` for one
  source passed as text (`maxInlineBytes`, default 524,288) and
  `--max-line-bytes` for one request (`maxLineBytes`, default 1,048,576), each at
  most 4,294,967,295. Raise the second together with the first, because a
  request holds the inline sources. No tool argument sets a limit. A wrong flag
  stops the server from starting, with exit code 2. The `capabilities` tool has a
  new `effective`, the value in effect of each of these limits, and `limits` lists
  the two new keys on every host (capability `mcp.limits`). The descriptions of
  the inline arguments in `tools/list` have the values in effect of the two.
  - Rust: `Limits::values` gives each limit with its value in effect, and
    `limits::rows` and `limits::values` do the same for a table of a host's own.
- **C ABI: limits for each call, apart from the request.**
  `shojiku_validate_with`, `shojiku_render_with` and `shojiku_preview_with`
  take a JSON object of options, `{"limits": {"maxPages": 1000}}`, before the
  request: every key of the table above, and `maxRequestBytes`, the most bytes
  of the request, which was fixed at 4 MiB before (still the default; at most
  4,294,967,295). A null pointer means no options. Wrong limits are
  `SHOJIKU_ERR_INVALID_REQUEST` with the kind `invalid_limit`, the mistakes
  together in one message of at most 400 characters, and the request is not
  read. A `limits` key inside the request is
  refused, as before. The other functions and `shojiku_abi_version` are as
  before (capability `capi.limits`).
  - Node.js addon: `renderWith(options, request)` does the same for a render.
- **Ruby, Python, .NET, Java and JS: a `limits` setting.** It sets the limits
  of every render of a client, with every key of the table above and
  `maxRequestBytes`. A client's own set replaces the configured one as a whole.
  A wrong key or value is a usage error at the first render, with the engine's
  message. In Ruby, Python and JS, a `limits` that is not a map, or that JSON
  cannot hold, is one when the client is built. A client that sets `limits`
  needs an engine library of this release or a newer one (`capi.limits`): with
  an older one its renders raise the ABI mismatch error.
  - Ruby: `limits: { max_pages: 1000 }` in `Client.new`, `config.limits` in
    `Shojiku.configure`.
  - Python: `limits={"max_pages": 1000}` in `Client` and `shojiku.configure`.
  - JS: `limits: { maxPages: 1000 }` in `new Client` and `configure`.
  - .NET: `limits:` in `new ShojikuClient`, a dictionary of `string` to `long`,
    and `config.Limits` in `Configuration.Configure`. Applications need
    recompiling, because the constructor has a new last parameter.
  - Java: `limits(Map.of("maxPages", 1000L))` on the client builder,
    `config.withLimits(…)` in `Configuration.configure`. The public record
    `Config` has a new last component, so code that calls `new Config(…)` must
    be changed; use the `withXxx` methods.
- **Browser engine: `setLimits`.** `engine.setLimits({ maxPages: 1000 })` sets
  the limits for the calls that follow, with every key of the table above. It
  replaces the whole set, and `setLimits({})` is the defaults. A wrong limit
  throws an error with the code `invalid_limit`, the mistakes together in one
  message of at most 400 characters and the first one in `args` (`key`, and
  `given` and `most` for a value out of range), and the limits stay as they were.
  Anything but a plain object is refused with the same code and empty `args`
  (capability `wasm.limits`). The Designer does not use it yet.
- **PHP and Go SDKs: limits for a client.** PHP: `limits: ['maxPages' => 1000]`
  in `new Client` and `Configuration::configure`. Go:
  `WithLimits(map[string]int64{"maxPages": 1000})` in `NewClient` and
  `Configure`. They take the keys the CLI takes. The limits of a client replace
  the configured ones as a whole. An unknown key and a value out of range are a
  `UsageException` or an `ErrUsage` error from the first document. When the
  client is built, so are a key that a command line cannot carry and, in PHP, a
  value that is not an integer, such as `'1000'` or `true`. With an engine
  without `cli.limits`, a client that sets limits gets
  `IncompatibleEngineException` (PHP) or `ErrIncompatibleEngine` (Go) from the
  first document. A client that sets none works as before.
- **A diagnostic about a limit says which setting raises it.** `page_overflow`,
  `cell_image_assets_capped`, the `parse_error` of a document over a limit,
  and the `invalid_image_asset` or `invalid_image_data` of an image over one
  have a new arg `setting`, such as `maxPages`, and the `parse_error` and the
  image codes also a new `max`, the value in effect. `setting` is absent when
  the limit is fixed or already at its largest value (capability
  `diagnostics.args.setting`). A `parse_error` without `setting` has no `max`
  either. Codes, severities and messages are as before.
- **A reference page for the limits**, `docs/engine/limits.md`: each limit a
  host can set, with its default and largest value, what happens past it, and
  the limits that cannot be set, with the reason.
- **`capabilities` lists the limits a host can set.** Its JSON has a new
  `limits`: for each, the `key`, the `default`, the largest value (`most`), a
  `description` and the `hosts` that accept it (`cli`, `mcp`, `capi` or
  `wasm`) (capability `capabilities.limits`).
  It is the same from the CLI, the MCP tool, the C ABI, Node.js and the
  browser. The `engine` block of `inspect` does not have it.
- **Rust: `shojiku_authoring::capabilities` is what `run_capabilities` writes
  as JSON**, a `Capabilities` of the `EngineInfo` and a list of `LimitEntry`.
- **Rust: `shojiku_core::limit::setting` gives the key that raises a limit**
  of a table for a value in effect, `Diagnostic::with_setting` puts it on a
  diagnostic, and `limit::setting_suffix` is how a line of text ends with it.
- **Rust: `shojiku_authoring::fs::read_source` reads the file of a template,
  definitions or params (`Input`) no further than its limit in
  `InputLimits`.** `Pipes` says whether a pipe is read, and `SourceError` is an
  I/O error or the `CoreError` the parse gives for the size.
  `shojiku_core::CoreError::too_large` makes that error for a host that
  compares a size before it reads.
- **Rust: a table of limits is a type a host can write.**
  `shojiku_core::limit` has the row type `LimitSpec` (built with
  `LimitSpec::new`, read with `value`), the trait `Table` (`set`, `has`) and
  the one check of a value, `limit::set`, which answers `Set`
  (`Set::or_else` asks the next table when this one has no such key).
  `shojiku_authoring::limits::from_pairs::<T>` and `from_json_pairs::<T>`
  check a host's pairs against any `T: Table + Default`, so a host with
  limits of its own puts them in a struct beside `Limits` and has the same
  check read both; `Limits::from_pairs` is that check over the engine's
  limits alone.

- **`shojiku_core::yaml`, one door for reading YAML in the Rust crate.**
  While it reads a document it refuses an oversize input, nesting past 120
  levels, a mapping key that is not a string or appears twice, a NaN or
  infinite number, a local YAML tag (`!name`) and aliases that replay more
  than 100,000 events, and it hands back the engine's own `Value` tree. Its
  `to_string` writes a value out as YAML.

- **The key catalog now says what each style key does, not only what it
  accepts.** `catalog.schema.json` states each `Style` key's initial value,
  whether it inherits, and the bounds the engine holds a number to; which
  style keys change each item type's output; which values name an item id,
  a named style, a format, a data key or a font; and which capability key an older
  engine would lack. A tool building a property panel or checking a
  template reads them from the same document as the shapes, so it no longer
  has to copy them from the engine by hand. They are `x-shojiku-*` keywords
  a validator ignores, plus `minimum`/`maximum` on the numeric keys; no
  `default` is written, since a form generator would copy it into the
  template and stop the key inheriting.
- **The key catalog states that `borderRadius` is 0 or more.**
  `catalog.schema.json` has `minimum: 0` on it, and the `maximum` of every
  length. The engine still accepts a
  negative radius, warns `invalid_border_radius` and draws square corners.
- **The key catalog marks colours and fractions, and a list's overflow
  line.** A value whose JSON type does not say what it means now carries
  `x-shojiku-value-kind`: `color` on the `#rrggbb` strings (`color`,
  `backgroundColor`, each form of `borderColor`, a line's `color`) and
  `fraction` on the two 0–1 opacities.
  A property panel can offer a colour picker or show a percentage without
  keeping its own table of key names. A list's `overflowText` now states
  its initial value, `+{count}`, the same text the engine draws when it is
  unset.
- **The key catalog states the unset value of keys outside `Style` too.**
  64 more keys carry `x-shojiku-initial`, such as a table's `cellPadding`
  (4), `row.minHeight` (24), `page.margin` (25) and a band's `repeat`
  (`every_page`), so an editor can show the value in effect for a key the
  template leaves out. A key with no single unset value, such as
  `columnGap` (it takes `gap`) or `box.w`, carries none.
- **The key catalog says where a style key has no effect or a smaller one.**
  An editor can hide or explain a setting that has no effect of its own:
  `textOrientation` and `textCombineUpright` act in vertical text only
  (`x-shojiku-effective-when`), as `hangingPunctuation` does on a text with
  `spans` (`x-shojiku-style-effective-when`); `textOverflow: shrink`
  and `ellipsis` on a text with `spans`, and `textCombineUpright: all` on a
  `char_grid`, are drawn like the key's
  initial value (`x-shojiku-inert-values`); the `opacity` of a `container`, a
  repeated cell or card, a table column's `cell` and a `qr_code` leaves the
  content opaque (`x-shojiku-decoration-only`); a `char_grid` inherits no
  `fontSize` or `textAlign` (`x-shojiku-not-inherited`); and `rect`,
  `ellipse` and `checkbox` ignore `box.padding`
  (`x-shojiku-ignores-padding`).
- **The key catalog gives the capability of single values and of style keys on
  one item type.** An editor that talks to an older engine can leave out a
  value it would refuse, such as `lineBreak: strict`, `fit: cover` or
  `borderStyle: dashed` (`x-shojiku-value-capabilities`), and a style key it
  would ignore on one item type, such as `opacity` on an `image` or
  `writingMode` on a `list` (`x-shojiku-style-capabilities`).
- **The key catalog covers the styles inside a table.** The `style` of a
  table's `header`, of a `headerGroups` entry, of `row`, `alternateStyle` and a
  `conditionalStyles` entry, and of a column now says which style keys it takes,
  what an unset one draws, and what an older engine lacks. A column's keys
  depend on what its cells hold, so a `qr_code` or `image` column has its own
  list (`x-shojiku-style-when` on `type`), and so has a column with a `cell`.
  The `opacity` of a body row, of `alternateStyle`, of a `conditionalStyles`
  entry and of a `qr_code` column is marked as leaving the cells and the codes
  opaque (`x-shojiku-decoration-only`).
- **The key catalog says where an unset style key is looked up next.**
  `x-shojiku-style-below` lists, for each style key of an item or a table's
  layer, the layers the engine looks at in order. A text column's `textAlign`
  has two lists: its cells look at the body row next, its label at the header
  row.
- **The key catalog lists the units a length takes.** `x-shojiku-units` is on
  `Length` and on the new `SpacingLength`, the shape of `letterSpacing`. The
  schema now rules out a `letterSpacing` in `%`, which the engine has always
  refused to read; no template that rendered before is affected.
- **The key catalog says which numbers are points, and which values padding, a
  page margin and a custom page size take.** Three shapes are new. `Points` is
  a bare number of points that takes no unit (`x-shojiku-value-kind: points`):
  a table's `cellPadding`, a band's `height`, a line's `width`, an anchor's
  `offset`, `borderWidth` and the one-number form of `margin` and `padding`.
  `InsetSpec` is the shape of `padding` and of `page.margin` (`PageMargin`
  keeps its name and refers to it): the forms of a margin, with no `auto`.
  `PageLength` is the shape of the `w` and `h` of a custom page size: a length
  in `pt`, `mm`, `cm` or `in`, with its own `x-shojiku-units`. `GridTrack` now
  refers to `Length` where it repeated its pattern, and takes the same values.
  The schema now rules out `auto` on a side of `padding` or `page.margin`,
  `%`, `em` and `rem` in a custom page size, and `null` at `letterSpacing`.
  The engine has always refused to read these; the schema leaves out what the
  engine refuses, and every template is laid out as before.
- **The key catalog states the range of every length and the most entries of
  most lists and maps the engine caps.** A length has a `maximum` of 1,000,000 pt, the
  size past which the engine drops one, unless its key has a narrower one (a
  custom page size: 14,400). A gap, a padding, a row height, a column width, a
  size limit or a grid track is 0 or more; a `cellSize`, a `rubySize` and a
  custom page size are more than 0; a grid's counts and spans start at 1.
  `spans`, `bindings`, `ruby`, `conditionalStyles`, `styles`, `formats`,
  `keywords`, `authors` and a track list state the most entries they may have
  (`maxItems`, `maxProperties`), and a `ruby` entry its longest base
  and text (`maxLength`). `x-shojiku-max-cells` on `GridSpec` and `CharGridSpec` states
  the most cells the two counts may give together (64 and 4,096). The schema
  puts values the engine refuses, or warns about and fixes, outside the range;
  so are a few it silently draws as the nearest value or as unset, such as a
  negative gap. Every document still renders as before. A range is a number of
  points, and does not hold a string such as `20000pt`.
- **The key catalog marks a locale, a currency and a language.**
  `x-shojiku-ref` is `locale` on `defaults.locale`, `currency` on
  `defaults.currency` and `language` on `document.language`, so an editor can
  offer candidates. A value that is none of them can still be written.
- **The key catalog gives the capabilities of `fr` and `auto` grid tracks**
  (`x-shojiku-value-capabilities` on `GridTrack`: `grid.fr` and `grid.auto`).
- **The Designer shows `pt` beside a border width in a named style's other
  settings.** The field took a number of points before as well; it now says
  so, as the length fields do.
- **The Designer sets a character grid's alignment and tate-chu-yoko.** A
  `char_grid` now offers Text alignment (`textAlign`), which moves a partly
  filled line toward its end — named top, middle and bottom when the grid is
  vertical — and, on a vertical grid, Horizontal in vertical
  (`textCombineUpright`, digit runs only, as the grid combines nothing for
  `all`). The engine already drew both; until now they could only be written
  in the file. The grid's size and alignment fields also stop showing a value
  inherited from a container or the document defaults, which the grid never
  uses.
- **The Designer reaches the style keys and list settings it had no field
  for.** A named style, the document's default text and a list each gain a
  closed "More settings" disclosure under their own fields, listing the keys
  those fields do not edit — letter spacing, underline, borders, vertical
  writing, line breaking and opacity on a style; the last line a list with a
  fixed height draws when its rows do not fit (`overflowText`) — drawn from
  the engine's key catalog. A key the connected engine does not support is
  left out, and a value the disclosure cannot show stays as written. Each key
  takes one row, its name on the left and its control on the right, and a key
  that is set has an × that removes it. Closed,
  the disclosure says how many of its keys are set. A list also gets "Merge fields", its
  `bindings:` declarations: each `{name}` in the entry text picks its data
  key, format, blank placeholder and which data it reads, says how often the
  text uses it, and can be added with the name taken from the picked key, or
  deleted with a note on what the text reads afterwards. Until now these
  could only be written in the file.

### Changed

- **MCP server: the errors for a request or an inline source that is too large
  name the setting.** A line over the limit is now ``request line exceeds the
  1048576-byte cap (`maxLineBytes`)`` (before: `request line exceeds the 1 MiB
  cap`), and the error for an inline source ends with `` (`maxInlineBytes`) ``.
  The codes are as before. The number is the one in effect, and at its largest
  value the setting is not named.
- **C ABI: the error for a request that is too large names the setting.** It ends
  with `` (`maxRequestBytes`) ``. The status and the kind are as before.
- **The CLI and the MCP server read a template, definitions or params file
  only up to its size limit (16 MiB).** A larger file is refused by the size
  the file system records, without being read, with the text the CLI gave before. A
  pipe is still read by the CLI (`--params /dev/stdin`, `--params <(…)`), and
  no further than the limit; the refusal then says "the input is over the
  16777216-byte input cap", without a size.
  - A file that is over the limit and not UTF-8 is refused for its size.
  - A size over the limit is reported before a syntax error in another of the
    documents, and before a file read after it that is missing or unreadable
    (the order is definitions, template, params).
  - In the CLI, the error of a file that is not UTF-8 names the byte, such as
    "invalid utf-8 sequence of 1 bytes from index 4", where it said "stream
    did not contain valid UTF-8".
  - In the MCP server, a file over the limit is a `parse_error` diagnostic, as
    an inline document the engine refuses is, where it was a "failed to read"
    message. `validate` answers it with `isError: false`, `format_catalog`
    with the catalog of the locale, and `inspect_layout` and `render_preview`
    with `isError: true`.
- **A named style's other settings refuse a corner radius over 1,000,000 pt**,
  the most the key catalog now states for a length. A style that already has
  one shows it as a value that can't be changed here, with a × that removes
  it. The engine still reads such a radius and shrinks it to its box, so the
  document renders as before.
- **A horizontal `text` with `spans` and no `w` in a row is as wide as its
  content.** **This changes existing layouts.** It used to take a share of
  the row's leftover width, as `flexGrow: 1`. It now starts at the width of
  its longest paragraph and `flexGrow` is 0 by default, as for a `text:` one,
  so its `textAlign`, background and border, and the row's `justifyContent`
  and auto margins, can place things elsewhere. When it is wider than the
  row, the row shrinks the children that start from a content width, each in
  proportion to that width: a `text` beside it gets narrower and can wrap,
  where it used to keep its content width and the `spans` text took what was
  left. A child beside it that has no content width (a `table`, a `list`, a
  `char_grid`, vertical text) or writes `flexBasis: 0` is left with no width
  then, whatever its `flexGrow`, unless it has a `minWidth`; it used to share
  the leftover with the `spans` text. To keep the old width, write `flexBasis: 0` on the `spans` text, and
  `flexGrow: 1` too when it writes no `flexGrow`. A container without `w`
  that holds such a text counts its width now, in a row and in an `auto` grid
  column; `flexGrow` and `flexBasis` on the text inside do not change what
  the container measures. Give the container a `w`; or, in a row, when
  nothing else in it has a content width, write `flexBasis: 0` on the
  container, and `flexGrow: 1` too when it writes no `flexGrow`. Vertical
  text has not changed. The Designer follows: switching a row that has such a `spans` text
  to a grid gives the text an `auto` column, and a text whose own `style` is
  vertical a `1fr` column, whether it has `text` or `spans`. The note shown
  before the first words of a plain text are formatted no longer says that
  the box's width may change.
- `validate` reports at most the first 1,000 errors and the first 1,000
  warnings it finds in a template. When it finds more, one
  `template_findings_omitted` warning follows them, and its `count` is how
  many more it found. A render, preview or inspect returns that warning too,
  and still lists what the layout finds itself. With 1,000 or fewer of each,
  nothing changes. `shojiku-diagnostics` has a new type for this,
  `DiagnosticCollector`.
- A render, preview or inspect also reports at most the first 1,000 errors
  and the first 1,000 warnings of the layout. When the layout finds more, one
  `layout_findings_omitted` warning follows them, and its `count` is how many
  more it found. With 1,000 or fewer of each, nothing changes.
- Preparing the images of a render, preview or inspect has the same two
  limits: at most the first 1,000 errors and the first 1,000 warnings are
  reported, and one `asset_findings_omitted` warning counts the rest. A
  problem that several rows share is now returned once also when an image
  error refuses the document, and `prepare_assets` and
  `prepare_assets_injected` of `shojiku-image` return each distinct
  diagnostic once. With 1,000 or fewer of each and no image error, what a
  render, preview or inspect returns does not change.
- `validate` reports the first 1,000 places where params do not fit the
  definitions, and so do the diagnostics that a render, preview or inspect
  returns. When there are more, one `params_findings_omitted` warning follows
  them; its `count` is the number found after the first 1,000. With 1,000 or
  fewer, nothing changes.
- The problems of the definitions themselves (`definitions_format_ignored`,
  `definitions_enum_labels_ignored`) have the same limit. After the first
  1,000, one new `definitions_findings_omitted` warning follows them, and its
  `count` is the number found after the first 1,000. With 1,000 or fewer,
  nothing changes.
- **Params that are not an object are reported when definitions are given.**
  Params whose outermost value is a list, a string, a number or a boolean were
  not checked against the definitions, and nothing said so. One new
  `params_not_object` warning now says it, and its `actual` is the type, such
  as `array`. Params that are `null`, or an empty file, are now checked as
  `{}`, so each required key at the top is a `params_missing_required`. A
  document that rendered still renders.
- **The diagnostic of a refused file says which file, and where, in more
  cases.** The codes do not change:
  - a `parse_error` of a file that is not YAML or JSON, or whose aliases
    expand to too much, has `what` of the file it is about (`template`,
    `definitions` or `params`), where it was always `input`, and has `line`
    and `column`. So has one of a file with too many values or too much text
    in all, which is a new limit.
  - a `non_finite_number` has `path`, `line` and `column`, and the path is
    also the path of the diagnostic.
  - the `detail` of a file over the size limit is
    `the input is 16777217 bytes, over the 16777216-byte input cap`, where it
    was `16777217 bytes, over the 16777216-byte cap`.
  - the `detail` of a labeled `enum` entry without its `label` or `value` has
    the line and column of the entry, also when the entry is in a list used
    through an alias.
- **The one-line text of some refusals changes.** It is what the CLI prints
  when it cannot read a file to render, and the failure message of the C
  library and the SDKs. The kind of the failure does not change:

  | Before | Now |
  | --- | --- |
  | `params is 16777217 bytes, over the 16777216-byte input cap` | `params is over a limit: the input is 16777217 bytes, over the 16777216-byte input cap` |
  | ``failed to parse definitions at `properties.c`: definitions declare more than 4096 schema nodes`` | ``definitions is over a limit at `properties.c`: definitions declare more than 4096 schema nodes`` |
  | `params contains non-finite numbers (NaN/Infinity), which are not allowed` | ``failed to parse params at `a`: the number `NaN` is not finite; NaN and infinity are not allowed`` |

  A document over one of the limits this version adds (nesting, keys and
  values, text, aliases) reads `params is over a limit: …`, with the path of
  the node when it nests too deep.

- **The error text for a document over a limit, and for a preview page of too
  many pixels, ends with the key of the limit**, such as
  `` (`maxParamsBytes`) ``, unless the limit is fixed or at its largest value.
  Code that compares the whole text must allow for it. The `CoreError` and
  `RenderPngError` variants and their fields do not change with it.

- **The one-line form of a diagnostic about a limit ends with the key of the
  limit**, such as `` (`maxPages`) ``: the line the CLI prints, Rust's
  `Display`, and the string form in every SDK (`to_s`, `str()`, `toString()`,
  …). Code that compares or splits that line must allow for it; read `code` and
  `args` instead. `message` does not change, and neither does the line of any
  other diagnostic.

- **Rust: `shojiku_core::CoreError` says by variant what is wrong with an
  input.** A `match` over it changes like this:

  | Before | Now |
  | --- | --- |
  | `CoreError::Parse(message)`, not YAML or JSON | `CoreError::Syntax { what, line, column, message }` |
  | `CoreError::Parse(message)`, nested too deep or with aliases that expand to too much | `CoreError::OverLimit { what, limit, most, line, column, message, .. }`, with a `path` for the nesting |
  | `CoreError::Parse(message)`, a key twice in one mapping | `CoreError::Located { what, path, line, column, message, .. }` |
  | `CoreError::TooLarge { what, bytes, limit }` | `CoreError::OverLimit { what, limit: Limit::InputBytes, most, given: Some(bytes), .. }`; the former `limit` is `most` |
  | `CoreError::Located { .. }`, over a limit of definitions | `CoreError::OverLimit { what, limit, most, given, path: Some(path), line, column, message }` |
  | `CoreError::NonFinite(what)` | `CoreError::NonFinite { what, path, line, column, message }` |
  | `CoreError::Json(message)`, `CoreError::from(serde_json_error)` | removed: params that made it (a key that is a list, a mapping or `null`) are now a `CoreError::Located`. Wrap a `serde_json::Error` of your own in an error of your own |

  `CoreError::Located` for anything else, and `CoreError::ContainerDepth`, do
  not change. `shojiku_core::Limit` is new and names the limit.
  The types `shojiku_core` re-exports from docdefs, now 0.2.0, change with it:
  `Definitions`, `Schema`, `FormatVariant` and `LabeledEnumValue` are built
  with their `new` and not as a struct literal, a `match` over `FieldType`
  needs a `_` arm. Reading a `Definitions` or `Schema` without
  `parse_definitions`, for example with `serde_json`, refuses one nested
  deeper than 64 levels.
- **A name in a template has at most 1,000 characters.** This holds for data
  keys, ids, format and style names, patterns, font families, colors and
  currency codes; docs/engine/template.md lists every field. A data key is
  counted as the whole dotted path a `key:` holds. A template with a longer
  name is a `parse_error` that quotes the start of the name; shorten it, and
  where it is a data key, rename the key in the params and definitions too. A
  `{key}` written inside a text is part of the text and is not limited. The
  change had no deprecation release (docs/architecture.md § Deprecation,
  Security exception). The text a document draws, an `equals` value, a `url`
  and a `src` have no such limit. `catalog.schema.json` states the limit as
  `maxLength` and `propertyNames`, and `shojiku-core` has it as
  `MAX_NAME_CHARS`.
- The functions of `shojiku-layout-box` that report a diagnostic
  (`resolve_x`, `resolve_y`, `resolve_bounds_x`, `resolve_bounds_y`,
  `resolve_edges` and `ResolvedBox::resolve`) take `&mut impl DiagnosticSink`,
  a new trait of `shojiku-diagnostics`, where they took `&mut Diagnostics`.
  Passing `&mut Diagnostics` still works.
- A definitions file with a key path (the names joined with `.`, such as
  `order.lines.name`) longer than 1,000 characters is now a `parse_error`, in
  `validate` and in a render.
- A definitions field that lists more than 256 `displayFormats` is now a
  `parse_error`, in `validate` and in a render.
- **A date with a `+` sign is no longer a date.** `+2024-01-01` or
  `2024-+1-+1` in params used to print as `2024/01/01(月)`; a `date` or
  `datetime` field, or a binding that names the type (`{a:date}`), now prints
  it as written and warns `format_error`; a value whose type neither the
  definitions nor the binding names prints as written without a warning. A locale
  pack whose era `start` has a `+` on the month or day (`2019-+5-01`) is now
  refused, as one with `+` on the year already was. RFC 3339 offsets such as
  `+09:00` are not affected.

- **A locale pack's symbol, name, unit or separator that contains a
  placeholder is printed as written.** A pack's layouts were filled one
  placeholder after another, so `symbol: "{amount}"` with `symbolFormat:
  "{symbol} {amount}"` printed 1234 as `1,234 1,234`; it now prints
  `{amount} 1,234`. The same holds for a currency name, a unit word or key
  and a number separator. No shipped locale pack is affected.

- **A container sized by its content now applies `minWidth` and `maxWidth`
  of its children.** This concerns a `container` without `w` in a row or in
  an `auto` column of a grid. Before, its width came from each child's
  content or `w` alone: a text with `maxWidth: 40` left the container, and
  what follows it, about as wide as the unwrapped text, and a short text
  with `minWidth: 100` was overlapped by the next item. Now each child
  counts within its bounds, so the items after the container move. A `%`
  bound is not used for this measurement. The container is also measured
  with its own `style`: one with `fontSize: 20` in a 10pt row used to be
  measured at 10pt, half as wide as its text. A container whose own `style`
  sets `writingMode: vertical_rl` now counts as vertical text, which has no
  width to measure: in a row it takes a share of the free width, and in an
  `auto` column it adds no width, so the next column can overlap it. Give it
  a `w`.

- **An `auto` grid column now applies `minWidth`, `maxWidth` and the side
  margins of its cells.** Before, the column was as wide as each cell's
  content or `w` alone: a text with `minWidth: 100` was overlapped by the
  next column, a long text with `maxWidth: 40` left a column about as wide
  as the unwrapped text, and a short text with side margins could be squeezed
  until it broke after every character. Now each single-column cell counts
  within its bounds, plus its margins, so this column, the ones after it and
  any `fr` column can move. When the `auto` columns no longer fit, they
  shrink together. A `%` bound or `%` margin of a cell counts as nothing for
  this measurement.

- **`minHeight` and `maxHeight` now bound the auto height of a `list`, a
  `char_grid` and a vertical (`vertical_rl`) `text`, and a checkbox's default square is clamped by `minWidth` /
  `maxWidth` and `minHeight` / `maxHeight`.** They used to ignore the bounds, so a `list`
  or vertical `text` with `maxHeight: 20` was drawn at its full height and a `flexGrow`
  sibling in a `column` grew too tall. A box of a horizontal `list`, `char_grid` or
  horizontal `text` shorter than its content draws the content past its
  bottom edge, without a warning, as for a `container`.
  In a `stretch` row (the default `alignItems`), a `list` or `char_grid`
  without an authored `h` now takes the row's height, so its background and
  border cover the row. The max-content width of a checkbox, which a grid's
  `auto` column and a content-sized row child read, is its default square
  clamped to `minWidth`/`maxWidth` too.
  A `column` also no longer treats an auto-size `checkbox` with `flexGrow`
  as a grower; it keeps its default size.

- **A `column` counts each child at the height it is drawn at.** A `table`
  with `flexGrow` is no longer a grower (it is drawn at its measured
  height, as a `checkbox` is). A child that draws nothing (a `list` whose
  data key is absent) takes neither height nor a gap, and its `minHeight`
  no longer reduces a grower. A `text` with an authored `h` that is drawn
  taller than its `maxHeight` is counted at that drawn height, so a grower
  after it no longer grows past the column.

- **A vertical (`vertical_rl`) `text` aligns and wraps inside its own box.**
  A vertical `text` with no `h` and `textAlign: center` or `right` in a
  region of definite height used to align its columns within the region
  (a column of 20pt centred in a 200pt region was drawn at y 90); it now
  aligns them within its own box, which is as tall as its tallest column
  or its `minHeight`. `minHeight` and `maxHeight` now bound the length the
  columns of a vertical `text` wrap against (a `maxHeight` of 25 wraps
  10pt cells into columns of two) and the length of each entry column of a
  vertical `list` (an entry is cut with a `…`); a `minHeight` taller than the
  region wraps at the `minHeight`. A vertical `page_number` with no `h`
  aligns within its own box likewise.

- **A negative `minWidth`, `maxWidth`, `minHeight` or `maxHeight` is
  ignored, as in CSS.** It used to be applied: a negative `maxWidth` made a
  flex child 0pt wide, a negative `minWidth` with positive side margins
  floored the child's outer width, and a negative `maxWidth` / `maxHeight`
  outside flex clamped a written `w` / `h` to a negative size. The box is
  now laid out as if the bound were not written, with an
  `invalid_size_bound` warning.

- **`flexGrow` weights that add up to under 1 no longer fill the free
  space.** Following CSS Flexbox §9.7 step 4b, the children that have not
  reached a bound distribute only that fraction of the free space, on both
  axes: a lone `flexGrow: 0.5` child with `flexBasis: 0` in a 100pt row is now 50pt wide
  (it was 100pt). The rest is left for auto margins and `justifyContent`.
  Weights adding up to 1 or more lay out as before.

- **A stroke of width 0 draws nothing, in the PDF and in the PNG.** A `line`
  with `style.width: 0` and an SVG image's `stroke-width="0"` used to draw
  a thin line in both. An `ellipse`, a `checkbox` or a text's `mark` with
  `borderWidth: 0` and no `backgroundColor` was filled black in the PDF,
  while the PNG drew no frame; both now draw none. A shape's fill is drawn
  as before. For Rust code that builds a layout tree by hand, a rect or path
  stroke of width 0 is no longer a thin line in the PDF, and a dash pattern
  whose painted length is 0 is a solid line in the PNG too;
  `shojiku-layout` gains `visible_stroke` and `VisibleStroke`, the rule both
  renderers follow.

- **Vertical text in the PDF is no longer outlined in the stroke of a shape
  drawn before it.** Vertical text after a line, a border or a grid, such as
  text in a bordered cell or on manuscript paper, was drawn with that stroke
  around its glyphs and looked bolder than in the PNG.

- **A link in the PDF is cut where its content is.** A `link` on a text or
  an image that `overflow: hidden` or `textOverflow: clip` cuts used to stay
  clickable over its whole area, also where nothing was drawn, and so did a
  `fit: cover` image over the part its box cuts away. The clickable
  rectangle now ends at the edge of the clipping box, and a link whose
  content is cut away completely is not written. With `borderRadius` on the
  clipping box it ends at the rectangle around the rounded box. What is
  drawn does not change.

- **A `link:` URL must now be 7-bit ASCII.** A PDF `/URI` action holds
  7-bit ASCII, but a URL with a Japanese path, a non-ASCII domain name, or an
  invisible character (a bidi override, a zero-width character) was
  written into the `/URI` action as UTF-8 bytes. For such a URL the engine now writes no link,
  reports the `link_url_not_ascii` warning, and still renders the item.
  Percent-encode the path or query and write the domain as punycode in the
  value given as `link.url` (template or params). The Designer's link field
  shows the same refusal when you leave the field.
- **A `link:` URL with a space, one of `` "<>\^`{|} ``, or a user before the host
  is now refused.** RFC 3986 has no place for those characters, so a viewer
  reads such a URL differently or not at all (`tel:03 1234 5678` is the
  usual case). For such a URL the engine writes no link, reports
  `link_url_invalid_character`, and still renders the item; percent-encode
  the character (`%20` for a space) in the value given as `link.url`
  (template or params). A `http:` or `https:` URL with an `@` before the
  host (`user@host`, `user:pass@host`) is refused the same way with
  `link_url_userinfo`; remove the user. An `@` in the path, the query, the
  fragment or a `mailto:` address is unchanged. The Designer's link field
  shows both refusals when you leave the field.

- **A line break that a forbidden character makes wrong moves back to the
  last allowed place in the line.** A line with no such place is cut at the
  box width, so a forbidden character can start or end a line there. A line
  that receives characters can be wider than the box, by up to about one
  line. Spaces between characters that move down together are kept. Text
  whose breaks all have an allowed place breaks as before, apart from those
  spaces.

- **Ruby readings and `textOverflow: ellipsis` now let an excess of up to
  0.01pt pass, as the overflow warnings already do.** A reading that ran
  past its base run by that little used to shrink to fit, and a box that
  fell that little short of a whole line (a whole column, in vertical
  text) dropped that line and ended the one before with `…`, warning
  `text_overflow` or `vertical_text_overflow` when no line was left. The
  reading now keeps its size and the line stays. A box that holds its
  lines exactly renders as before.
- **Every YAML the engine reads goes through that door**: templates,
  definitions, params, locale packs and their overlays, and font-pack
  manifests. Some documents read before are now refused:
  - a mapping key that is not a string in params, definitions or a locale
    pack (`2024: 100` read as the key `"2024"`); quote it, `"2024": 100`.
    Templates already refused one, and a font-pack manifest or a locale
    overlay already failed on one with a different message.
  - a local YAML tag (`!note x`) anywhere, which no wire format uses.
    Each door used to treat one its own way, from ignoring the tag to a
    template error about enums.
  - a NaN or infinite number anywhere in a pack, including under a key the
    pack does not read.
  - in a locale pack, a duplicate key inside a table such as `dateFormats`
    (the last one used to win).
  - nesting deeper than 120 levels, where the limit used to be 128. A
    template chain of 58 to 61 containers, which reached the container
    limit and reported `container_depth_exceeded`, now reaches this one
    first and reports `parse_error`.
  - a retired v1 definitions file (`groups:`) that also holds one of the
    above, or a NaN, reports that refusal rather than the v1 migration
    hint.
- **Where a refused document is reported.** A non-string key, a duplicate
  key, a local tag and nesting too deep are each a
  `parse_error` with the path and the line/column of the node (a NaN keeps
  its own `non_finite_number`). A duplicate key and
  nesting too deep used to be a `parse_error` whose position, if any, was
  only inside the message text, and a template's non-string key had no
  line/column. The path of a refusal at the document
  root is `.` rather than empty, and a non-string key's message reads
  "every key must be one". In a pack or a manifest, the message of one of
  these refusals ends with its path and line/column. The Designer's
  "remove this key" quick-fix reads none of these and is unchanged.
- **The Rust functions that read a font-pack manifest and the reference
  inputs return the YAML door's `YamlError`** instead of a
  `serde_yaml::Error`: `shojiku_formatter::PackManifest::from_yaml`,
  `shojiku_authoring::reference::annotations::parse` and
  `shojiku_authoring::reference::tables::parse`. Its `located_message()`
  is the one-string rendering they used to carry, with where the refusal
  happened; its `to_string()` is the message alone. `CoreError` and `LangPackError` no longer convert from a
  `serde_yaml::Error`, and no Shojiku crate depends on the YAML
  parser directly. An oversize font-pack manifest handed over as text
  (an injected pack, or one added to the WASM session) is now refused with
  "the input is N bytes, over the 16777216-byte input cap" rather than
  "pack is N bytes, …"; one read from disk is still refused at the read.
- **`shojiku_image::AssetKind::Svg` holds an `Arc<SvgTree>`** instead of a
  `SvgTree`, so that cloning an asset shares the parsed SVG, as it already
  shares the bytes of a raster. Rust code that builds the variant by hand
  wraps the tree: `AssetKind::Svg(tree.into())`. Code that only reads the
  tree is unchanged.
- **Rust: `shojiku_image::LinearGradient::stops` and `RadialGradient::stops`
  are `Arc<[GradientStop]>`** instead of `Vec<GradientStop>`: the paths
  painted with one gradient share them. Code that builds a gradient by hand
  writes `stops: stops.into()`; code that only reads them is unchanged.
- The images of table columns and of `repeat`/`repeat_flow` cells are looked
  for in at most 1,000,000 array elements over the whole template. The rest
  are skipped with the `cell_image_assets_capped` warning, whose `max` is
  then 1,000,000. The limit of 1,000 loaded images is as before.
- An image whose `src:` is over 1,000 characters, such as an inline SVG or a
  `data:` URI, has the asset id `src-sha256:<digest>`, the SHA-256 of the
  `src` in lowercase hexadecimal, where it was `src:` and the whole text. It
  is the `asset_id` of the layout tree, what `shojiku_image::asset_key`
  returns, the `key` in a `missing_asset` warning and its message, and the id
  a render error names. A `src:` of 1,000 characters or fewer keeps its id.
- A render, preview or inspect reads an image once, however many items and
  rows name it, and the assets that hold it share its content. Two paths to
  one file (`logo.png` and `./logo.png`) are one image. A PDF render also
  decodes a raster once, however often it is drawn. What is drawn and
  reported does not change: each item still has its own policy check and its
  own diagnostics.
- One SVG has at most 1,000 `svg_unsupported` warnings
  (`shojiku_image::SvgTree::warnings`). When it leaves out more kinds of
  things, the 1,000th is "more problems in this image are not listed". The
  warnings of an SVG that several rows show are taken once for each item or
  column: the `count` of `asset_findings_omitted` no longer adds them for
  each row. A warning quotes at most 80 characters of a value or a name in
  the SVG, and problems whose texts are then the same are one warning.
- An SVG with more than 1,024 namespace declarations (`xmlns`), more than 256
  other attributes on one element, or a namespace name over 256 bytes is
  refused: `invalid_image_asset` for a template `src:`, `invalid_image_data`
  for a params value, and `ImageError::Svg` from `shojiku_image::parse_svg`.
  Remove the declarations and attributes the drawing does not use, or export
  the file again. A file that repeats `xmlns` on each of its elements counts
  each one.
- **The engine reads and writes YAML with serde-saphyr instead of
  serde_yaml**, whose parser is no longer maintained; `cargo deny` now
  ignores no advisory at all. What changes for a document:
  - An unquoted number is a number however it is written: `zip: 0600001`
    reads as the number 600001 (a float, which an integer field refuses)
    rather than the string `"0600001"`,
    `1_000` as 1000, and an integer past 64 bits as a float. Quote the
    value to keep it text. A params document
    written as JSON is unaffected.
  - A number too large for a float (`1e309`, a 400-digit integer) reads as
    infinite and is refused like `.inf`, where it used to be read as text.
  - A quoted string that runs over several lines must indent the
    following lines past its key.
  - **A key with no value where a list or a mapping is needed is a parse
    error.** `properties:` in definitions, a template header's `items:`,
    `faces:` in a font-pack manifest and `dateFormats:` in a locale pack
    used to read as an empty one. The error names the key and says what an
    empty one is: write `[]` or `{}`, or leave the key out. `enum` and
    `items` in definitions with no value, `~` or `null` (a JSON `null` too)
    are refused as well; they used to read as keys that were left out. The
    optional mappings of a template (such as `header:`, `footer:` and `box:`)
    still do. In a locale overlay a null still removes the builtin's table,
    list or `fonts:` (a list is left empty). A null on one entry
    (`currency: { JPY: ~ }`) now takes that entry out, and a null on a key
    the builtin lacks is ignored, except an unknown key under `fonts:`; both
    used to be errors in most tables.
    This form had no deprecation release (docs/architecture.md
    § Deprecation).
  - Parse errors are worded by the new parser. An unclosed `[` or `{` is
    reported at the bracket that was opened rather than where the document
    ended, and the location reads `line L, column C`. A typed error's
    message leads with its whole path, the unknown key included; a section
    of the wrong shape reads "expected mapping start", and an empty font-pack manifest
    "unexpected end of input". A local tag is located at the node it tags
    (for a mapping, its first key) rather than at the tag, an unknown
    `type:` of a template section at the key rather than at its value, and
    a duplicate key at its second spelling rather than at the mapping that
    holds it. The `key` the Designer's "remove this key" quick-fix reads is
    unchanged.
  - Written YAML puts double quotes around a string another reader could
    take for something else (`"#ff0000"`, `"2.0"`, `"1989-01-08"`, the key
    `"y"`), where it used single quotes or none.
- **Each call of the C library runs on a thread of its own with an 8 MiB
  stack.** This holds for every in-process SDK and the npm package too, so the
  stack of the thread you call from no longer limits how deeply a document may
  nest. A Rust program that calls the engine crates directly should read
  documents it does not know on a thread of that size. The Rust crate gains
  `shojiku_core::yaml::MAX_ALIAS_EVENTS` and `DEEP_DOCUMENT_STACK` (the size
  the tests use), and `YamlErrorKind::OutOfRange` is gone.

- **Undocumented constants of the Ruby `Shojiku::TemplateRoot` moved.**
  `DEVICES`, `SEPARATORS`, `DRIVE_RELATIVE`, `CONTROL` and `RULES` are now in
  `Shojiku::NameRules`, and `DEFINITIONS_FILE` is
  `Shojiku::DefinitionsFile::DEFAULT_NAME`.
- **Undocumented constants of the Python `shojiku.template_root` moved.**
  `DEVICES`, `SEPARATORS`, `DRIVE_RELATIVE`, `CONTROL`,
  `TRAILING_DOTS_AND_SPACES` and `RULES` are now in `shojiku.name_rules`,
  and `DEFINITIONS_FILE` is `shojiku.definitions_file.DEFAULT_NAME`.
- **Undocumented constants of the PHP `Shojiku\TemplateRoot` moved.**
  `DEVICES` is now `Shojiku\NameRules::DEVICES`, and `DEFINITIONS_FILE` is
  `Shojiku\DefinitionsFile::DEFAULT_NAME`.
- **Definitions and params are read by a crate of their own,
  [`docdefs`](https://crates.io/crates/docdefs)**, so that another tool can
  read the same two documents. `shojiku-core` exports its types under the
  names they had, and the YAML door as `shojiku_core::yaml`. Nothing changes
  for the CLI, the Docker image or the SDKs.
- **Text is shaped by a newer HarfBuzz (harfrust 0.16, matching HarfBuzz
  15.1.0).** Every bundled example renders to the same bytes as before,
  across Latin, Japanese (horizontal and vertical), Chinese, Thai and
  Devanagari; other fonts and scripts may still shape differently. When
  the shaper reports that it hit its length, operation or nesting limit
  on a stretch of text (a hostile font's substitutions can provoke it),
  that stretch now falls back to unshaped per-character advances instead
  of drawing what the shaper left behind. harfrust 0.16 counts more of
  its work toward the operation limit and reports more of the cases
  where it runs out. The newly counted work includes each pass of a
  font's substitution or positioning rules over the text and the search
  for the glyph a mark attaches to, so with a hostile font more stretches
  fall back to per-character advances. `shojiku-layout`, and every crate
  that depends on it, requires harfrust 0.16.0 exactly, so it cannot be
  built together with a crate that requires harfrust 0.16.1 or a later
  0.16 version.
- **A JPEG's colors in a PNG preview can differ slightly from 0.3.0.** The
  JPEG decoder is newer; in our comparison a color channel moved by at most
  3 of 255 levels, and by at most 11 in a JPEG cut off partway. The PDF
  embeds the JPEG file unchanged, as before.
- **A `borderStyle` on an ellipse, a checkbox or a text mark now warns
  `shape_style_ignored`.** These marks draw their outline as one solid
  stroke, so a dashed, dotted or double pattern there never did anything;
  validation now says so, as it already did for text keys on them. A
  template that sets one renders exactly as before, with one more warning.
- **Rust: `load_sources` and `validate_strings` of `shojiku_authoring` take the
  limits they read under as a new last argument**, an `&InputLimits`. Pass
  `&limits.input` of the `Limits` you give `prepare`, or
  `&InputLimits::default()` for the limits of before.
  `load_template`, which reads a template alone, and `shojiku_core::Input`,
  which names one of the three documents (`InputLimits::bytes` gives its size
  limit), are new. So is `parse_failure`: a `CoreError` as the diagnostics
  `validate_strings` answers with.
- **Rust: `PngOptions`, `LayoutInput`, `PrepareCtx` and `Prepared` each have a
  new field, `limits`.** Code that builds one with a struct literal no longer compiles.
  `shojiku_render_png::PngOptions { scale }` becomes
  `PngOptions { scale, ..PngOptions::default() }`;
  `shojiku_layout::LayoutInput` takes `limits: LayoutLimits::default()`;
  `shojiku_authoring::PrepareCtx` takes `limits: &Limits::default()`, which
  keeps today's behavior; `Prepared.limits` is the limits the document was
  prepared under, and `preview_pages`, `preview_raw`, `preview_page` and
  `preview_page_raw` render under them. `RenderPngError::TooManyPixels.cap`
  is the cap in effect. The CLI, the MCP server, the WASM bindings and the
  SDKs pass the defaults, so their output is unchanged.
- **Rust: the caps on images are `shojiku_image::ImageLimits`, no longer
  part of `AssetPolicy`.** `AssetPolicy` keeps the source rules (`mode`,
  `dynamic_allow`, `dynamic_deny`); its fields `max_asset_bytes`,
  `max_pixels` and `svg_limits` are gone, and so is `SvgLimits`.
  `prepare_assets` and `prepare_assets_injected` take `&ImageLimits` after
  the policy, `parse_svg` takes `&ImageLimits` where it took `&SvgLimits`,
  and `checked_dimensions` takes `&ImageLimits` where it took a number;
  `&ImageLimits::default()` is the same caps as before, and
  `ImageLimits::set` changes one. The nesting of SVG
  groups stays at 32 levels and can no longer be set. An SVG with too many
  elements is the new `ImageError::TooManySvgNodes { cap }`, with the same
  text, where it was `ImageError::Svg`, so an exhaustive `match` on
  `ImageError` needs an arm for it.
- **Rust: when the allocator refuses the canvas of a preview page, the mask
  of a clip on it or the layer of a translucent SVG, the render is the new
  `RenderPngError::CanvasAllocation { width, height }`**
  (`canvas {width}x{height}px could not be allocated`), where the process
  used to stop. A PNG file whose buffer is refused is
  `RenderPngError::Encode`, and its bytes are the same as before. What the png
  crate allocates while it compresses the page can still end the process.
  `TooManyPixels` still means the page is over the pixel cap, and only that. An
  exhaustive `match` on `RenderPngError` needs an arm for it.
- **Rust: when the allocator refuses the buffer of a decoded image,
  `shojiku_image::decode_raster` returns the new `ImageError::Allocation {
  bytes }`**, and a preview is `RenderPngError::Decode` with its text, where
  the process used to stop. The buffers a decoder allocates for itself, and
  those of the PDF, are allocated as before.
- **Rust: `shojiku_image::ImageError` and
  `shojiku_render_png::RenderPngError` are `#[non_exhaustive]`.** A `match`
  on one outside its crate needs a `_` arm, which also covers the new
  `TooManySvgNodes`, `Allocation` and `CanvasAllocation`; a later version can
  then add an error without breaking it.
- **Rust: `shojiku_wasm::WasmError` is `#[non_exhaustive]`.** A `match` on it
  outside its crate needs a `_` arm, which also covers the new `InvalidLimit` and
  `LimitsNotAnObject`.
- **The Rust crates are built as edition 2024 and use let chains, so
  depending on them from crates.io needs rustc 1.89 or newer.** `cargo install
  shojiku-cli` is the same case, including for the Go and PHP SDKs when the
  CLI they drive is installed that way. The prebuilt CLI binaries, the
  Docker image and the five SDKs that carry the engine library need no Rust
  toolchain.
- **The Style tab of a rectangle, an image and a QR code in the Designer has one
  row per setting,** with the name on the left, the value on the right and an ×
  that removes it. A setting added to the engine gets a row there in the
  Designer built with that engine, with no control written for it. A setting in
  the file that has no effect on the item, such as a font size on an image, used
  to be invisible; it now shows its value, and × removes it. So does a setting
  the connected engine does not have, which used to have a field in one case:
  the fill of an image with an engine that does not list
  `style.backgroundColor.box`. A value the Designer cannot edit, such as an
  opacity of 4, a corner radius of `auto` or a fill of `red`, is no longer in a
  field: the row says that it cannot be changed there, and × removes it. The
  closed section says so too, where an opacity of 4 used to read "400%".
- **The corner radius row on the Style tab of a rectangle, an image and a QR
  code in the Designer checks what you type.** Text that is
  no length, a negative radius and one over 1,000,000 pt used to be written to
  the file; now the field goes back to its last value. ▲▼ also move a radius in
  `pt`, `mm`, `cm` or `in`. A radius of 0.5, or an empty field, no longer steps down to 0 (type
  it). Emptying the field removes the item's own radius, so the one of its style
  shows again; type 0 for square corners.
- **The Style tab of an ellipse, a check mark and a line in the Designer has one
  row per setting too, and so does the style of the circle around a text,** with
  the same names, × and ▲▼. The outline of an ellipse, a check mark or a circle
  is now "Border width" and "Border color", as in a named style. ▲▼ move a width
  by 0.5, and an unset one shows its value in gray with the style it comes from.
  A line width over 1000 used to be written as 1000; now the field goes back to
  its last value. Picking "Solid" for a line writes it, where it used to remove
  the setting; × removes it. An outline with a width for each side no longer
  shows the top one: the row says that each side has its own, and names the style
  where it comes from one. A value the
  Designer cannot edit, such as an opacity of 4 or a line width of 2000, is no
  longer in a field: the row says so, and × removes it. A setting in the file
  that has no effect there, such as a border type on an ellipse, shows its value,
  and × removes it. The closed "Line" section also names the line type, and the
  "?" on "Fill and border" of a check mark says that the border color is the
  color of the mark too.
- **The Style tab of a text, a page number and a list in the Designer has one
  row per setting too,** with the same names, × and ▲▼. The font, the overflow and
  the settings for vertical text and line breaks other than the direction are
  below their names at full width; the font still suggests the fonts the app has.
  In "More settings" of a named style and of the document defaults, those of them
  that are there are below their names too. A setting the engine adds gets a row.
  One in the file that has no effect there, such as a vertical alignment on a list, shows its value, and ×
  removes it.
  A font size that is no length, 0, negative or over 1000 pt, a line height of 0,
  negative or over 1000, and a corner radius the engine would refuse used to be
  written to the file; now the field goes back to its last value. A value like
  that in the file, an opacity of 4 or a color such as `red`, is no longer in a
  field: the row says that it cannot be changed there, and × removes it. ▲▼ keep every decimal of a size, a
  line height and a letter spacing, so 4.0625 steps to 5.0625 instead of 5.06.
  The overflow of a text made of fragments no longer offers "Shrink to
  fit" and "Shorten with "…"", which do nothing there, unless the file has one.
  With an engine that does not list `style.fontWeight` or `style.fontStyle`, the
  weight or the style has no row. The closed "Text" section also names the line
  height, and says so where underline and strikethrough are set to none.
- **The Style tab of a container in the Designer has one row per setting too, and
  so do a card, a cell of a grid and a free-layout cell of a table column,** with the same names, ×
  and ▲▼, and the same checks of what you type: a font size, a line height or a corner
  radius the engine would refuse is no longer written to the file. The card and
  the cells had only their fill, border, overflow and opacity; they now also have the font,
  the alignment, the color and every other setting they hand down to the text
  inside them. The common ones and the border are shown at once, and the letter
  spacing, the settings for vertical text and line breaks, the overflow, the
  corner radius and the opacity are in "More settings", which says while it is
  closed how many of them are set. A setting in the file that has no effect there,
  such as a vertical alignment, shows its value, and × removes it. With an engine
  that does not list `style.backgroundColor.box`, `style.fontWeight` or
  `style.fontStyle`, the fill, the weight or the style has no row.
- **The Style tab of manuscript paper in the Designer has one row per setting
  too,** with the same names, × and ▲▼, and the same check of a font size. A setting in the
  file that has no effect there, such as a letter spacing, shows its value, and ×
  removes it. The closed "Text" section names an alignment of vertical lines as its
  row does, "Top" where it used to say "Left". With an engine that does not
  list `style.fontWeight` or `style.fontStyle`, the weight or the style has no row.
  The lines of the grid stay on the Layout tab.
- **The text of a whole table and its vertical text and line breaks in the Designer
  have one row per setting too,** with the same names, × and ▲▼. The border stays a
  picture. Bold, italic and the two alignments are lists; what is picked there is
  written, also where the table has that value anyway, and × removes it. The line
  height is new there. A font or a size that is not set is shown in gray. A font size
  that is no length, 0, negative or over 1000 pt used to be written to the file; now
  the field goes back to its last value. ▲▼ keep every decimal of the size and the
  letter spacing. A setting the engine adds gets a row. The line that says which style
  or document default a value comes from opens it. A setting in the file that has no
  effect on a table, such as an opacity or an underline, used to be invisible; it now
  shows its value, and × removes it. The corner radius is one of them: it had a field
  below the picture of the border and in both border menus, which changed nothing, and
  has none now. So is the fill, whose color could be changed there without effect;
  "Remove the fill" is its ×. A closed "Border" section no longer names the corner
  radius of a named style. With an engine that does not list `style.fontWeight` or
  `style.fontStyle`, the weight or the style has no row. The rows for vertical text
  and line breaks and the picture of the border also need `table.style`, as the others
  do.
- **The header row, the body rows, the banded rows and each rule of the conditional
  formatting in the Designer have one row per setting too,** with the same names, × and
  ▲▼. The line height, the letter spacing, the settings for vertical text and line breaks,
  the border, the corner radius and the opacity are new there, and so are the underline
  and the text overflow of the header row. The banded rows had their color alone; their
  other settings are in "More settings for banded rows" under it. Bold, italic and the
  two alignments are lists; what is picked there is written, also where the rows have that
  value anyway, and × removes it. A font or a size that is not set is shown in gray, and
  the line that says which style or document default a value comes from opens it. A font
  size that is no length, 0, negative or over 1000 pt is no longer written to the file, and
  ▲▼ keep every decimal. A setting the engine adds gets a row. One in the file that has no
  effect there, such as an underline on a body row, used to be invisible; it now shows its
  value, and × removes it. The closed sections name every setting that is set, and
  "Table style" those of the banded rows. In the list of rules each setting has a chip with
  its value, where some were counted as "Other ×2". With an engine that
  does not list `style.fontWeight`, `style.fontStyle` or `style.backgroundColor`, the
  weight, the style or the background has no row. With one that does not list
  `table.style`, what the file sets for these rows now has its value and ×, and a rule no
  longer offers the presets, the settings and the named styles.
- **The style of a table's column and of a header group in the Designer has one row per
  setting too,** with the same names, × and ▲▼. What the column holds decides which: a
  column of text and a header group have all of a text's, a column with placed items
  those its items start from, and a column of QR codes or images its alignments,
  background, border, corner radius and opacity. The line height, the letter spacing,
  the settings for vertical text and line breaks, the underline, the text overflow, the
  border, the corner radius and the opacity are new there, behind "More settings" where
  they are less usual. Bold, italic and the two alignments are lists; what is picked
  there is written, also where the column has that value anyway, and × removes it. A
  font or a size that is not set is shown in gray, and the line that says which style or
  document default a value comes from opens it. A font size that is no length, 0,
  negative or over 1000 pt is no longer written to the file, and ▲▼ keep every decimal.
  A setting the engine adds gets a row. One in the file that has no effect there, such
  as a font size on a column of images, used to be invisible; it now shows its value,
  and × removes it. That an alignment is for the column's header label only is now in
  its "?". With an engine that does not list `style.fontWeight`, `style.fontStyle` or
  `style.backgroundColor`, the weight, the style or the background has no row. With one
  that lists `table.style` but not `table.headerGroups.style.fill`, a header group now
  has the settings of its text, and still no background and no border. The "?" of the
  opacity of a header row no longer says "this item".
- **The rows and the border picture of the Style tab in the Designer ask for
  `style.shapes.unified` on a rectangle, an ellipse, a checkbox and the circle around a
  text.** An engine without it takes no `style` there: a setting in the file shows its
  value, and × removes it, and a rectangle has no picture of its border. The named
  styles and the format toolbar do not ask for it yet.
- **A named style and the document's default text in the Designer have one row per
  setting too,** with the same names, × and ▲▼. The rows are in the order of the Style
  tab: size, font, weight, style, alignment, line height, color and, for a named style,
  background, each on a line of its own where some shared one. A font size that is no
  length, 0, negative or over 1000 pt, and a line height of 0, negative or over 1000, used
  to be written to the file; now the field goes back to its last value. ▲▼ are new on both
  and keep every decimal. The corner radius of a named style has its `?`. A value the row
  cannot show, such as a size of -5 or a color such as `red`, is no longer in a field: the
  row says so, and × removes it. A setting in the file that has no effect there, such as a
  background of the default text, used to be invisible; it now shows its value, and ×
  removes it. A new style is written with its settings in the order you made them.

  With an engine that does not list `style.fontWeight`, `style.fontStyle` or
  `style.backgroundColor`, the weight, the style or the background has no row, and with one
  that does not list `styles`, or `template.defaults`, no setting of a named style, or of
  the default text, has one; what the file sets then shows its value and ×. A setting the
  engine adds gets a row.
- **A closed section of the Style tab in the Designer names every setting it has a
  row for.** A border type or a corner radius that has no effect on an ellipse, or a
  border type with an engine that lists `style.border` alone, was left out, and the
  section said "Not set". A value that is on or off is named as "On" or "Off", as in
  its row, no longer as `true` or `false`. The closed "Border" section of a table
  now also names the type and the color of its lines where
  no width is set or the width is set by side. "Fill and border" no longer says "Not
  set" over a border whose width is 0 or no number, or that has a color or a type and
  no width. A setting without
  effect that is an empty text says that its value can't be shown.
- **A closed section in the Designer says what its rows say.** A closed section of a
  table names a switch that is off, "Continue on next page Off", the least height
  of rows with a fixed height, and a setting that the engine or the place of the
  table does not take; these were left out, or both switches off read "All off". An
  item with a border width where the picture of the border is not there reads "Border
  width 1pt", no longer "Border on". A width or a color by side on an ellipse or a
  form mark is said to be set by side, as in its row.
- **A closed section in the Designer names its other settings beside one whose value
  can't be shown,** such as a border of its own per side. A sentence that said so used to
  stand alone. Now that setting is named with a few words like the others, "9pt · Bold ·
  Border width (one per side)" or "Font size (can't be shown here)", and the sentence is in
  its row. The chips of a rule of the conditional formatting say the same. The outline of
  an ellipse or a form mark no longer names a width or a color of a named style that
  such a value of its own, or one without effect, takes the place of.
- **A setting without effect in the Designer shows its value in the panel's words,**
  in its row and in the closed section: "Middle" where it used to say `middle`,
  "12pt" for a font size of 12, "33.3%" for an opacity of 0.3333, as in its field, and
  "Underline" for `underline`. A value that its field could not hold, such as an opacity
  of 2, stays as the file has it. A text of spaces alone says that its value can't be
  shown. "Horizontal in vertical" written as a map of digits is now said as well. The
  place, the size and the spacing of an item, whose fields are made by hand, still show
  the text of the file.
- **The size box of the Designer's toolbar, and the corner radius below the border
  picture, check what you type.** The radius is there in the border menu of the toolbar
  and of the right-click menu. A size that is no length, 0, negative
  or over 1000 pt, and a radius that is no length, negative or over 1,000,000 pt,
  used to be written to the file; now the field goes back to its last value. − of
  the size and ▼ of the radius bring a larger value in the file back into the range,
  and no step leaves it. +, −, ▲ and ▼ are each off where a click would change
  nothing, and − no longer turns a size below 1 into 1.
- **A closed "Fill and border" section in the Designer names the corner radius,**
  and a length row says why its ▲▼ are off over a value such as `2em` or `50%`.
- **A closed section in the Designer says a negative letter spacing with its unit,**
  "Letter spacing -1pt" where it used to say "Letter spacing -1".
- **An unreadable "Horizontal in vertical" of a text, a page number, a list, a table, a
  named style or the document defaults is shown like any other value the Designer
  cannot edit in a row:** a note says so, and × removes it. The choice "Invalid
  value" is gone from their lists.
- **The circle around a text can be faded in the Designer.** Its style has an
  opacity, which only the template file could set.
- **A setting the engine adds to an item gets a row in the Designer built with
  that engine,** for every item type and for the rows and the header row of a
  table, in "More settings" until the Designer has a place of its own for it.
  Where the Designer cannot edit such a setting, it has a row only while the
  file sets it: the row says so, or shows its value, and × removes it.
- **The fit of an image, the error correction of a QR code and the pattern of a
  page number in the Designer are one row each,** like the settings of the Style
  tab, and × removes the setting. A value the engine cannot read is shown: a
  word, such as an error correction of `LOW`, as it is written, and an empty or
  other value with a note that it can't be changed here. The words "(invalid
  value)" are gone. An unset error correction reads "M: medium (about 15%) (not
  set)". A pattern can be longer than 80 characters, and one of spaces only
  removes the setting.
- **The cell padding of a table in the Designer, its page settings, its settings
  for blanks and the switch that hides its header row are one row each,** and ×
  removes the setting. A setting in the file that the table cannot use, because
  it is drawn as one block or the connected engine does not have it, used to be
  invisible; it now shows its value, and × removes it. A value the engine cannot
  read, such as `keepTogether: "yes"` or a cell padding of `4mm`, is no longer
  drawn as an unticked box or in a field: the row says that it can't be changed
  there, and so does its section while it is closed. The labels are shorter, and
  the `?` of each section says what each setting does. The unset choice for zero
  rows reads "Hide the table (not set)"; picking a choice writes it, where
  picking the engine's own used to remove the setting. The ▲▼ buttons of the
  cell padding keep the decimals you typed, and one of 0.5 no longer steps down
  to 0 (type it). A cell padding over 10,000 pt can be typed.
- **Fixing the row height of a table in the Designer keeps its minimum height.**
  It used to be removed, and a header row whose height is auto then got lower,
  since the engine holds that row to the minimum as well. While the rows are
  fixed, the minimum is shown under their height, and × removes it. A row
  height written as `~` reads as auto, as the engine draws it.
- **The settings of a repeat grid, of cards, of manuscript paper and of ruby in
  the Designer are one row each,** and × removes the setting: where a grid starts
  and its cut marks, the space between cards, the writing direction, the ruby
  notation and the line-break rules of manuscript paper, and the ruby size of
  both manuscript paper and a text. The tick box "Start on a new page", the one
  for the ruby notation and the two buttons for the writing direction are lists
  now. Picking the engine's own choice writes it, where it used to remove the
  setting. A value the engine cannot read is shown: a word in one of the lists
  as it is written, any other with a note that it can't be changed there. A
  setting the connected engine does not have shows its value, and × removes it.
  The `?` of where a grid starts says when it starts on a new page although it is
  set to follow the content above: whenever a whole row of it does not fit there.
- **The ruby size in the Designer has ▲▼ buttons, which move it by 0.5,** in
  place of the list of sizes. While it is empty it reads "auto" and the buttons
  are off, since it then follows the size of the text or of the cell. A ruby size
  of a text can be a percentage, which the engine measures against the width of
  the frame around the text.
- **A negative space between cards is refused in the Designer** and the field
  goes back to its last value; it used to be written as 0. The ▲▼ buttons keep
  the decimals you typed, and one of 0.5 no longer steps down to 0 (type it). A
  space over 10,000 pt can be typed.
- **The end of a line in the Designer takes only a position the engine can
  draw,** up to 1,000,000 pt on either side. A larger number used to be written
  to the file.
- **The settings of a header or footer, the space between the items of the body
  and the orientation of the page are one row each in the Designer,** and ×
  removes the setting. Picking the engine's own choice (every page, portrait)
  writes it, where it used to remove the setting. A value the row has no
  way to show has a note that says so, and a word the engine does not know stays
  in the list as it is written. What the height of a header or footer means is
  behind its `?`. A setting the engine adds to a header, a footer, the body or the
  page gets a row in "More settings".
- **A custom paper has no orientation in the Designer,** where the list used to
  be there and disabled. One that the file has is shown, and × removes it.
- **A negative space between the items of the body is refused in the Designer**
  and the field goes back to its last value; it used to be written as 0. The ▲▼
  buttons keep the decimals you typed, there and for the height of a header or
  footer, and a space of 0.5 no longer steps down to 0 (type it). A space over
  10,000 pt can be typed.
- **The Designer offers only the paper sizes the connected engine has.** An older
  engine takes A4 and Letter alone. A size the file already has stays in the list.
- **A custom paper in the Designer is at most 14,400 pt on a side,** as in the
  engine, which refuses the document past that. A larger number used to be
  written. The unit stays as it is where a side would leave that range, or become
  0, by the rounding to another unit.
- **The minimum and maximum sizes of an item are one row each in the Designer,**
  and × removes the setting. A value the row has no way to show has a note that
  says so, where it used to stand in the field. One that does nothing where the
  item is, such as a height of a table placed directly in a flowing body, and one
  the connected engine does not have, is shown while the file has it, so it can be
  removed; it used to be invisible. A size over 1,000,000 pt, which the engine
  ignores, is refused. The ▲▼ buttons keep the decimals you typed, and ▼ is off where
  the step would go below 0 (type 0). A setting the engine adds to the `box` of
  an item gets a row in "More layout settings", below the other settings of the
  "Layout" tab.
- **The fields of the "Layout" tab in the Designer take only what the engine can
  read.** `abc` in the place or the size of an item used to be written, and the
  engine then refused the document. A length over 1,000,000 pt, which the engine
  ignores, is refused there and in the padding and the margin. A length is a plain
  number with its unit right after it, such as `12mm`; `12 mm` is refused, as in the
  other length fields. A gap and a fixed column or row of a grid can now be over
  10,000 pt, and a ratio or a share over 1,000. ▲ is off at the most columns and
  rows a grid can have, and no longer removes rows from a grid that has more than 64.
- **A layout setting the Designer cannot edit where the item is can be seen and
  removed.** That is a top or bottom padding or margin of a table placed directly in
  a flowing body, a padding of a rectangle, an ellipse or a check mark, and a
  padding, a margin, a span, a gap, an alignment or a ratio that the connected engine
  does not have. On an engine that takes no `box` on a table, the place, the size and
  the spacing of a table are not offered. An edit of one side of a padding or a margin
  of a table placed directly in a flowing body no longer writes the top and the
  bottom, which do nothing there.
- **The page margin in the Designer takes only what the engine can read, in every
  unit it can.** A margin over 1,000,000 pt is refused. A side can be in `em` or
  `rem`.
- **The name and the version of a template, and the title, the description, the
  language, the locale and the currency of the document, are one row each in the
  Designer's document settings,** and × removes the setting. A value the row has no
  way to show, such as a list or a text of more than one line, has a note that says
  so; leaving the field of such a text used to join its lines. Typing only spaces
  removes the setting; the spaces used to be written. A setting the connected engine
  does not have is shown while the file has it, so it can be removed; it used to be
  invisible. The locale and the currency now need an engine with `template.defaults`
  as well as `template.defaults.document`. The explanations of the name, the
  version, the title, the language and the locale are behind a `?`. A setting the
  engine adds to the template, to its `document` or to its `defaults` gets a row in
  "More template settings" or "More settings".
- **Clearing the last layout setting of a rectangle in the Designer leaves an empty
  `box`,** whichever field, button or move does it. The `box` used to be removed too,
  and the engine refuses a rectangle without one. The switch of a grid to a row or a
  stack, and of the body to flowing, removes the span or the Y of such a rectangle,
  which it used to leave in the file. "Fix" in the diagnostics leaves the `box`, too,
  and the `cell` or `item` of a repeat that held only the keys it removes.
- **A named style whose last setting is removed in the Designer stays, without
  settings,** in its place and with its comment; it used to disappear from the file
  while items still named it. A data item whose last key is removed, such as its label,
  stays too, and so does a declaration of `bindings` or, where an edit of the AI copilot
  removes its last key, a named format. Deleting one works as before.
- **"More settings" of a named style and of the document defaults uses the
  section names of the item panel.** Letter spacing, underline and vertical
  alignment are under "Text", overflow is under "Overflow", the border is under
  "Fill and border", and a setting the Designer has no section for is last. The
  separate headings these two lists had are gone. An empty corner radius of a
  named style shows 0 in gray.
- **An unset setting in the Designer's panel shows the value the item renders
  with, in the field itself.** A font size taken from a style reads 18 in gray,
  a select reads "Regular (not set)" instead of "(default)", and a colour is a
  swatch with its name. The line below no longer repeats the value: it says
  only which style, level above or document default it comes from; on an item's
  own settings, clicking a style or the document defaults opens them. In a
  table's text, row, column, group and conditional formats, and on a repeat's
  cell or a card, the source is text only. A value that nothing in the document
  sets is no longer said to come from the document defaults. The ▲▼ buttons
  start from the value shown, so a letter spacing of 2 from a style steps to
  2.5.
- **"More settings" in the Designer offers only the values the connected engine
  supports.** With an older engine, "Strict" is no longer in the list of
  line-break rules. A value the file already has stays in the list.
- **The ▲▼ buttons in "More settings" of a named style and of the document
  defaults move by a step that suits the setting, and keep the decimals you
  typed.** Letter spacing and border width now step by 0.5, where they stepped
  by 1. A step up from a corner radius of 4.0625 gives 5.0625, where it gave
  5.06.
- **The corner radius in "More settings" of a named style takes a percentage,**
  such as `50%`, as an item's own does. A radius already written as one can now
  be edited there. A negative radius in `em` or `rem`, which the engine
  draws as square corners, is no longer accepted: one already in the file is
  kept and can be removed with ×.
- **The Designer refuses an entry the engine cannot use in more fields.** The
  width of a column, the cell size, the gaps and the ruby size of a character
  grid, and the font size of a fragment took anything, such as `abc` or `-1`,
  and wrote it to the file. They now write nothing and show the old value
  again. So does a text's ruby size over 1000000. In these fields a length is now
  written as in the other length fields: digits, then the unit with no space.
  `4 mm`, `+4mm` and `.5em`, which the engine reads, are refused too; type `4mm`
  and `0.5em`. One already in the file is kept. The ▼ button of a character
  grid's cell size and gaps no longer goes below the lowest value.
- **A row height, a minimum row height, a header row height and a repeat's column
  and row gap in the Designer can be up to 1000000 pt,** as in the engine. They
  stopped at 10000. Switching a table to a fixed row height now starts at its
  minimum height in that range as well.
- **One click on ▲ or ▼ in the Designer brings a value outside its range back.**
  The click starts from the end of the range the value is past, so a cell gap of
  `-1.5` steps up to 1 and 5000 lines step down to 4095. This holds for the
  counts, the cell size and the gaps of a character grid, the counts and the gaps
  of a repeat, the row heights of a table, the font size and the line height of
  an item and the font size in a table's text settings. Where the other count of
  a repeat leaves room for one cell or none, both buttons are disabled; empty the
  field instead. In all of these fields, and for the lengths and numbers in "More
  settings", a button that can do nothing is disabled on its own.
- **`formatLength` of the Designer package returns `null` where the numeral it
  would write is 1e21 or more,** which is spelled with an exponent. It returned
  a number or a text no field reads back.

### Removed

- **The diagnostic code `horizontal_overflow`**, deprecated in 0.3.0.
  Nothing has emitted it since 0.3.0, and it is gone from the code registry
  and the Designer's catalogs. Each reason it covered has its own code:
  `sheet_overflow`, `child_overflow`, `grid_column_overflow`,
  `flow_item_overflow`, `flex_row_overflow` and `vertical_text_overflow`.
- **The diagnostic code `vertical_style_ignored`**, deprecated in 0.3.0.
  No release ever emitted it, since the block-level knobs it was reserved
  for apply to vertical text. A host that translates or matches on it can
  drop it.
- **The diagnostic code `grid_cell_overflow`**, deprecated in 0.3.0.
  Nothing has emitted it since 0.3.0. Match `grid_row_overflow` and
  `grid_span_overflow`, which report the two conditions it covered.
- **`page.margin` as a `[top, right, bottom, left]` array**, deprecated in
  0.3.0. It is now a parse error, and the message names the per-side map
  to write instead, `{ top, right, bottom, left }`; one number for all four
  sides works too.
  The catalog schema no longer offers the array. The Designer shows an
  array margin as the 25pt default, and the first margin edit replaces it.

### Fixed

- **PHP and Go SDKs: the message of a call the engine refuses is whole.** It was
  cut at 80 characters, which could drop what to correct. It is now cut at 400,
  where the engine cuts it.

- **An image that is damaged or too large for the decoder of its format no
  longer fails the whole document, unless it is a PNG damaged in its pixels.**
  A JPEG over 16,384 px on a side, a GIF over 12,500,000 px, a PNG whose rows
  are over 64 MiB, a PNG or a JPEG whose header is damaged, and a GIF or a WebP
  whose header or first frame is damaged were accepted, and then no PDF or
  preview could be made. Such an image is now refused like any other unusable
  one: in a template's `src:` it is the error `invalid_image_asset`, and one
  from the params is left out with the warning `invalid_image_data`. A WebP that
  holds a lossy frame larger than its canvas is refused too, also when that
  frame is only in its metadata. To know whether an image can be drawn,
  preparing a document decodes each GIF and WebP in it once, also for `inspect`
  and for a preview of another page. `validate` does not read images and is
  unchanged. In a table or a repeat, such an image still counts toward
  `maxCellImages`, now at most once however many rows name it.
- **A `char_grid` no longer loses the end of its text without a word.** In a
  flow body, a long text could stop well before the page limit with no
  diagnostic, when several sheets fit on one page or when marks such as `。`
  hang in the last cell of their lines. The text now goes on to its end, or
  to the page limit, which is reported (`page_overflow`).
- **A mark that hangs in the last cell is no longer counted against the one
  sheet of a `char_grid` outside a flow body** (a band, an absolute body, a
  container, a `repeat` cell). A grid of four cells dropped the `。` of
  `あいうえ。`, or the `え` of `あい。うえ` though its cell was empty, with
  `char_grid_overflow`; both are now drawn whole. When the end of a base run
  with a reading is dropped, the part that is drawn now carries only its own
  share of the reading. A dropped character no longer warns `missing_glyph`.
- **An image in a `data:` URI of the largest size, or one byte less, is no
  longer refused.** The base64 padding was counted as image bytes, so a
  payload of 8,388,607 or 8,388,608 bytes was refused as one of 8,388,609.
  The size in the error is now the size of the image.
- **In the Designer, the style fields of a table show the values the page is
  drawn with.** They now follow the order in which the engine looks a style up:
  - A row condition shows the background of the body rows, which a matching row
    keeps, where it showed none.
  - The alignment of a QR code or image column, and the vertical alignment of a
    `cell` column, show the header row's, which the label follows, and not the
    body rows'.
  - Where the label of a text or cell column aligns another way than its cells,
    a `?` beside the control says how.
  - A value that comes from the table, its header row or its body rows says
    so. It said "Inherited" before.
  - A `cell` column no longer shows the background of a named style, which it
    does not draw.
  - The sample row of the column sheet is aligned as the cells are, where it
    followed only what the column sets itself.

  A `char_grid` inside something that sets `textCombineUpright: all` says "Off
  (not set)" for "Horizontal in vertical", where it said "Not set".
- **In the Designer, a border key with nothing after it (`borderWidth:`) no
  longer hides the border of a named style.** The page draws that border; the
  controls showed none. On a table it no longer turns the look into "Custom".
- **In the Designer, an error in reading the definitions is no longer a
  button.** Its path is a place in that file and not in the template: a click
  selected an item that does not exist, or raised an error in the page when a
  key was not ASCII, such as `合計`. The row now only shows the message. So
  does an error in reading the params, which has a path from this version on,
  and one whose place in the template cannot be selected.
- **In the Designer, leaving the pattern of a page number, or the text a list
  shows when its rows do not fit, no longer joins the lines of it.** A text of
  several lines in the file was written back as one line when the field lost the
  focus with nothing typed. The row now says that the value cannot be changed
  there. So do the other text settings that are drawn from the engine's list of
  settings.
- **The Designer no longer fails to draw the diagnostics when an item nested
  very deep in the template has an unknown key.** The row shows the message,
  without a button that removes the key.
- **A `text` with `spans` in an `auto` grid column is no longer broken one
  character per line.** The column counted nothing for it and was 0 wide, with
  no warning. It is now as wide as the longest paragraph, as for a `text:`
  one. The same holds in a row child with `flexGrow: 0`. A column that also
  holds `text:` cells can get wider than before, and the `fr` columns beside
  it narrower: a `spans` text longer than the grid takes all the width the
  `auto` columns can have. The cell's `minWidth`, `maxWidth` and left and
  right margins count in the column as well.
- **The key descriptions of `borderColor` say that a side left out of the map
  is black**, not that it has no colour. Those of `borderStyle`'s sides now
  say that a side left out is `solid`. Rendering has not changed.
- **A template name the file system cannot look up is a failed result in the
  Ruby, Python and Java SDKs.** Some raised an exception from `generate`: in
  Ruby a very long name, a link that never ends, and text in a broken or
  incompatible encoding; in Python a link that never ends (3.11 and 3.12) and
  an unpaired surrogate; in Java a name that no path can be made of. The kind
  is `template_not_found`, as in the other SDKs. In Ruby, a template
  directory that cannot be reached, for example for lack of permission, is
  that failure too instead of an exception. Also in Ruby, a template whose
  name or root is Japanese text tagged as binary now renders; it raised a
  `UsageError` about the params.
- **The Go and JS SDKs no longer refuse some templates that are inside the
  root.** In Go, a root of `.` refused every name, and any relative root
  refused a template that is an absolute link into it. In JS, a template
  linked to a directory of the root whose name starts with `..`, such as
  `..shared`, was refused. In both, a root with `..` after a link, such as
  `current/../shared`, refused every template unless both readings of the
  path led to the same place.
- **`borderRadius` no longer disappears when `borderColor` writes black on
  only some sides.** A side that is left out is drawn black, but it counted as
  another colour, so the border was drawn one side at a time with square
  corners and the warning `border_radius_ignored`. An unset side now counts as
  black, and `#FF0000` and `#ff0000` as one colour; a table whose sides differ
  only that way now draws its inner lines in the colour instead of black. A
  dashed or dotted border written that way now runs around the box as one
  line, and a solid one with `opacity` no longer has corners darker than its
  sides.
- **In the Designer, a setting made under a key that the template writes as `~`
  or leaves empty, such as `header: ~`, `style:` or `columns:`, is now written,
  and the comments there stay.** It was refused, in the panel without a word.
  Where a control puts a whole map or list at such a key (a merge field, one
  side of a padding, a margin or a border, the area of the body, a display
  condition, a table's first row condition, the field of a mark, the pattern of
  a default format, a header or footer), the comments went with the null; they
  now stay, as they do at a null `offset:` of a line's end and a null `margin:`
  or `size:` of the page. They still go where what is written has no entry to
  stand before: a list of names, a keyword of the typesetting settings, or an
  empty map such as a circle that is always drawn. The fix for a shape without a size is now
  offered for such a `box:` too, the alignment and weight of a data item for
  such a `recommendedStyle:`, and the name of an item for such an `id:`. A
  header or footer written that way can now be added. The patch operations of
  `designer-core`, which an AI provider sends as well, follow the same rules:
  `putValue` of a map or a list that has an entry keeps the comments of the
  null it replaces.
- **The Designer shows the text settings an item takes from a repeat's cell, a
  card or a table column.** A text in a cell set to 14pt is drawn at 14pt, but
  the toolbar and the panel showed 10. They now read the cell or the card, and
  in a table cell also the column, the table's `row` and the table. In a bold
  cell the B button is pressed, and pressing it writes `fontWeight: normal`,
  where it used to write `bold`. A text in a vertical cell is offered the
  settings of vertical text.

- **The ▲▼ buttons work on an empty number or length in a named style's "More
  settings" in the Designer.** They did nothing on an empty corner radius, border
  width or letter spacing. They now start from the engine's initial value, or
  from 0, and an empty corner radius or letter spacing shows its unit, pt, and
  an empty opacity shows %. The corner radius no longer steps below 0, where the
  engine ignores it. A negative radius already in the file is kept and can be
  removed with ×.
- **The ▲▼ buttons for the font size, the border pen width and the corner
  radius in the Designer keep the decimals you typed.** A step up from 10.25
  gave 11.3 and now gives 11.25; a pen width of 2.25 stepped to 2.8 and now
  steps to 2.75; a corner radius of 2.25 stepped to 3.3 and now steps to 3.25.
  The all-sides page margin, which kept its decimals already, now steps down to
  0 from a value just above 1, such as 1.0000001, where ▼ did nothing.

- **The Designer no longer measures the page by a top or bottom margin the
  engine refuses.** A side such as `"36"`, `"1e2"` or `-5` was read as a
  length. The page height now counts as unknown until the margin is fixed: a
  footer item placed by that height goes to the top of the page, and switching
  the body back to flow does not keep the space above the first item.
- **Switching the body to fixed positions in the Designer writes `0`, not
  `-0`,** for a position just below zero.

- **Switching an item between data and text in the Designer keeps the whole
  binding.** Switching to text dropped `scope`, `placeholder` and a format the
  text cannot carry, and emptied the field for a key such as `品名`. They now
  go to the item's `bindings:`, and come back when it is switched to data.
  Switching a text such as `{f1}`, where `bindings:` says that `f1` stands for
  `品名`, wrote `f1` as the data key, so the value no longer printed. It now
  writes `品名`. An engine too old for `bindings:` gets what `{key:format}`
  can say, as before. The switch to text uses a declaration the item already
  has instead of adding a second one, and no switch or text edit drops a
  declaration that is used after the 64th field of a text or a link. Choosing
  `total` from the insert menu, in an item whose `bindings:` reads another
  field as `total`, now prints `total` and not that other field. The menu also
  keeps a `bindings:` entry that names no field, and takes another name. A
  switch back to text no longer brings back a mixed text kept by an older
  switch. When an item can't be switched, the Designer now says why.

- **Deleting something in the Designer no longer breaks a YAML alias that
  uses it.** When an item, a key or a value held an anchor (`&d`) and an
  alias (`*d`) outside it used that anchor, deleting or replacing it left the
  alias without its anchor, so saving and undo failed; with an earlier anchor
  of the same name, the alias silently took that value instead. Such an edit
  is now refused and changes nothing. When switching an item between data and
  text, or editing its text, leaves a `bindings:` entry unused, that entry is
  now kept if another item shares it. When the Designer refuses an edit because
  of an alias (deleting, moving, duplicating or grouping an item, changing or
  clearing a value, renaming or deleting a data item, renaming or deleting a
  format), it now says so in a bar above the page, the settings or the data
  items.

- **A form in the Designer stays open when its edit is refused.** The form
  that adds a data item, the forms that add or edit a display format or a
  named style, the one that registers a style from the selection, and the rows
  that rename or delete a format or a style closed after an edit the document
  refused, so what was typed was lost. The form that adds a data item also
  left a selection on an item that was not added. Each now stays open with
  what was typed. A dialog says the reason itself: that a YAML alias shares
  the value, or that the document did not accept the edit. Outside a dialog, a
  YAML alias is named in the bar above the settings or the data items, and a
  full edit list in the status line of the data items, both as before. The
  lists of formats and styles say any other reason in their own line.

- **Moving an item in the Designer no longer changes what a YAML alias
  points at.** With two anchors of the same name in a template, moving an
  item that held one of them, or an alias to one, could silently give an
  alias the value of the other. Such a move is now refused and changes
  nothing, as a move that left an alias without its anchor already was.

- **Duplicating an item in the Designer no longer ties other items to the
  copy.** The copy kept the original's anchors, so an alias further down used
  the copy's value from then on, and editing the copy changed that item too.
  The copy's anchors now get a new name (`&d` becomes `&d1`), and the aliases
  inside the copy follow it. An item whose copy cannot keep an alias to a
  value outside it, because the item uses the same anchor name again, is not
  duplicated.

- **A vertical `spans` text no longer puts one column on each page when its
  box is narrower than a column.** With `textOverflow: shrink` or
  `ellipsis`, such a block directly in the flow was split into a page per
  column. It is now placed whole on one page and warns
  `vertical_text_overflow`, as `visible` already did. The columns past the
  first extend left of the box, and off the paper when the box is near the
  left edge: widen the box, or lower the font size or the `lineHeight`.

- **Renaming or deleting a format in the Designer now finds every place that
  uses it inside nested repeats.** A list inside a table cell or a card reads
  the rows around it, but was taken to read top-level data, so a rename could
  leave the old name in the list's text or its `bindings:`. Cancelling a
  refused rename now also removes the reason from the screen.

- **The Designer no longer renames a format to a name that a text using it
  cannot carry.** `{key:format}` takes ASCII letters, digits, `_` and `-`
  only, while a `formats:` entry takes any name. A rename to `締め日` turned
  the text into `{total:締め日}`, which prints with its braces, and a name
  holding `}` could be read as another field. Such a rename is now refused with
  the reason; a format used only by `format:` keys still takes any name.

- **The Designer's link field no longer refuses a URL that starts or ends
  with U+0085, and can replace a stored URL that ends in U+FEFF.** The field
  removed the characters JavaScript's `trim` removes, and the engine removes
  the characters Rust's `trim` removes. The two differ in U+0085, which the
  engine removes and the field kept and then refused as a control character,
  and in U+FEFF, which the field removed and the engine keeps. The field now
  removes both, so it accepts the URLs the engine accepts. A `link.url`
  written into the file with a trailing U+FEFF has no link in the PDF; typing
  the URL without it into the field used to change nothing in the file, and
  now writes the URL without the U+FEFF.

- **A flex row or column now chooses which clamped children to freeze by
  CSS's sign rule (Flexbox §9.7 step 4c) when a `minWidth` and a
  `maxWidth` clamp children in the same round.** With one child clamped
  up to a `minWidth` and another clamped down to a `maxWidth` in the same
  round, both used to stop flexing at once. A 100pt row of a `flexGrow: 1`, `flexBasis: 0` child with
  `minWidth: 70` and one with `maxWidth: 10` resolved to 70 and 10,
  leaving 20pt unused; it is now 90 and 10. When the amounts the clamps
  moved the children add up to a positive number, only the children
  clamped up to their `minWidth` freeze, and when they add up to a
  negative number only the children clamped down to their `maxWidth`
  freeze.

- **A column child's `minHeight` and `maxHeight` now bound its border box
  when it has a top or bottom margin.** A `flexGrow` child in a definite
  height column read the bound as including its margins, so one with
  10pt top and bottom margins and `maxHeight: 50` grew to a 30pt border
  box. It now grows to 50, as a row child's `maxWidth` already does with
  its left and right margins.

- **A negative `maxWidth` no longer makes a shrinking flex row overflow.**
  A child with `maxWidth: -50` (or a small `maxWidth` under a larger
  negative left margin) kept its negative size while the row computed
  how much the other children had to shrink, so those children shrank
  less than the row needed, by up to the size of the child's negative
  outer width, and the row was wider than its container, with a
  `flex_row_overflow` warning. A negative
  `maxWidth` now acts as 0, and the row fits.

- **A long `list` entry or a `textOverflow: ellipsis` line no longer takes
  time that grows with the square of its length.** Cutting a line to end
  in `…` shaped the whole remaining line again for every character it
  removed, so a 10,000-character entry took about 5 seconds and a
  30,000-character one about 46. The line is now shaped once (and its
  leading characters that decide no script once more), and a cut point
  that HarfBuzz reports as safe takes its width from the shaping of the line; the text
  before a cut whose shaping can differ (kerning, ligatures, a cut inside
  a combining sequence) is shaped by itself, at most 64 times per line.
  The text kept before `…` is the same as before, except on a line where
  more than 64 such cuts lie between the end of the line and the longest
  prefix that fits with `…`: once 64 prefixes are shaped, only cuts whose
  width is known are considered, so the kept text can be shorter than the
  longest prefix that fits, never longer, and is empty (only `…`) when no
  cut with a known width fits. The kept text still fits the box with `…`.

- **A flex-row child that does not grow now keeps its `minWidth` and
  `maxWidth` in a row where no child grows.** A row child with no `w` and
  no `flexGrow` (the default 0) was laid out at its content width while
  its own box was drawn at the bound, so a child narrower than its
  `minWidth` was overlapped by the next one and a child wider than its
  `maxWidth` left a gap after it. The row now reserves the bounded width,
  the same as CSS. Whether a row shrinks is now decided from each child's
  width clamped to its `minWidth`/`maxWidth`, so a row whose content
  widths fit but whose `minWidth` values do not now shrinks the children
  without a `minWidth`, and no longer warns `flex_row_overflow` when the
  shrunk row fits. In a shrinking row, a child stopped at its `maxWidth`
  no longer leaves part of the row unused: its siblings fill the row.

- **A template parse error in a section's or a container's own fields is no
  longer reported at an item inside it that repeats the same mistake.** When
  a flow body's `gap` or `box` held a bad value and an item in it held the
  very same one, or a container's `box` held an unknown key that a child's
  `box` repeated, the error was reported at the item, with its line and
  column dropped. It now stays where the parse failed: the body, with its
  line and column, or the container. An unknown key on an item itself is
  still named, so the Designer's "remove this key" fix is still offered.

- **The key catalog's length pattern admitted strings the engine refuses.**
  The `pattern` on a length string (`"10mm"`, `"5%"`) and on a grid track's
  `fr` weight checked only the END of the string, so `"abc10mm"` passed it.
  Both are now anchored at the start as well and state the number the parser
  reads, so a tool validating against `catalog.schema.json` refuses a string
  the engine refuses for its shape. A value too large to represent
  (`"1e400mm"`) still matches the pattern and is refused by the engine.

- **An SVG's viewBox must be between 0.001 and 1,000,000 units on each
  side**, with its origin within ±1,000,000,000; an SVG outside that is
  refused like any image the engine cannot read (`invalid_image_asset` for
  a template `src:`, `invalid_image_data` for a params value). The limits
  keep the scale from the viewBox to the image box, and every coordinate
  derived from it, far inside single precision; an extreme viewBox could
  overflow the scale or round it to zero.

- **The XML parser refuses some SVGs it read before.** Three of them are
  not well-formed XML: `xmlns` written twice on one element, a processing
  instruction named `xml` in any case (such as `<?XML?>`), and a
  character reference to a surrogate or to a value above `U+10FFFF`. Two
  are valid XML: an XML declaration with a line break or a tab right after
  `<?xml` (write a space there instead), and an element with more than
  65,535 attributes. Each is refused like any image the engine cannot
  read: `invalid_image_asset` for a template `src:`,
  `invalid_image_data` for a params value.

- **A `fit: none` or `fit: cover` image is drawn at most 1,000,000 pt wide
  or tall.** Past that — an SVG with a very large viewBox under `none`, or
  a long thin image under `cover` — the image is drawn at its `contain`
  size with a `length_out_of_range` warning.

- **A GIF whose first frame is not exactly its logical screen is refused.**
  The engine draws only a GIF's first frame, at the logical screen's size,
  so such a GIF was embedded in the PDF with fewer or more pixels than its
  declared size, and stretched in the PNG preview. It is now refused like
  an image the engine cannot read: `invalid_image_asset` for a
  template `src:`, `invalid_image_data` (a warning, the image is skipped)
  for a params value. A GIF whose first frame is its whole screen, which
  is what encoders normally write, loads as before.

- **A lossy WebP whose size fields carry a scaling code is laid out at its
  real size.** The engine read the width and height of a lossy WebP with
  their top two bits included, but those bits are a scaling code and only
  the low 14 bits are the size, which is what the PDF and the PNG preview
  draw. Such an image was laid out with the wrong aspect ratio (a 3x2
  image as 3x16386), or refused by the pixel cap it fits. Its size is now
  read the way it is decoded. Encoders normally write a scaling code of
  zero, so ordinary WebP images are unaffected.

- **Content that exactly fits is no longer moved to the next page or
  dropped.** Rounding in the arithmetic could count one too few: three
  19.2pt lines in a 57.6pt box held two, so a list drew one entry and `+2`,
  long text split a line early, and the last row of a table that filled the
  page went to the next one (with `autoPageBreak: false` it was dropped
  with `row_overflow`). The same applies to any items stacked in a flow
  body, to the cards of a `repeat_flow`, to the columns of a vertical list
  or text and to the rows of a `repeat` with `breakBefore: auto`. A
  `keepTogether` table that starts partway down a page and is exactly as
  tall as the region now always moves to the next page as a whole instead
  of splitting, and an item that exactly fits the region no longer warns
  `section_overflow`. An excess of up to 0.01pt now passes, as the
  overflow warnings already do. Templates that sit on such a boundary can
  place later content differently and have a different number of pages.

- **Text that exactly fills its line is no longer broken.** Rounding in
  the arithmetic could make a line of text a little wider than its box, and
  the last character or word dropped to a line of its own, without a
  warning: nine 14.4pt characters in a 129.6pt box took two lines. The same
  happened in vertical text, `spans` and table cells, and to padded text in
  an `auto` grid column or a `row` that takes its width from that text. A
  line may now be up to 0.01pt wider than its box, as the overflow warnings
  already allow. Such text usually takes fewer lines than before.
  It can take one more when a word is exactly as wide as the line: the word
  now moves to the next line whole instead of being cut in two. Content
  after the text can move up or down, a document can have a different number
  of pages, a `text_overflow` or `vertical_text_overflow` warning can go
  away or appear, and `ellipsis` can cut at a different place.
  `textOverflow: shrink` can settle on a very slightly different size.

- **Text that fits its box as drawn is no longer broken.** Lines were
  filled with the sum of the characters' own widths, which is longer
  than the drawn text when a font joins letters (`office`), when
  `textSpacingTrim` tightens brackets, and in vertical text with
  brackets or commas. So an `auto` grid column, a child of a `row` and a
  vertical text or table row with no height could be sized for their
  text and still break it, without a warning. A paragraph that fits as
  drawn now stays on one line (one column, in vertical text) in every
  box, one with a written size too. Such a box can become shorter, or
  taller when a `maxHeight` had split a vertical text in two; content
  after it moves, and the number of pages can change. `text_overflow`
  and `vertical_text_overflow` warnings, `ellipsis` and `shrink` go away
  where the text now fits. Full-width spaces at the end of a text, or a
  text of nothing else, no longer add empty lines when the rest fits.
  With `hangingPunctuation: allow_end`, a comma or full stop that fits
  as drawn no longer hangs, so a right-aligned or centred line moves
  back by its length (half of it when centred), and a vertical box with
  no height grows to include it. Text that needs several lines breaks
  where it did before.

- **A vertical column that ends in hung punctuation is placed by its real
  length.** With `hangingPunctuation`, a comma or full stop past the end
  of a column was taken for longer than it is drawn, so a box with no
  height was shorter than its text (26.3pt for `国国国。` at 10pt, now
  30pt), and a column with `textAlign: right` or `center` started too low.
  A `textCombineUpright: all` cell that ends in such a character and holds
  others now counts whole in the height of the box.

### Security

- **The Docker image is built on Debian 13** (`gcr.io/distroless/base-nossl-debian13`)
  in place of Debian 12, whose base image still lacks the fixes for four
  published flaws in glibc. The engine calls none of the affected functions
  itself, and the image runs no setuid program. Nothing changes in how the image
  is run.
- **A name in a template (data keys, ids, style and format names, colors and
  the like) has at most 1,000 characters.** A template with a longer one is
  refused with a `parse_error` (see Changed).
- **Every SDK refuses a `templates.yml` or `definitions.yml` that is a link
  out of the template root.** Only the template's directory was checked, so
  such a file was read. It is now a failed result, of kind
  `template_escapes_root` or `definitions_escapes_root`. Links to another
  place in the root work as before, and so does a root that is itself a link.
  **If your template files are links to files kept elsewhere**, as in a
  layout made by Nix or Bazel, make the directory that holds those files the
  template root, or keep the files inside the root. On
  Windows and macOS, write an absolute link with the same upper and lower
  case as the root.
- **The .NET SDK refuses a template whose links lead out of the template
  root.** Some arrangements of links passed the check, and a template outside
  the root was used; it is now a failed result of kind
  `template_escapes_root`. A root that is itself a link now works, and so does
  a template linked by its real path when a directory above the root is a link.
- **A `link:` URL can no longer name a user before the host.** In
  `https://bank.example@evil.example/` the text before the `@` is a user
  name, so the link opens `evil.example` while a viewer's link preview
  and the printed page read `bank.example`. The engine now writes no link for
  an `http:` or `https:` URL with an `@` before the host, and reports
  `link_url_userinfo`.
- **An SVG with very large or infinite coordinates no longer crashes the
  renderers.** Both backends draw in single precision: two shapes far
  apart made the PDF backend panic when it combined their bounds, a curve
  far outside the image made the PNG preview's rasterizer panic (in debug
  builds; release output was undefined), and an infinite or NaN coordinate
  made either backend drop the shape silently. After the transforms apply,
  a coordinate may now lie at most 1000 viewBox widths (x) or heights (y)
  from the viewBox origin. A shape with a coordinate farther out, or with
  an infinite or NaN one, is not drawn; a stroke wider than 1000 times the
  viewBox's smaller side is not drawn (the shape's fill still is); and a
  gradient whose coordinates, radius or transform entries exceed twice the
  range is not used. Each warns `svg_unsupported`. The image is clipped to
  its viewBox, so a shape lying wholly that far out was invisible anyway;
  only a shape that crosses the viewBox and also reaches past the range
  has a visible part left undrawn. The PNG preview also skips, without a
  diagnostic, a shape reaching more than 16,777,216 px from the page's
  corner, which
  with this range happens only for an image drawn more than about 16,800
  px wide or tall (about 5,600 px with a stroke as wide as the stroke limit
  allows).

- **An SVG arc can no longer exhaust memory.** One elliptical arc in path
  data was flattened into a number of curves that grows with its radius,
  so a short SVG in params with a very large radius could ask for billions
  of curves. Each arc is now flattened into at most eleven curves, accurate
  to 0.1 units or a millionth of the radius, whichever is larger; an arc
  whose radius (after enlarging it to reach its endpoint, as SVG requires)
  is at most 100,000 units of the path's own coordinates draws exactly as
  before.

- **An SVG with many XML namespaces is parsed in less time.** For an
  element that declares a namespace and inherits many others, the XML
  parser took time that grew with the square of their number.

- **Splitting Thai text into words takes less memory.** Each word the line
  breaker finds in a Thai text now reserves storage for its own characters
  only. Lines break where they did before.

- **What a definitions, params or template document holds in all is
  bounded.** With its aliases expanded, a document may hold 4,000,000 keys,
  values, lists and mappings and 16 MiB of text, and its anchors (`&name`)
  200,000 values and 16 MiB of text. A document over one is a parse error
  that names the limit.
- **Wrapping some texts into lines takes less time and memory.**

- **YAML aliases are bounded: the aliases of one document replay at most
  100,000 events, at every YAML door.** The old limit grew with the
  document, so a document inside the 16 MiB input cap could expand to some
  10^8 nodes (the "billion laughs"). Sharing a style through an anchor
  still works: 500 references to a style of a few keys read well inside
  the bound. A document
  past the bound is a `parse_error`.
- **A mapping key that is not a string is refused in params, definitions
  and locale packs too**, with no deprecation release.
  Templates have refused one since 0.3, because the typed read buffers some
  mappings and can read a numeric key as a field number; which mappings it
  buffers is a detail of serde rather than of the wire, so the one YAML
  reader now refuses the key in every document.
- **The npm advisories on build tooling are cleared**, one of them critical:
  `vite` and `@vitest/mocker` in the npm package's and the site's lockfiles.
  Both are build and test tooling; no published package depends on either.

### For contributors

- The Docker housekeeping targets are `make docker:clean:containers`,
  `docker:clean:volumes`, `docker:clean:images` and `docker:clean:all`,
  and each resource prints as removed or kept with the reason. They
  replace `clean:cache` and `clean:images`; `clean:target` now removes only
  the tree's host `engine/target`, and the target slot volumes moved to
  `docker:clean:volumes` (`SLOT=<k>` still resets one).
- The engine gates run in a toolchain image pinned by digest
  (`ghcr.io/kengos/shojiku-toolchain`) that already holds rustfmt, clippy
  and `cargo-llvm-cov`, so a first run installs none of them, and
  `make docker:clean:all` is safe at any time: the next gate pulls the image
  and downloads the crates again. The only cache left is the
  `shojiku-cargo-cache` volume; the old `shojiku-cargo` and
  `shojiku-rustup` volumes are no longer used, and `docker:clean:volumes`
  removes them. `make engine:budget` now fails when the Makefile's toolchain
  versions and `docker/toolchain.Dockerfile` disagree, and `make engine:lint`
  when the pinned image does not hold the versions its tag names.
- `docker/toolchain.Dockerfile` also installs the wasm32 target, git,
  `cargo-deny`, `wasm-bindgen` and `wasm-opt`, the last three as release
  binaries checked against per-architecture checksums in the Makefile, so
  once the gates pin an image built from it, a first `make engine:verify`
  installs nothing. `cargo-deny` is now pinned (`CARGO_DENY_VERSION`).
  `make docker:toolchain` builds the image locally (`PLATFORM=` picks the
  architecture) and checks that it holds the pinned versions; the publishing
  workflow runs the same check on both architectures of what it pushed.
- The engine gates now run that image, so after `make docker:clean:all` the
  first `make engine:verify` downloads the crates and installs no tool.
  `engine:deny` and `engine:wasm` check the version of `cargo-deny`,
  `wasm-bindgen` and `wasm-opt` rather than only that they exist: a pull
  request that moves one of those pins ahead of the image (a `wasm-bindgen`
  bump, say) fetches that checksum-checked release into the cargo volume
  instead of running the image's older copy.
- `make docker:scan` runs a trivy image pinned by digest
  (`TRIVY_IMAGE` in the Makefile) instead of `aquasec/trivy:latest`. The
  scanner is handed the docker socket, so a moved tag no longer reaches the
  host. The vulnerability database is still downloaded fresh on every scan;
  a new trivy release, with its newer detection logic, waits for someone
  to bump the pin by hand.
- CodeQL scans the GitHub Actions workflows (`.github/workflows/codeql.yml`)
  on every pull request and `main` push that touches them. It looks for
  script injection, a privileged trigger checking out a pull request's
  code, cache or artifact poisoning, and jobs left on the default token
  permissions, including in the workflows that publish. It analyses only the
  workflows, not the Rust, TypeScript or SDK code.
- The `ci.yml` and `release-artifacts.yml` workflows now
  state their token permissions in the file
  (`permissions: contents: read`) instead of taking whatever the
  repository's default is. Their jobs only read the repository, so each
  job's `GITHUB_TOKEN` can read the repository's contents (and the
  metadata every token can read) and nothing else, and changing the
  repository setting no longer changes it.
- `make engine:package` builds every published crate from the tarball
  crates.io would receive (`cargo publish --workspace --dry-run`), and CI
  runs it on every pull request. A crate that reads a file the tarball does
  not carry — one outside its own directory — used to pass every gate and
  fail only on crates.io; it now fails in the pull request that adds it.
  `engine:verify` and `make verify` include it.
- `make gui:e2e` runs every Designer browser test under the
  Content-Security-Policy production serves the Designer with, read from
  `site/public/_headers`, and a test fails on any CSP violation. The test
  server sends no CSP, so a policy that blocked the Designer's own `blob:`
  images and PDF preview used to pass every browser test and show up only
  on the hosted preview. A new test places an image, which loads it through
  a `blob:` URL.
- `make proof:published:image` checks the published container image the
  way the other `proof:published:*` targets check the SDK packages: it
  pulls the version's tag from ghcr.io and Docker Hub, fails unless both
  hold the same digest with amd64 and arm64 images, and runs that digest
  from each registry to check its version, render the bundled example, sign
  and verify the result, and start the MCP server. The image publishing
  workflow runs it right after each push, on both architectures, so an
  image that was pushed but does not run turns that publish run red. The
  tags are already public by then: the proof reports a broken image, it
  does not hold one back. `make proof:published` now includes it.
- `make release:check` checks the workflow that publishes the packages, and
  CI runs it on every pull request. It fails when a
  publishing job stops waiting for the approval of the `release`
  environment, when a job has a permission or a secret that is not on its
  list, when a publish could start after a failed build, and when another
  workflow uses the publishing secrets. It needs Python 3 with PyYAML and is
  not part of `make verify`.
- CI runs every job on every pull request, and a new last job, `All gates`,
  fails unless all the others succeeded, so a branch rule can require that one
  check. Until now a pull request that changed only documentation skipped
  `ci.yml` and ran a smaller workflow, `site-docs.yml`, which is removed. A
  pull request whose head commit says `[skip ci]` still runs nothing; once the
  check is required, it cannot be merged until a commit without it is pushed.
  `make ci:check` fails when `All gates` does not wait for every job or could
  be missing from a pull request. It needs Python 3 with PyYAML, and jq, and is
  not part of `make verify`.

## [0.3.0] - 2026-10-14

This release is mostly about the Designer. In 0.2.0 a good part of the
template format could be written in YAML and nowhere else; in this one most of
it has a control in the Designer — tables, conditional formatting, grids and
n-up sheets, rich text, vertical Japanese text and ruby, links, names and
anchors, and the data dictionary. The other half of the release is the engine,
which matters most if you author templates by hand or through an AI agent: it
checks more of what it is given, refuses oversized and deeply nested input
before building a document from it, reports warnings at the item they belong
to, and serves its own syntax reference over MCP. Some entries name a
capability key in parentheses. An engine that reports the key has the feature,
so a program embedding the engine (a host) can check before relying on it.

Upgrading: three changes affect how an existing template parses or renders.
`mergeEmptyCells` now merges an empty cell into the cell on its left, as a
spreadsheet does; a table's `verticalAlign` set on a row or on the table now
reaches its cells; and a mapping key that is not a string is refused, so a
style or format named by a bare number (`5:`), which used to work, must now be
quoted (`"5":`). Two changes affect integrations: the MCP tools
`get_reference` and `get_example` return their content as embedded resources,
and a key an item does not take is reported at the item rather than at the
page body. The Fixed section lists where output changes because it was wrong
before, and the one template form under Deprecated still parses, with a
warning, until 0.4.0.

### Added

#### Designer

- **Tables.** A selected table's panel is split into collapsible sections,
  as Google Docs shows table properties, and a closed section summarises its
  settings in one line. The header row, the body rows, banded rows and every
  column share one set of format controls (font, size, bold, italic, colour,
  background, alignment), and **Text (whole table)** sets the default every
  cell starts from. Six preset styles apply a look in one click. Header
  groups can be added and removed. The rows section sets body row height
  (auto with a minimum, or fixed), header height, cell padding, what an
  empty table shows and whether empty cells merge; a table placed directly
  in the page body also gets the page-break switches (continue rows on the
  next page, repeat the header, keep the table on one page). Each control
  shows the value a cell actually renders with, and says when that value
  comes from the document's defaults. A column can print text, a QR code, an
  image or a free layout of items (**Column type**), and the column sheet,
  which lays the columns out side by side, compares and switches their
  types. The header row can be hidden on the page while its labels stay in
  the PDF's text layer.
- **Conditional formatting works the way it does in Google Sheets.** Rules
  are listed as sentences, each with tags for the formatting it adds;
  opening one shows its condition, format presets and controls, and every
  change shows on the page at once. A rule's value is picked from the
  field's choices, the sample data, or **Yes**/**No** — and **No** is new:
  it writes the boolean `false`, so a rule, a **When to show** condition or
  a checkbox can match a false flag. Rules reorder by drag or by buttons,
  the top rule winning; the engine's limit of 16 rules per table is enforced
  at **Add a rule**.
- **Containers, grids and repeats.** A container switches between side by
  side, stacked and grid at any time without losing an item, and gains
  settings for distributing free space, aligning items across the row or
  column (including by the first line of text), and dividing the space by
  ratios. A grid sets each column's width and each row's height (fit
  content, ratio or fixed), spacing per direction, fill order and how many
  cells a child spans. **Insert ▸ Place list data ▸ Grid** makes an n-up
  sheet — tickets, labels, cards cut from one page — with columns, rows,
  gaps, fill order, whether it starts on a new page, and cut marks. The
  repeated frame of a grid cell, a card or a column's free-layout cell has
  its own settings (arrangement, size, padding, fill, border, overflow,
  opacity) and its own row in the **Structure** panel, and a list of cards
  sets **Space between cards**.
- **Text styling that only YAML could set.** The Style tab is folded into
  sections and gains letter spacing, underline and strikethrough (together,
  if you want both), vertical alignment, what text does when it does not fit
  (overflow, shrink, "…", clip), opacity, padding and margin per side (with
  **Auto** margins to centre a fixed-width item) and minimum/maximum sizes.
  A page number, a list and a container get font controls; manuscript paper
  gets a Style tab.
- **Rich text is written on the page.** Double-click a text, select some
  words and press bold, italic, underline, strikethrough or a colour, and
  only those words change; plain text becomes mixed-style text on the first
  such change, in one undo step. The text's styled pieces (fragments) are
  split and merged for you, pieces you did not edit stay exactly as written
  in the file, and deleting a fragment's words deletes the fragment.
  Settings the on-page bar has no button for (size, font, named styles, a
  fragment's own link, and a bound value's field, format and blank text) are
  set per fragment in the panel.
- **Japanese typesetting.** A **Vertical text & line breaks** section sets
  text direction, character orientation, 縦中横 (digits set across inside
  vertical text, which can also be applied to selected characters), the
  line-break rules (禁則), bracket and punctuation spacing and hanging
  punctuation. A **Ruby (furigana)** section adds readings to fixed text, a
  data field or mixed-style text. A **Circle** section draws an oval around
  the printed characters, always or only when a field has a given value, so
  a single template can circle whichever option the data picks. Manuscript
  paper's grid, ruling, ruby notation, ruby size, line-break rules and named
  styles all have controls now.
- **Names and anchors.** Every item, column and cell frame has a **Name
  (ID)** field; duplicates are refused, and a rename updates every anchor
  that points at the old name. An ellipse can be drawn around another item,
  and a line end attached to one, by picking the item from a list grouped by
  section; picking an unnamed item names it in the same undo step. An
  attached end can be offset by a set distance in points.
- **Links.** A text, an image or a single rich-text fragment takes a
  **Link** whose URL can include a data field; a URL the engine would refuse
  is refused at the field. Linked items carry a chain mark on the canvas,
  and hovering or tabbing to one shows where it goes.
- **The data dictionary.** The data-item editor shows the definitions as a
  tree of groups, tables and lists, adds an item anywhere in it, and renames
  or deletes one — a rename rewrites every place this template uses it and
  every sample data set, in one undoable step, and lists what it will
  rewrite before you confirm. It also sets a field's allowed values (each
  with optional text to print in its place), value and length ranges,
  required, blank text, an example for sample generation, currency, decimal
  places, unit, a default display format and the list of formats a field
  allows. A gear on each field in the palette opens the editor on that
  field.
- **Display formats.** Document settings gain a display-formats section: how
  dates, times and money look throughout the document, and a registry of
  named patterns, which the engine previews as you type and which you can
  build by pressing buttons for each part (weekday, month, era). The format
  picker on a bound item offers only what the engine will honour for that
  field's type, shows the field's own declared formats first, offers a
  locale pack's own variants (和暦, Japanese era dates, among them) and marks
  the date-only ones on a datetime field. Renaming or deleting a named
  format rewrites every reference, including a format named inside a text
  placeholder such as `{issued:closing}`.
- **Creating things.** Insert gains Line (with editable endpoints), Ellipse,
  Checkbox, Character grid, Page break, Header and Footer; a header or
  footer's height and the pages it prints on are editable, and the page body
  can be switched between flowing and fixed-position (asking first, and
  listing what changes), with its own item spacing and area. A QR code's
  error correction, a line's opacity, a template's name and version, and
  whether an image is a fixed picture or a data field are now set in the
  panel. Images can be pasted from the clipboard, and GIF and WebP can be
  placed.
- **Moving things.** Items can be dragged into a different container on the
  canvas or in **Structure**, where moving the pointer left or right changes
  the nesting level. Right-click offers duplicate, delete and borders.
  Dragging a column in the column sheet shows where it will land, and Escape
  cancels any list drag.
- **Seeing what the page does.** The margin box is outlined on the canvas
  with its `0,0` corner marked; the diagnostics panel lists printed text
  that overlaps other text; the page re-renders as you type into the text
  field; a hidden header row is outlined rather than left as a gap; the
  border editor explains that you pick the pen, then the edges; and more
  warnings have a one-click **Fix**, some offering a choice of two.
- **A data field placed in text can be swapped for another** by clicking its
  placeholder and picking another field, leaving the wording around it and
  its format alone.

#### Template format and engine

- **`visible:` shows or hides any item based on the data** (the Designer's
  **When to show**), as in `visible: { key: status, equals: approved }`,
  keeping its space by default, or closing up with `collapse: true`, like
  CSS `visibility: hidden` and `display: none`.
- **A line end can attach to another item and an ellipse can be drawn around
  one:** `to: { item: total_box, edge: left }` and `anchor: <id>`. An
  anchored item follows its target wherever the layout puts it and is drawn
  on the target's page; one in a header or footer is drawn on every page. It
  is hidden when its own container is hidden, and a missing target warns and
  draws nothing.
- **`header: { visuallyHidden: true }`** paints nothing for a table's header
  row but keeps its labels in the PDF's text layer, so a text extractor or
  an AI can still read what each column means.
- **`textDecoration: underline line_through`** draws both lines, as CSS
  `text-decoration-line` does (capability `style.textDecoration.combined`).
- **A `linked` flag in the layout box index** (the per-item positions the
  engine reports to the Designer), set only where the PDF will contain a
  clickable link (capability `inspect.boxes.linked`).
- **A `localeFacts` engine query** renders what a locale will print for a
  date, a number and an amount, through the same path a bound field takes
  (capability `locale.facts`).
- **New warnings.** `row_condition_scope_ignored` for a `scope:` a row
  condition ignores, `deprecated_syntax` for a form that is being removed,
  and `grid_row_overflow` / `grid_span_overflow`, whose arguments are
  numbers only, so a translated message has no English left in it.
- **The key catalog says what every key means.** Every key in the
  machine-readable catalog carries a `description`, and a key that takes a
  fixed list of values has each value described.

#### CLI, MCP and SDKs

- **`shojiku formats`** lists the display variants each field type can take
  for a template and locale, with what each renders; `--probe` previews a
  pattern before you author it.
- **The MCP server serves the syntax reference.** `list_reference` and
  `get_reference` (or `resources/read` on `shojiku://reference/<page>`)
  return a reference page's markdown together with a JSON Schema fragment
  for the keys it documents, and `#<key>` narrows to one key (capability
  `mcp.reference`). An agent set up with `docker pull` plus `claude mcp add`
  has no copy of the repository, and can now read the reference anyway.
- **`format_catalog`**, a new MCP tool, lists the format spellings each
  field type accepts, as the CLI and the Designer do, with or without a
  template.

#### Site and documentation

- **A Features page on the site** (`/features`, `/ja/features`) covers
  document kinds, layout, typesetting, data binding, fonts, output and
  signing, with each area's limits beside what it can do.
- **What 1.0 will freeze is written down** in `docs/architecture.md`: the
  interfaces 1.0 promises to hold still, the rules each may change under,
  and what it will not promise, such as identical rendered bytes across
  versions (determinism means the same version and inputs give the same
  bytes).

### Changed

#### Changes that affect existing templates

- **`mergeEmptyCells` merges the way a spreadsheet does.** An empty cell
  joins the nearest cell with a value on its left; in `[A][ ][B]` it is A
  that now spans the empty column. A leading empty cell stays a separate
  cell, and an all-empty row keeps every column. A section heading meant to
  span the row now goes in the first column; a template that puts it in the
  last column draws that row as separate cells, with the lines between
  columns, until the heading is moved.
- **A table's `verticalAlign` set on a row or on the table reaches its
  cells.** Set on `row.style`, on a conditional rule, on the banded row
  (`row.alternateStyle`) or on the table's own `style`, it used to be
  ignored. A body cell now looks in this order and takes the first value it
  finds: its column, a matching rule, the banded row, `row.style`, the
  table; it centres only when none sets one (capability
  `table.style.verticalAlign`).
- **A template mapping key must be a string.** A key written as a number,
  `true`, `null` or a collection is refused with a parse error. A style or
  format named `5:` used to be read as the name `5`; write `"5":` instead
  (see Security for the case inside an item).

#### Designer

- **100% zoom is the printed size**, 96 pixels per inch as in Google Docs or
  a PDF viewer. The old 100% showed the page at one and a half times that; a
  document still opens fitted to the window.
- **The preview is drawn at the screen's real resolution**, so small text on
  a Retina display is as sharp as the interface around it.
- **The interface reads in a clearer order.** The property panel opens on
  what you came for, with **When to show** and long explanations behind a
  `?`; a dialog has one filled main button and is titled after the label
  that opened it; labels that open something end in "…"; layer-tree labels
  wrap to show the bound field; every colour is named in a 36-colour picker;
  steppers sit flush against their field and name that field to a screen
  reader; and buttons that showed a typed ▲, ▼ or grip now draw icons.
- **Layout warnings print readable numbers** (13.3pt rather than
  13.299999999999999pt), and the overflow, row, vertical-text,
  child-overflow and layout-settings warnings are reworded in plain terms in
  English, Japanese, and Simplified and Traditional Chinese.
- **The locale picker offers only locales the engine can resolve**, and
  explains a pick with the engine's own output.
- **The template-size readout shows both amounts**: the template's size
  against the Designer's adjustable limit ("12 KB / 2 MB").
- **A downloaded PDF keeps the document's name**, Japanese or Chinese
  characters included; 「領収書」 used to arrive as `template.pdf`.

#### CLI, MCP and SDKs

- **`get_reference` and `get_example` return embedded `resource` parts**
  rather than one escaped JSON string; a client that parsed the old text
  part as JSON needs to read the parts instead. `resources/list` reports a
  reference page's real size.
- **A key an item does not take is reported at the item**
  (`sections.body.items[3]`) by `validate`, the CLI, the MCP tools and the
  SDKs, with the key as a separate `key` value; it used to point at the
  whole page body.
- **A format-catalog probe list is capped at 16** everywhere: the CLI's
  `--probe`, the MCP `format_catalog` tool and the WebAssembly engine the
  Designer uses.

#### Docker image

- **The runtime base is `gcr.io/distroless/base-nossl-debian12`** instead of
  `cc-debian12`. Nothing in the image links OpenSSL — the one TLS client,
  the CLI's font download, is rustls — so `libssl3` is gone and its
  advisories with it; the image adds only `libgcc_s.so.1`, which the
  binaries need.

#### Site

- **The site lives at [shojiku.kengos.jp](https://shojiku.kengos.jp)**, and
  every package's homepage points there; `shojiku.pages.dev` keeps working,
  since v0.2.0's metadata still names it. Page titles name their subject and
  end in the product's name and a one-line description, in each language.
- **`docs/engine/features.md` is no longer a page of the site's reference.**
  It records why the engine is built as it is rather than how to author
  anything; it stays in the repository, and `llms.txt` points at it.
- **The committed SBOMs describe the latest release,** refreshed as part of
  each release. Each is generated from a lockfile alone and records that
  lockfile's sha256.

### Deprecated

Each of these is removed in 0.4.0. From now on a template form or a diagnostic
code is deprecated one release before it is removed: before 1.0 it is removed
in the next minor release, and from 1.0 in the next major one. Two cases go
further. A code replaced by more specific codes may stop being emitted in the
release that deprecates it, as `grid_cell_overflow` does below. A fix for a
hostile-input hole may refuse a form at once, with no deprecation release,
and is listed under Security; in this release that is a mapping key that is
not a string.

- **`page.margin` as a `[top, right, bottom, left]` array.** It still
  applies, with a `deprecated_syntax` warning in `validate`, the CLI, the
  MCP server, the Designer and the SDKs (capability
  `diagnostics.deprecated_syntax`). Write the map `{ top, right, bottom,
  left }`, or one number for all four sides. The Designer rewrites the array
  on the first margin edit.
- **The diagnostic codes `horizontal_overflow` and
  `vertical_style_ignored`.** Nothing emits either, but both stay in the
  code registry until 0.4.0; a host that translates or matches on them can
  drop them.
- **The diagnostic code `grid_cell_overflow`.** Nothing emits it from 0.3.0,
  because `grid_row_overflow` and `grid_span_overflow` now report the two
  conditions it covered; it stays in the code registry until 0.4.0. A host
  that matches on it has to match those two from 0.3.0 on.

### Fixed

#### Engine

- **Header and footer tables are checked and drawn like body ones.** Their
  data, columns, row conditions and cells are now checked and report
  `unknown_data_key` and `missing_data`, and their image columns load
  instead of warning `missing_asset`. A column's or header group's `label`
  is now checked wherever the table sits.
- **A locale pack's own date format is reachable by its name.** `format:
  date` on a datetime field under ja-JP now prints the pack's
  `2026年11月3日(火)`, not the plain default.
- **A checkbox or ellipse reading a `scope: document` flag inside a repeat**
  no longer reports a false undeclared-key error.
- **A very long date pattern renders in linear time**; it used to be
  quadratic in the pattern's length.

#### Designer

- **Inserts land where they draw.** Items inserted or dragged into a header
  or footer appear where the band prints (a footer item at its foot); and
  inserting into a container in a band joins the container's layout. Where a
  saved block, a Grid or Cards would never draw, its Insert row is disabled
  and says why; a saved block that would land half-drawn (a table in a
  repeating cell) is refused.
- **Group into a container** no longer moves, narrows or resizes the item,
  including one sized in percent, and is not offered where the result could
  not be preserved or would not draw.
- **Panel fields show what the document holds.** A value the panel refuses
  or adjusts is replaced in the field by the value the document actually
  kept, sample values included; a typed line break stays where you put it
  and is saved as a block literal; a field you only clicked into adds no
  undo step.
- **Panel fields that broke the document are gone.** A line or page break no
  longer has a placement tab, a line no longer offers named styles, a
  `repeat` no longer offers a box, and a line placed in a band no longer
  writes a `box:`.
- **Thin lines can be selected on the canvas**, a canvas multi-selection no
  longer survives a selection made elsewhere, and selecting an item whose
  YAML alias expands past the Designer's reading limit no longer crashes the
  Designer.
- **Tooltips stay readable**: nine were cut at a panel edge and two had
  never been visible; each now hangs off the side that fits.
- **In the dark theme**, unset colour fields, swatches, resize handles and
  the condition value field are visible again.
- **A template that fails to load** offers a way back to the template list.
- **Restoring a draft** of a bundled template keeps its data-item edits.
- **A YAML comment above a list's first entry** moves with that entry when
  the entry is reordered.
- **IME conversion** no longer inserts a line break on Enter, and leaving
  the text field by switching tabs keeps the edit.
- **The hosted Designer ships each font's license beside it** (`OFL.txt`,
  `BIZ_UD_Gothic_OFL.txt`, the IPA Font License Agreement); a font pack
  without one now fails the build.

#### Packages and docs

- **The npm package's exported `VERSION`** matches the package; in 0.2.0 it
  said `0.1.0`.
- **The Java deploy recipe** asks for the current release; it still named
  0.1.0 after 0.2.0 shipped.
- **The diagnostics reference** explains nine codes whose descriptions a
  malformed Markdown table dropped, and the reference's key and diagnostics
  tables are now generated against the parser and the code registry.
- **`docs/designer-mount.md`** says the Designer can rename and delete data
  items, what each changes, and that the template and definitions saves are
  separate requests.
- **The security page and `SECURITY.md`** now say that cargo-deny ignores
  one advisory, the unmaintained notice below; they used to say it ignored
  none.
- **`SECURITY.md` and the site's technology page** say where the one
  network path is: layout, rendering, signing and verifying carry
  no network code, and the CLI fills its font cache from an allowlisted
  host, checked by sha256 and turned off with `--offline`. They used to say
  Shojiku had no network code at all.

### Security

- **Hostile input is refused earlier.** A template, params, definitions file
  or pack over 16 MB is refused before it is parsed, and nesting past the
  caps (32 levels of containers, 16 of a definitions schema) is checked
  before the document is built — a deep chain used to run the reading thread
  out of stack and end the whole process, SDK and MCP server included. YAML
  alias amplification is not covered by either bound and remains a
  documented exposure of the YAML parser. A pack read from disk (a locale
  pack or a font-pack manifest) is read only when it is a regular file, and
  never past the 16 MB cap: a manifest linked to `/dev/zero` or to a named
  pipe used to be read without end or to block the read. An oversize pack
  file is now reported as a read error that names the cap.
- **The MCP server reads a `*Path` argument only when it names a regular
  file, and never past 16 MB.** `templatePath`, `paramsPath` and
  `definitionsPath` (on every tool that takes them, `format_catalog`
  included) used to be read whole with no size check: a path to
  `/dev/zero` ran the server out of memory, and a path to a named pipe
  blocked the stdio server for every later request. Such a path is now
  refused with a tool error that names it, and a file over the 16 MB input
  cap — the same limit inline text already meets at the parse — is refused
  with an error that names the cap, without being read past it.
- **A template mapping key must be a string.** Inside an item, a numeric
  key (`5:`) was silently read as one of the item's fields by its position,
  which let a chain get past the nesting check; any non-string key is now a
  parse error, in an item or anywhere else. It is refused at once rather
  than deprecated first, the exception the deprecation policy makes for
  security fixes (see Deprecated).
- **rustls 0.23.46** for the CLI's font download (authoring time only).
  It clears RUSTSEC-2026-0285, a TLS 1.3 handshake message accepted at the
  wrong encryption level, and four advisories against 0.23.45:
  RUSTSEC-2026-0346 (session `Debug` output exposing TLS secrets),
  RUSTSEC-2026-0347 (data sent to the outer server after an ECH rejection),
  RUSTSEC-2026-0348 (certificate decompression allocating up to 1 GiB before
  authentication) and RUSTSEC-2026-0349 (an unauthenticated ServerHello
  downgrading later connections to classical key exchange). Rendering,
  signing and verifying open no connection.
- **rustls-webpki 0.103.16** under that same download. It clears
  RUSTSEC-2026-0382, a certificate chain that could be accepted through a
  distrusted intermediate. Rendering, signing and verifying open no
  connection.
- **libssl is gone from the Docker image** (see Changed), which clears six
  OpenSSL advisories; a later advisory against libssl cannot apply to the
  image.
- **Two findings are accepted, with the reason written beside each.**
  cargo-deny ignores RUSTSEC-2024-0449, an *unmaintained* notice for
  unsafe-libyaml under `serde_yaml`, not a vulnerability; it is dropped when
  the engine moves off `serde_yaml`. The image scan accepts DLA-4792-1, a
  tzdata refresh the runtime never reads, until 2026-12-31, when it is
  reported again.
- **The high npm advisories on build tooling are cleared**:
  `source-map-js` 1.2.2 in the Designer's, the npm package's and the
  site's lockfiles, and `@vue/server-renderer` 3.5.43 in the site's. Both
  are build and test tooling; no published package depends on either.
- **The committed SBOMs list the dependencies and nothing else.** They used
  to pick up lockfile copies under `target/` — 1,757 components where the
  lockfile lists 254.

### For contributors

- `make` targets read scope-first with one name each (`engine:lint`,
  `sdk:ruby:verify`), quiet by default with `V=1` for raw output; the
  Makefile is split into `mk/<scope>.mk`, and `make make:check` refuses a
  target named in the tree that does not exist.
- Tracked Claude Code hooks under `.claude/hooks/` refuse a piped gate,
  `make -n`, commits with signing turned off, attribution trailers, pushes
  to `main` and a local squash onto a remote ref; `make hooks:verify` gates
  them.
- Engine gates share three pooled cargo-target volumes across worktrees
  (`make clean:target` resets one); CI is unchanged.
- `docs/code-map/engine-structure.md` is generated (`make engine:map`).
- Test files are outside the line budget, and `docs/guidelines.md` says what
  the budget is for.
- `make skills:verify` checks the product skills' eval cases; `make
  skills:eval` runs them, with `ABLATION=1` for a without-skill run.
- The Designer's browser test runs on every pull request; the engine suites
  that read `docs/engine/` run on docs-only pull requests.
- `make engine:render` works again, and `make engine:preview` renders a PNG.
- A check refuses internal work-item codes anywhere in tracked text.

## [0.2.0] - 2026-08-08

### Added

- **The template reference now reads as a website.** The 33 pages under
  `docs/engine/` are rendered at
  [/reference/](https://shojiku.pages.dev/reference/) — one route each,
  with a sidebar that follows the WIRE's own shape (the top-level keys,
  the fifteen item types, the shared item keys, the layout modes, then
  `definitions.yml` and the cross-cutting concepts) instead of an
  alphabetical file list. The item order is the parser's own, taken from
  the key catalog rather than retyped, and a page that does not declare
  where it belongs fails the build instead of quietly vanishing from the
  tree.
  Each page carries a **live demo**: a small complete document, rendered
  by the engine in your own tab, that you can open and copy. Where the
  syntax a page documents is newer than the engine this site serves, the
  demo says so and shows the document as source rather than handing you a
  parse error — it starts rendering by itself at the next release.
  Nothing is restated. A page's prose is the repository file byte for
  byte, and a gate proves it after undoing the handful of link rewrites
  the web needs; the page tells you which file it renders and offers it
  for copying, so an AI agent can take the source rather than the HTML.
  `llms-full.txt` now carries the reference's authoring pages too, so an
  agent asking about `flex` gets it in one fetch instead of two. The one
  page it leaves out is `features.md`, which records why the engine is
  shaped as it is rather than how to author anything — a third of the
  payload for something a template author never reads. It is still on the
  site, and still offered for copying, like every other page.

- **Every feature page now states its limits.** All 31 pages gained a
  `Limitations` section, and where a diagnostic reports the restriction the
  entry names its code — so a claim about what the engine will not do can
  be checked against the diagnostics registry rather than believed. The
  cross-cutting version lives on the reference index as **Not supported
  yet**, which is where restrictions that used to be findable only on
  some other feature's page now are.

- **A machine-readable catalog of every authorable key.** The per-key
  facts of the wire — key name, type, the closed set of values a key
  accepts, which keys a shape requires, and the tagged union of item
  types — are now held once, as a JSON Schema document derived from the
  parser itself and committed at
  `engine/authoring/reference/catalog.schema.json` (81 named shapes).
  Until now those facts were retyped wherever they were needed, and
  nothing checked the copies against the parser.
  Deriving it from the parser is what makes it trustworthy: `make
  reference-check` regenerates and fails on any difference, so a key
  added without regenerating is a red gate rather than a quiet lie.
  The types whose parsing is hand-written carry hand-written schemas,
  each pinned by a test that feeds every form the schema declares
  through the real parser and one form it excludes — because a catalog
  that claims more than the engine accepts is worse than no catalog,
  and that is exactly what a naive derivation produced for `flexBasis`
  (which takes `content` or `0`, not any number).
  The document carries structure only. Per-key prose is authored
  separately, per locale, and lands with the surfaces that serve it.

- **Thai, wrapped where the words are.** Thai writes without spaces
  between words, so a wrapper looking for one finds nothing: a Thai
  paragraph used to arrive as a single unbreakable run and get cut at
  whatever character the line width reached — mid-word, and sometimes
  between a character and the vowel or tone mark that belongs to it.
  Thai runs are now segmented into words first (ICU4X's line segmenter,
  the same Unicode data a browser uses) and break at those boundaries
  instead. Where a single word is still wider than the line and has to
  be split, the break is held back so the cluster is not cut on either
  side: a non-spacing mark never opens a line, and a leading vowel
  (เ แ โ ใ ไ, written before the consonant it is pronounced after) never
  ends one.
  `lineBreak` does not switch this off — segmentation supplies break
  opportunities, `lineBreak` governs the prohibitions applied after
  them. Text in every other script tokenizes exactly as before, so no
  existing document's line breaking moves.
  The segmentation model has a cost the browser build pays: the wasm
  engine grows by about 316 KB gzipped (372 KB raw) for the ICU4X
  line-break data, unconditionally — there is no feature flag to leave
  Thai out.

- **A `th-TH` locale pack, dated in the Buddhist era.** Thai chrome —
  month and weekday names, the baht, `d MMM y` patterns — plus a
  `noto-sans-thai` font pack, so a Thai document renders glyphs rather
  than boxes. Dates print the year Thailand actually uses: 2026 CE comes
  out as 2569 BE, from the pack's own era table. Add `format: gregorian`
  to a date field for the Christian year instead; the bundled
  [Thai receipt](examples/business/receipt-th-th/) prints both in its
  footer. Making that possible needed one engine fix: an era's start
  date could not be written with a year before 1, which is exactly what
  the Buddhist era needs (`-542-01-01`).

- **Your own fonts, in one command.** Shojiku renders with fonts from
  packs and never scans the system, which kept output reproducible but
  meant a licensed corporate font had to be installed by hand: create the
  directory, run `sha256sum`, write a `manifest.yml` by hand, and get
  every field right or find out at the next render. `shojiku font add
  MyCorporate-Regular.ttf --family my-corporate --license Proprietary`
  now does all of it — the directory, the copied file, and the manifest
  with the digest already pinned. Run it again with `--weight bold` to
  add the bold face to the same family. It refuses rather than writing
  something the renderer would later reject: a file that is not a font, a
  face id the pack already uses, a name already taken by different bytes,
  a second licence in one pack, an existing manifest it cannot read — and
  a refusal writes nothing at all. Fonts whose embedding rights say no
  are refused too, naming `--embedding-attested` for the case where you
  hold a separate embedding licence; nothing is ever attested silently.
  Packs stay non-redistributable unless you say otherwise, which is
  usually what a licence requires.

  To render with one, `--font-pack my-corporate` on `render`, `preview`
  or `inspect` loads it alongside the locale's own fonts. That is the
  short way round: adding a pack to a built-in locale by hand means
  restating its entire font list, because a locale overlay replaces the
  list rather than adding to it. A pack named this way is tried first, so
  it can also stand in for a bundled font of the same id. Detectable as
  the `cli.font.add` capability key.

- **The MCP server now hands an agent something to read.** Registering
  `shojiku-mcp` used to give an AI four tools and nothing else: with only
  the Docker image there is no `docs/` and no skills on disk, so the only
  way to learn the template syntax was to write something and read the
  rejection. Two things change that. The server now answers `initialize`
  with a short `instructions` string — the three files, the
  validate → preview → inspect loop, and a reminder that the running
  engine is the authority on syntax rather than whatever the model
  remembers — which clients hand to the model before it starts. And the
  34 bundled examples became readable over the wire: `list_examples`
  gives every entry's title and what it exercises, and `get_example`
  returns that entry's `templates.yml`, `definitions.yml` and
  `params.json` together, since a template's bindings mean nothing
  without its definitions. The same documents are also MCP *resources*
  under `shojiku://example/<bucket>/<name>`, so clients that browse
  resources see them there. Nothing is truncated to fit: an entry too
  large to send whole — only the layout showcase, today — is refused with
  the per-file URIs to ask for instead, so a fragment can never be
  mistaken for a document. Detectable as the `mcp.examples` capability
  key.

- **Grid columns can size themselves to their contents.** A track list
  now takes `auto` beside `fr` and fixed lengths —
  `columns: ["auto", "1fr"]` gives a label column exactly the width its
  text needs and hands the rest to its neighbour. Only cells sitting in
  a single column set the width; if the content asks for more than the
  grid has, the `auto` columns scale down together and the text wraps
  inside them. `auto` in a *row* list means the auto row it always did,
  so a mixed list reads plainly.

- **An underline can now span a field whose width you don't know.** A
  `line`'s `from`/`to` accept the same length forms as everything else —
  `to: { x: "100%" }` reaches the right edge of whatever box the line
  sits in, and `em`/`rem`/`mm` work too. Until now endpoints were bare
  point numbers, which made a name-field rule under a flex child
  impossible to write: the field's real width is a share of the row,
  decided when the page is laid out, so there was no number to type.
  Nest the line in the field and it follows the field. Templates written
  before this are untouched — a bare number still means points, and it
  is still written back as a bare number.

- **Items that render off the paper now say so.** Three new warnings
  cover the cases that used to render silently: `sheet_overflow` when a
  header/footer or absolute-body item — a bare `line` included — runs
  past the edge of the sheet, `child_overflow` when a stacked or
  hand-positioned child runs past its container's content box (naming
  the child, not the container), and `grid_column_overflow` when a grid
  child is wider than the column track it sits in. Reaching into the
  page margins stays silent on purpose: a full-bleed background or a
  rule wider than the text column is a normal thing to want, so only ink
  that leaves the paper is reported.

  Each of the three carries **numbers only** — how far over, and what it
  had to fit in — so the Designer renders them in your language instead
  of passing an English sentence through. The Japanese, Traditional
  Chinese and Simplified Chinese wordings ship with them.

- **A list inside a repeat cell now knows what its entries are.** When a
  row of your data carries its own array — the contents of each parcel on
  a shipping label, say — that array is a data source like any other. Its
  fields are checked when you validate, so a typo in the entry template
  (`{tilte}`) is reported against the template instead of quietly
  printing nothing, and each entry now formats the way you declared it:
  currency, dates, `placeholder` for a blank, and `enum` display labels
  all apply, where before they silently did not one level in. Nothing
  about the file format changed — `definitions.yml` always accepted this
  shape, and the engine now reads all of it. The Designer keeps up: such
  an array appears in the field palette, badged with the group it
  belongs to (so two sources named 内容品 are told apart), its "used"
  count is correct, and the data-source picker offers it to a list
  inside that group's cell — picking it writes the row-relative key,
  with no scope escape, because that is what the engine reads. It used
  to be left out of the palette entirely.

- **A never-matching `equals` is now reported before you render.** A form
  mark or a table row-condition whose `equals` is a different kind of
  value than the field declares (`equals: 2` against a text field), or a
  value outside the field's declared `enum` (`equals: fier` against
  `[fire, flood]`), can never match anything — `validate` says so now,
  naming the field. The value you wrote is never echoed back.

- **Every overflow warning now speaks your language.** The remaining
  three cases that reported through `horizontal_overflow` — a flex row
  whose fixed children don't fit, a flow item past the region's right
  edge, and vertical text needing more columns than its box holds — each
  gained their own warning carrying numbers instead of a prewritten
  English sentence: `flex_row_overflow`, `flow_item_overflow` and
  `vertical_text_overflow`, with Japanese, Traditional Chinese and
  Simplified Chinese wordings.

  **`horizontal_overflow` is now emitted by nothing.** If you filter or
  branch on that code, move to the successor for the case you care about
  — the list above plus `sheet_overflow`, `child_overflow` and
  `grid_column_overflow` from the entry above. The code itself is not
  removed (codes are a frozen contract), so nothing breaks on the way
  in; it simply stops appearing.

- **You can now sign with a key that never enters your application.**
  When the private key lives in a cloud KMS, an HSM or a smartcard,
  signing splits into two calls: Shojiku hands out the bytes a signature
  has to cover, whatever holds the key signs them, and Shojiku writes
  the signature into the document. The C ABI gained
  `shojiku_sign_prepare` and `shojiku_sign_complete`, and the Ruby SDK
  gained `ExternalSigner`, which takes a block that does the signing —
  so the call site is `artifact.sign(provider)` exactly as before, and
  only the provider differs. Shojiku ships no KMS client of its own: the
  block is whichever client your application already uses. RSA PKCS#1
  v1.5 and ECDSA P-256 are supported, both over SHA-256, and the
  signature format is what AWS KMS and Google Cloud KMS return
  unchanged. The documents produced this way are byte-for-byte the ones
  the in-process signer produces from the same material.

  **All seven SDKs and the command line now offer it.** Python, .NET,
  Java and Node reach the seam through the shared library; PHP and Go
  drive two new CLI verbs, `shojiku sign-prepare` and
  `shojiku sign-complete`, which take a document, a certificate and an
  `--algorithm` and never take a key or a passphrase. `sign-prepare`
  prints what a signature must cover as JSON and carries the same object
  in the `--report` sidecar, so a shell script can do this as readily as
  an application can. In every SDK the provider is a class beside
  `LocalPem` — the call site does not change — and the value it hands
  your code is the CMS signed attributes, not the document digest.

- **A template can now say what the document IS, not just what it
  draws.** A new top-level `document:` block carries `title`,
  `description`, `keywords`, `language` and `authors`, and they land in
  the PDF's document properties — the panel a reader opens with ⌘D, the
  fields a search index reads, and the language a screen reader
  announces. Every value takes `{key}` interpolation like ordinary text,
  so an invoice can title itself after its own number. The Designer
  gained a matching **Document properties** section in the
  document-settings view, with the language offered as a pick rather
  than free text (the engine only accepts a proper language tag).
  Nothing here is drawn on the page, and PNG previews carry none of it —
  the format has no metadata channel, the same reason previews carry no
  links. There is deliberately no creation date: a timestamp would make
  the same inputs produce different bytes, and identical output is what
  signing rests on.
  The values are bounded, and a value that breaks a bound is left out of
  the PDF rather than truncated — with a warning saying so:
  `document_metadata_control_chars`, `document_metadata_too_long`,
  `invalid_document_language` and `too_many_document_entries` name what
  was dropped and why.

- **`composer require shojiku/shojiku` — all seven SDKs now install from a
  registry.** PHP was the only one you could not, and the reason was
  structural rather than unfinished work: Packagist reads `composer.json`
  from a repository root, while Shojiku keeps php's under `sdk/php`.
  Publishing now splits that directory into a derived repository Packagist
  tracks, carrying the real commit history and only the version tags this
  repository has already released — so it can never offer a version that
  was not shipped here. `0.1.0` is listed, backfilled from the tag that
  released it, so the package works for the version already out; being a
  faithful copy of what shipped, it predates the licence files and the
  homepage now pointing at the site; the 0.2.0 package carries both.

- **Table headers can now come from your data.** A column's `label` and
  the labels in `headerGroups` take `{key}` interpolation like ordinary
  text, resolved against the top-level params. They were the last
  authored strings the renderer drew verbatim, which meant a template
  serving more than one language had to hard-code its header row in one
  of them.

- **A warning when nesting asks for more re-flows than the engine will
  spend.** Deeply nested boxes that keep re-flowing each other now stop
  at a budget and report `reflow_budget_exhausted`; the innermost
  children keep their content size instead of looping further.

- **A recipe booklet, as an example and a skill.** The bundled examples
  gained `examples/lifestyle/recipe-booklet-en`, and
  `skills/shojiku-recipe-booklet` ships beside the other product skills
  (`npx skills add kengos/shojiku`), so an agent can be handed the whole
  booklet job. The site's new `/tips` page walks through it and lists
  the clients that can run it.

- **Four more presets in the Designer's catalog.** `invoice-en`,
  `restaurant-menu-us`, `certificate-en` and `certificate-ja` now open
  as starting points from the Designer, and the homepage's live block
  gained a flex example (`examples/dev/live-flex`) small enough to read
  whole.

- **Printing in a language the engine does not build in, written down.**
  The site's `/languages` page (both locales) covers picking a locale
  pack, adding a font pack, and where the engine stops and the pack
  takes over — the layer that was referenced all over the docs but
  specified nowhere.

### Changed

- The playground's YAML panel — the whole runnable file, as before — is
  now one disclosure away instead of sitting open beside the controls, so
  the rendered page leads and the source is there when you want it.

- **The MCP server is no longer published to crates.io.** `shojiku-mcp`
  now carries the bundled examples inside the binary, and those files
  live outside the crate's own directory — a crates.io package copies
  only what sits under the crate, so a published copy would be missing
  them and would not build. It stays available where the docs actually
  point you: the Docker image and the release binaries. The crates.io
  surface is unchanged for everyone else — `shojiku-cli` for the command
  line, `shojiku-authoring` for embedding — and `shojiku-mcp` 0.1.0 stays
  where it is.

- **Row children with no width now size to their content.** Until now a
  `direction: row` child without a `w` took an equal share of the row
  whatever it held, so a short label and a long paragraph came out the
  same width. Each child now starts at the width its own content wants
  and only what is left over is split by `flexGrow` — the way CSS sizes
  a flex row. If the contents together are wider than the row, the
  children give the excess back in proportion and the text re-wraps
  instead of running off the edge; `minWidth` and `maxWidth` hold a
  child at its bound while the others take up the slack.

  **This changes existing layouts.** Write `flexBasis: 0` together with
  `flexGrow: 1` on a child to put it back on the plain share it had
  before — that pair is CSS's `flex: 1`, which is exactly what the old
  behaviour was. Some kinds have no content width to measure (`rect`,
  `image`, `qr_code` and `ellipse` need an authored size anyway;
  vertical text, tables, `list` and `char_grid` are not measured) and
  keep the share unchanged.

- **Nothing grows unless you ask it to.** `flexGrow` now defaults to 0,
  as it does in CSS. Together with the change above that means a row
  child with no width sizes to its content and stays there, and the rest
  of the row is free space for `justifyContent` and auto margins to
  place. Every bundled example that relied on the old fill now writes
  `flexBasis: 0` + `flexGrow: 1`, which is the same edit an existing
  template needs.

- **`flexGrow` works in a column too.** A column's main axis is its
  height, so a child with no `h` in a container of a known height can
  take a share of what its siblings leave over — the same key, the same
  weights, the other axis. A column with no definite height has nothing
  to share, as in CSS. Unlike a row, a column never shrinks its children
  back: squeezing a width re-wraps text and keeps it readable, squeezing
  a height only clips.

- **`alignItems: stretch` now really stretches in a row.** It is the
  default, and until now it quietly behaved like `start`: a row child
  with no height kept its content height, so bordered or filled boxes
  side by side came out ragged. They now fill the row — its own height
  when it has one, otherwise the tallest child's. A `margin: { top:
  auto }` or `{ bottom: auto }` opts a child out, since an auto margin
  beats alignment.

- **`fr` grid rows now account for the content rows above them.** An
  `fr` row splits what is left of a definite height, and "what is left"
  used to mean only the fixed rows — an `auto` or implicit content row
  counted as nothing, so `rows: ["auto", "1fr"]` handed the `fr` row the
  whole grid and the two together claimed more space than there was. The
  auto rows are measured first now. A row-*spanning* child is still not
  counted; that one is genuinely circular, and it is written down on the
  grid page rather than left to be discovered.

- **A `minWidth` above a child's share no longer overflows its row.**
  The floor was applied, but its siblings kept the width they had
  already been given, so the row came out wider than its container by
  exactly the difference. Each round of the sizing now redistributes
  from the children's own bases, the way CSS specifies it, and both
  floors and ceilings settle inside the row.

- **A document that declares a locale now says so in the PDF itself.**
  When `document.language` is not set, it falls back to
  `defaults.locale`, so a template that already declares `ja-JP` gains a
  document language without authoring it twice. Existing PDFs change by
  exactly that one field (plus the XMP entry beside it); nothing on the
  page moves.

- **A font pack can no longer reach outside its own directory.** Two
  things could point somewhere they had no business pointing. A locale
  pack's `fonts.uses:` entry names a directory under your font search
  dir, and nothing checked what was in it — an entry like `../..`, or an
  absolute path, aimed the lookup wherever it liked. And a face's
  `file:` was checked only as text, so a symlink sitting inside the pack
  quietly read whatever it pointed at. Now a `uses:` entry must be a
  plain single path segment (letters, digits, `-`, `_`, at most 64
  characters) or the locale pack fails to parse; a face file must still
  resolve inside its pack once symlinks are followed; and a pack
  directory that is itself a symlink is refused. A face file that is
  simply *absent* is untouched — that is how a pinned pack travels
  without its bytes, and it still works exactly as before. If you were
  relying on a symlinked pack directory, name the real directory with
  `--font-dir` instead (it is repeatable). The Designer's font picker
  holds itself to the same rule, so it cannot offer you a font whose
  pack the engine would then refuse — no font in today's catalog is
  affected.
- **Error messages no longer replay a document's own bytes at you.**
  Anything the engine quotes back — a mistyped template key, a params
  value, a font-pack or locale id, a file path — is now stripped of
  control characters and clipped to a bounded length before it reaches
  you, with a `…` marking anything cut. Two things prompted this. A
  document could make an error run to thousands of characters, and, worse,
  it could smuggle a terminal escape sequence into one: a message printed
  to your terminal or shipped to your log aggregator could repaint the
  screen or forge a second log line. Bidirectional formatting characters
  go the same way — those change the order a message *displays* in without
  changing a byte of it, which defeats the whole point of quoting your key
  back to you. Zero-width joiners stay, since they carry meaning in real
  text. Values clip at 200 characters and whole messages at 400, with
  tighter limits where the value itself is short by nature — 64 for a
  locale id, 32 for a currency code. Every
  surface that prints an engine error now applies the same bound: the
  CLI's stderr, the `--report` sidecar, the C ABI status, the MCP error
  response, and the error the browser build throws. Diagnostics were
  already bounded and are unchanged, so anything reading `code` and
  `args` sees exactly what it saw before — only the human-readable
  message got shorter, and only when it was hostile to begin with.
  The Designer applies the same rule to its own editing errors, and now
  counts by character rather than by UTF-16 unit, so a clipped run of
  emoji or rare CJK is no longer cut mid-character.

- **A hostile value can no longer crowd the explanation out of an error.**
  A few diagnostics have no structure to render — they carry one prewritten
  sentence, like "asset `<path>`: unrecognized image format" — and that whole
  sentence lives in a single 200-character value. So a document with a
  10,000-character asset path filled the entire budget with its own path, and
  you got a wall of text without ever learning what was wrong with the image.
  A value quoted inside such a sentence now takes at most 80 of those 200
  characters, leaving the rest to the explanation, which therefore always
  survives beside it. The value is still shown and still ends in `…` when
  cut. The same limit applies where a diagnostic's *location* embeds a name
  the document chose, which nothing had been bounding.

- **Absurd font sizes and stroke widths now fall back with a warning
  instead of reaching the geometry.** `fontSize` and `lineHeight` accept
  up to 1000 each, and the `line` item's `style.width` joins the
  0..=1000 pt bound `borderWidth` already had. Past those, the value
  warns (`font_size_out_of_range`, `line_height_out_of_range`,
  `invalid_line_width`) and the engine draws at its default — 10 pt, 1.4
  and 1 pt respectively. The two font caps are a pair: their product is
  the tallest line box the engine will build, which is exactly the
  ±1,000,000 pt limit every other length already obeyed. `fontSize` was
  the one length that escaped it, so a huge finite size could drive the
  line-height and advance sums toward values no longer representable.
  Real documents are nowhere near — the largest font size in any bundled
  example is 46 pt — and an authored `width: 0` on a `line` is still
  legal and silent.

- **The homepage playground now runs a released engine, and says which
  one.** It used to run whatever was on `main`, so a visitor could try a
  fix in the browser and then install a package without it — the demo
  ran ahead of the product. The engine the site serves is now pinned to
  a published release and moves only when a release moves it, and the
  site states which version that is — read from the running binary's own
  report rather than written down beside it.

- **The concept page moved: `/why` is now `/concept`, in both locales.**
  The old URL is gone, not redirected — a static host has no redirect to
  offer — so update any bookmark. The 原稿用紙 example
  (`examples/typography/kokugo-print-ja`) was rebuilt as a
  reading-comprehension worksheet at the same time, which is what its
  gallery entry now shows.

### Fixed

- **The docs no longer contradict themselves about what is built and
  where keys live.** A comprehension audit of the documentation set
  found and fixed the places where following the text would mislead:
  the fonts page still told authors to set `locale:` in
  `definitions.yml`, which the engine now rejects as a parse error
  (it lives in the template's `defaults:` block); the table page's
  column key table omitted `type` and `fit`, the keys that make QR and
  image columns writable from the reference alone; the quickstart
  enumerated four MCP tools and then said "six" (`list_examples` /
  `get_example` are now named); and several pages still described the
  Designer as not publicly hosted and the signing/verify/MCP/WASM
  crates as future work — all of which shipped. Cross-references were
  added where a term was defined in one file and used in another
  (renderer ↔ layout-tree vocabulary, the pinned-face auto-fetch).

- **`llms.txt` lists the pages this site actually has.** Its table of
  contents had drifted from the site in both directions: the page about
  printing in a language the engine does not build in was missing
  entirely, and the template reference was listed at an address that
  returns a 404 — its markdown is generated, and what is served is one
  file per page under `/data/reference/`, which is where the reference
  section now points. An agent handed `llms.txt` no longer follows a dead
  link or misses a page. The build now refuses to produce a table of
  contents that disagrees with the pages beside it.

- **The dependency licence and advisory gate now sees every dependency.**
  `cargo deny` was running without `--all-features`, and in that mode it
  does not traverse an optional dependency that no enabled feature turns
  on — so a rejected licence could ride in unseen. This was not
  theoretical: the Node addon's N-API dependencies sit behind a
  non-default feature, are built into the addon the npm package ships,
  and had never been checked. Nothing in the tree turned out to violate
  the policy, so the fix is the gate rather than any dependency; what
  changed is that a future one cannot hide there.

- **A short date no longer prints the year twice.** `format: compact` on
  a Hindi or Filipino document rendered `14/3/20262026` instead of
  `14/3/2026`. CLDR spells short dates with a two-digit year (`yy`) and
  those packs carried its spelling verbatim, but the pattern grammar has
  no two-digit-year token — the longest match for `yy` is the year
  token twice. Both packs now spell the year in full. The missing token
  is a real gap and is still open; what is fixed is that no shipped pack
  authors a token the grammar does not have.

- **Chinese text no longer breaks in front of a closing quotation mark.**
  Line breaking knew the CJK brackets but not the quotation marks
  Chinese actually writes with, so `“…”` could wrap with the closing `”`
  stranded at the head of the next line, and `“` left dangling at the end
  of one — wrong in any Chinese document. Closing quotes `’ ” 〞 〟` are now held off a
  line start in every strictness mode, opening quotes `‘ “ 〝` off a line
  end, and the white bracket forms `〖〗〘〙〚〛` and the double-prime forms
  `〝〞〟` join the bracket classes they belong to. No character that
  Japanese kinsoku already classified changed class, and every bundled
  example still renders byte-identically — but a Japanese document that
  uses `‘’“”〝〞〟` does wrap differently now, which is the fix rather
  than a side effect. Latin text is untouched:
  the interpuncts `·`/`‧` and the em dash are deliberately left alone,
  because `·` separates fields in Latin documents (`address · tel · web`)
  and holding it back would pull a letter off the previous line. The
  classification follows the Unicode categories, with `‘’“”` split by
  initial/final category since Unicode's line-break class does not say
  which end of a quotation they sit at.

- **The .NET client accepts a template root written the way everyone
  writes one.** `new ShojikuClient(templates: "templates/")` failed every
  render with "the template resolves outside the template root", while
  the identical layout worked from Python, Ruby, Node and Java. The
  trailing separator was the whole cause: .NET's `Path.GetFullPath` keeps
  one where the other languages' `realpath` equivalents drop it, so the
  canonicalized root ended in `/` and could never match the parent
  directories the containment check walks. A relative root was never the
  problem — an absolute `/app/templates/` failed just as hard, and
  `templates` without the slash worked. The root is now canonicalized to
  one form, and all seven SDKs pin the accepted shapes — relative or
  absolute, with or without a trailing separator — so this cannot drift
  in one language again. Containment itself is unchanged and still
  refuses a symlink or a same-prefix sibling that leaves the root.

- **Every package page now links somewhere useful.** All seven SDKs and
  every published crate told their registry that the project's home was
  the GitHub repository, so none of them linked to the site at all. Each
  now points its homepage field at
  [shojiku.pages.dev](https://shojiku.pages.dev) and keeps GitHub as the
  separate source link. The READMEs had the worse problem: their links
  were written relative to the repository, so on every registry that
  renders a package README — npm, PyPI, NuGet, Packagist and
  pkg.go.dev — the template reference, the SDK policy and all three
  licences were dead links. They are absolute now.
- **Long text that splits across pages now redraws its whole box on
  every fragment.** Only the first piece of the decoration used to carry
  over, so a text with per-side `borderWidth`s kept its top border and
  lost the other three — and that survivor was then stretched to the
  fragment's height, painting a solid block of border colour over the
  text. Dashed and dotted sides disappeared entirely, and
  `borderStyle: double` lost its second stripe. Every side, stripe and
  dash now redraws at each fragment's own height (CSS
  `box-decoration-break: clone`), on both the horizontal split and the
  vertical-writing column split.
- **A `minHeight` taller than the text survives the split.** The
  reserved space and the `verticalAlign` offset distributing it were
  both dropped once the text paginated, so a bottom-aligned block
  jumped to the top of its fragment and the split output was only as
  tall as its lines. The slack above the content now leads the first
  fragment and the slack below it trails the last, so the fragments
  still sum to the reserved height.
- **The layout showcase's YAML samples now show their nesting.** Eight of its
  forty-four code panels were written with ordinary spaces, and the
  engine collapses whitespace at a line head the way CSS does, so those
  samples rendered flush left — every nested key sitting under its
  parent instead of inside it, which is exactly backwards for a sample
  whose subject is structure. They now use the no-break spaces the other
  panels already used. Documents you author are unaffected: the
  collapsing is deliberate and unchanged, and it is still U+00A0 that
  buys hard indentation. A new check refuses ordinary spaces and tabs
  alike in any bundled template — a tab collapses the same way, so an
  editor's auto-indent inside a block scalar is the same trap — since
  nothing about this was visible before: the render emitted no warning
  and the page simply looked wrong.

- **An SVG is now clipped to its own box under every `fit`.** With
  `contain` or `stretch`, paths reaching outside the image's `viewBox`
  used to paint wherever they landed — one sloppy or hostile SVG could
  draw over the rest of the page. Every placed SVG now clips to its
  content box; the committed example outputs moved by exactly that
  clipping.

- **The Designer keeps your binding across a content-mode switch.**
  Changing a text item between plain text and a bound field used to
  drop the binding on the floor. The pickers behind this moved to the
  house input row, the chip text field finally takes a caret, the
  property panel now says what a binding is instead of assuming you
  know, and three visual defects in those controls went with it.

- **The tutorial's coach mark points at controls that still exist.** It
  anchored to controls a later change had removed, and it measured its
  anchor once and never again, so it drifted when the layout moved. It
  now tracks the anchor, and the English and Japanese step copy were
  re-audited against the current chrome.

- **Site links into `/designer/` no longer 404.** The Designer is a
  separate app merged into the deployed output, and VitePress's client
  router intercepted the links and served its own not-found page; all
  six now force a full page load.

### Security

- **The four npm advisories on the homepage's build tooling are
  cleared.** All sat on `site/pnpm-lock.yaml`, in dependencies the site
  never ships to a visitor — vite 5.4.21 (CVE-2026-53571, high, plus
  CVE-2026-53632 and CVE-2026-39365) and the esbuild 0.21.5 under it
  (GHSA-67mh-4wv8-2f99), both reached only through VitePress. Both are
  transitive, so no update could touch them while VitePress's own range
  was satisfied; the same override mechanism the gui already uses now
  pins them past the advisories (vite 6.4.3, esbuild 0.25.12), and the
  site builds and tests green on the result. Nothing about the published
  pages changes.

## [0.1.0] - 2026-08-02

First release: a deterministic PDF document engine for business
paperwork. A document is two YAML files (template + field catalog) plus
JSON data, and the same input renders byte-identical PDFs from the CLI,
Docker, every SDK and browser WASM.

- **Layout** — containers with `%`/flex/grid, data-driven tables with
  repeating headers and pagination, n-up imposition, vertical writing
  with ruby and kinsoku, character grids (原稿用紙, 〒 entry cells), form
  marks, QR codes, links, images.
- **Locale packs** — ja-JP and en-US built in; zh-TW, zh-CN, hi-IN and
  fil-PH shipped as data, so one template renders many locales at the
  same geometry.
- **Tooling** — `validate` / `preview` / `inspect` with machine-readable
  diagnostics, an MCP server, and the browser Designer.
- **Signing** — PDF incremental-update signing and a verifier that
  reports what it did *not* check.
- **SDKs** — Python, Ruby, Node, .NET, Java, Go and PHP, all against one
  frozen lifecycle contract.

[Unreleased]: https://github.com/kengos/shojiku/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/kengos/shojiku/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/kengos/shojiku/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/kengos/shojiku/releases/tag/v0.1.0
