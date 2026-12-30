# Engine Policy (`engine/`)

Rust workspace. Owns the parts of the lifecycle that must be correct,
fast, and shared by every SDK, the GUI preview, and the CLI:

```text
engine/
  core/           shared types: templates model; definitions and params (from the crate docdefs)
  layout/         layout algorithm (absolute/flow/grid/table/group, page break)
  layout-box/     pure box-model math under layout/
  render-pdf/     PDF backend
  render-png/     PNG preview backend
  image/          png/jpg/webp/svg/qrcode/barcode/placement
  formatter/      type -> locale-aware display string/image
  diagnostics/    structured validation/inspection output
  authoring/      shared validate/prepare/preview/inspect/capabilities layer
  signing/        incremental-update writer + signer (see signing.md)
  verify/         signature verifier (see signing.md)
  mcp/            MCP tool server (see mcp.md)
  cli/            `shojiku` command surface (thin wrapper over authoring/)
  wasm/           browser WASM host over authoring/
  capi/           C ABI cdylib host the FFI SDKs load
  napi/           N-API addon (npm) — reaches the engine through capi/
  fetch/          host-only font fetch (never linked into render paths)
  fuzz/           out-of-workspace libFuzzer targets
```

(All of these exist and ship today except one: a `bundle/` crate — the
compile + multi-template registry stage — remains a reserved future
crate. The code map (`docs/code-map/`, indexed from CLAUDE.md) records
the file-by-file detail. `authoring/` is the bytes-first lib layer the
CLI, the WASM bindings, and `mcp/` all wrap, so no surface grows a
second grammar; its capability list is the single source every surface
advertises.)

## Responsibilities

- Layout is engine-owned: absolute, flow/stack, grid, table, group,
  auto page break, keep-together, widow/orphan control, repeat, page
  header/footer, text measurement/shaping, font fallback.
- Rendering only requires `bundle/templates + params`. `definitions` is
  used at **compile/validate** time, not at render time — don't add a
  render-time dependency on `definitions`.
- Text shaping, font fallback, and RTL support are core responsibilities,
  not plugins — see architecture.md's international principles.
- `formatter` exposes one interface for all types and locales:
  `format(value, type, locale, options) -> string | image | structured`.
  Locale-specific defaults live in `lang/`; business-specific formats live
  in `plugins/` (see agents/lang.md, agents/plugins.md) — `formatter`
  itself should stay generic.

## The key catalog (built: the artifact, its prose layer, and both gates)

The per-key facts of the authorable wire — key name, type, allowed
values, initial value, inheritance, the bounds a guard holds a number to,
which keys each item type takes, the tagged union of item types — are held
ONCE as machine-readable data, and every surface that describes a key renders
that one source: the MCP answer an agent asks for, a reader-facing
reference on the site, the Designer's property help, and the key tables
inside the template reference ([../engine/](../engine/) — the doc pages,
not this crate tree). The scale is a few hundred nodes, not thousands,
which is what makes one artifact practical.

**What "renders that one source" means for the doc tables, precisely — and
what it does NOT.** The tables in [../engine/](../engine/) are assembled from
a committed description of each table (`reference/tables.yml`) and CHECKED
against the catalog and the code registry. Measured on the committed spec:
**81 of the 995 rendered cells (8.1%) take their value from the engine, and
all 81 are the `Severity` column on 4 of the 35 tables. On the 28 key tables
the figure is 0 of 648.** So the key tables' CELLS are authored, not derived;
what the engine supplies there is the row SET, the column-count invariant, and
the refusal when the two disagree.

Say it that way rather than "generated from the catalog", which is the claim
the `Generated` badge exists to prevent being made about hand-written prose.

The prose being authored is a measured decision rather than an unfinished
migration. Of the 129 description cells a catalog node can be resolved for,
**none is identical** to the catalog's prose and 46 carry a cross-page link it
has no equivalent for. The type cells are the same story; the exact count moves
with the comparison method, so the durable statement is the REASON rather than
a figure: the cells carry page CONTEXT — `box.md` says `y` is ignored in a
flow because the cursor owns it, which is true of that page and not of the
key. A range (`length ≥ 0`, `integer ≥ 1`) is not such a reason: the catalog
states it (`reference/facts/limits.rs`). The FACTS / NARRATIVE line the
annotation layer already draws is the same line.

The reason it must be data rather than four prose copies is already
visible: the Designer carries hand-copied style keys and hand-copied
engine defaults, and nothing asserts either set against the parser. A
catalog the agent trusts is worse than none once it lies.

**Format: JSON Schema, derived from the parser.** Not a bespoke
`availables` shape. An agent reads an OpenAPI document correctly because
it is imitating a format it has seen constantly, and the properties
that make that work are the ones being copied — node-local `description`,
closed enumeration (so absence is information), constraints in machine
form, an example per shape, named `$ref` shapes, and `oneOf` with a
discriminator for a tagged union, which is exactly what the item `type:`
is. The product has made this choice twice already: MCP `inputSchema` is
JSON Schema, and `definitions.yml` is the OpenAPI-shaped schema for the
data half.

**Derivation: a Cargo feature, per the extension order below.** The
schema derive sits on the `engine/core` wire types behind a non-default
`schema` feature, and `reference-gen` — a `required-features` binary in
`engine/authoring` — emits the committed artifact; a default build links
none of it, so no shipped binary carries the derive or its dependency.
The parser is then the only source of the structure, which is what makes
drift structurally impossible rather than merely tested.

The dependency question is **settled**: `schemars` (MIT) with
`default-features = false` adds six crates, all MIT or MIT/Apache-2.0,
and clears `cargo-deny`. The fallback — a hand-authored skeleton with a
test asserting set equality against the parser — was not needed. What
answering it turned up matters more than the answer: **`cargo deny` does
not traverse an optional dependency that no enabled feature turns on**,
so the gate could not see the derive at all until the recipe gained
`--all-features`. Proven by negative control — a crate whose licence the
allowlist rejects passes as an optional dep and fails the moment it is
made non-optional — and it had been leaving the Node addon's own
dependencies unchecked for as long as they existed.

The embedded bytes were the other thing to measure rather than assume.
Measured: **zero**, and re-measured when the annotation layer took the pair
to ~248 KB of static data. `CATALOG` and `ANNOTATIONS` are `const`s nothing
in the WASM build references, so the linker strips them, and the evidence is
better than a size comparison, which can only ever say the number did not
move: the built `shojiku_wasm_bg.wasm` carries none of their distinctive
strings — `Tate-chu-yoko` (annotation prose), `additionalProperties` and
`Shojiku authorable wire` (JSON Schema, not wire).

**Two ways to run that probe wrong, both paid for here.** Use
`grep -a` (or `strings`): a plain `grep -c` over a `.wasm` classifies it as
binary and reports 0 for a string that IS there, which quietly confirms
whatever you hoped. And pick a string the CATALOG owns — `flexBasis` is a
serde field name the wire derive embeds for parsing, so it is present in
every build and proves nothing either way.

It will cost its bytes at the stage that SERVES it, which is where the number
is worth taking again.

**Derived is not the same as accurate, and the difference is one-sided.**
Fifteen wire types parse through a hand-written `Deserialize`, and for
those the derive describes the RUST shape while the parser accepts
something else. It fails toward being too WIDE — `flexBasis` derives as
"any number or any string" and accepts `content` or `0` — which is the
one direction that actively misleads, because it tells an agent to emit
input the engine rejects. Those fifteen carry hand-written schemas in
`engine/core/src/schema/`, each pinned by a test that feeds every form
the schema declares through the real parser AND one form it excludes.
Only the second clause can catch a too-wide schema, and it is the clause
a plan omits.

**Prose: authored beside the schema, merged into it.** The per-key
narrative — what the key means, the CSS property it mirrors, what it
does to the resolved box, which diagnostics it can emit — is authored in
per-locale annotation files and merged into the artifact as node-local
`description` at generation time, so the served document keeps prose on
the key it constrains. Rust doc comments stay what they are: engine
developer material, in a different register, and unable to carry a
second locale. The engine serves English only, per its non-translating
rule; a localized reference is the site's to render.

**Facts: engine tables, merged as keywords.** What a key DOES — its
initial value, whether it inherits, the bounds a layout guard holds it to,
which surfaces paint with it, what a value refers to, which capability
gates it — is not in the parser's types, so the derive cannot produce it.
The style facts are tables in `shojiku_core::facts`. Four are an exhaustive
`match` over `StyleKey`, and they are what the layout guards (`sane.rs`) and
validation's inert-key lists read. The fifth, `below`, follows from two of
them and only names the layers a surface looks at next. Layout and validation
read neither `below` nor the rows of a table's own layers; tests in
`shojiku-authoring` hold both to what is drawn. The three facts about
catalog NODES rather than style keys — which values are references, which
capability gates which node, which values mean more than their JSON type
(a colour string, a 0–1 fraction) — are tables beside the catalog
(`engine/authoring` `reference/facts/`), checked against every node and
every declared capability. Two more are tables beside the catalog because
layout has no use for them as data: the values of unset keys outside `Style`
(`initials.rs`) and where a style key has no effect or a smaller one
(`effects.rs`). Layout does not read those two; tests that lay items out hold
them to it. The catalog generator writes all of them onto
the nodes as keywords (`reference/facts.rs`), so the catalog and the guard
cannot disagree. The Designer reads its key lists, initial values, the
ranges of its stroke-width and letter-spacing fields, the capabilities of
its typesetting keys, of `opacity` and of the values that came later than their
choice, and where one of its style keys or `box.padding` has no effect or a
smaller one from the catalog. Which capability gates a whole control is still
written in the Designer by hand. The Designer still offers a text with spans the
`textOverflow` values that `x-shojiku-inert-values` lists for it. These choices
in that mapping are deliberate:

- **No `default`.** JSON Schema's `default` is what a form generator writes
  into the document, and a written `fontSize: 10` stops the key inheriting
  from its container (and a key an older engine lacks is then refused at
  parse). The initial value is `x-shojiku-initial`, with
  `x-shojiku-initial-overrides` on the surfaces that start a key elsewhere.
  Keys outside `Style` carry it too (`reference/facts/initials.rs`): a key
  whose unset value depends on something else (`columnGap` takes `gap`)
  carries none and is listed there with the reason. So a new optional key
  has to be placed, unless its name is one that means the same everywhere
  (`id`, `style`, `visible`) or its whole shape is listed. The value is for showing:
  writing it into a template can add a warning, or an error for a table
  column's `type` beside `cell`. A test lays out a template with each key unset, at its
  stated value and at another one, which holds the table to the engine.
- **`x-shojiku-style-keys` says that a key changes something; further
  keywords narrow that** (`reference/facts/effects.rs`, which also names
  some exceptions no keyword states).
  - `x-shojiku-effective-when` on `Style.textOrientation` and
    `textCombineUpright` names the writing mode they act in: the resolved
    mode of the text the value reaches. How to read it depends on the surface:
    - one whose `x-shojiku-style-keys` has `writingMode`: its resolved
      `writingMode`, which may be inherited or come from a named style;
    - a `char_grid`: its own `writingMode` key, not a style key;
    - a `Span`: its text item's. A `writingMode` in the span's own `style`
      changes nothing;
    - a style that also reaches what an item holds: not decidable from that
      style alone, as a horizontal container passes these keys on to vertical
      text inside it. These are the surfaces with `x-shojiku-holds-content`
      (a container, a table, its body row and the layers over it, a column with
      a `cell:`), a named style and `defaults.style`.
  - `x-shojiku-style-effective-when` is the same per style key on one surface:
    a header row's and a header group's `verticalAlign` acts on horizontal
    labels only. The body row and the columns carry none for theirs, as each
    cell and label may run its own way.
  - `x-shojiku-inert-values` lists values that a surface draws like the key's
    initial value. Such a value still replaces one that is inherited or
    comes from a named style, so removing it can change the output.
  - `x-shojiku-decoration-only` lists the keys that reach a surface's fill and
    border and not what it holds: the `opacity` of a container, of a QR code
    (the item, and a column of them under `x-shojiku-style-when`), and of a
    table's body row and the layers over it, whose cells stay opaque.
  - `x-shojiku-not-inherited` lists the keys that start at the surface's own
    default unless its `styleNames` or `style` writes them. It is not a table
    of its own: these are the inherited keys a surface takes that have no row
    in `x-shojiku-style-below`, the document's style aside, which has nothing
    outside it. A `fontSize` in `em` or `%` there, and any other `em` length of the item,
    still resolves against the inherited size.
  - `x-shojiku-ignores-padding` marks the items `box.padding` does not move. A
    table directly in a flow body ignores only the top and bottom padding;
    that depends on where the table is placed, so no keyword states it.

  On `Item.text.spans` the keywords are about the text item's own `style:`
  when it has at least one span, not about each span's `style:`.
- **A table's own layers are surfaces too**: `header.style`, a `headerGroups`
  entry's, `row.style`, `alternateStyle`, a `conditionalStyles` entry's and a
  column's. Their keywords are on the `style` key itself, as a body row has two
  of them. A column takes different keys depending on what its cells hold, so
  the column's `style:` has three homes: `Column.style` for text,
  `x-shojiku-style-when` on `Column.type` for `qr_code` and `image`, and
  `Column.cell` for a column with a `cell:`, which wins over `type`. The keyword
  on `Column.cell` is about the COLUMN's `style:`; the `cell`'s own is
  `ContainerItem`'s.
- **Where a key is looked up next is `x-shojiku-style-below`**
  (`shojiku_core::facts::below`). It depends on what reads the value: a text
  column's `textAlign` falls back to the body row for its cells and to the
  header row for its label. So each style key of a surface has a row per `part`
  that looks further, with its `layers` from the inside out, and none when the
  initial value comes next. A layer means its `style` and its `styleNames`. So
  does the surface itself, with one exception that the tests name: a label does
  not see a `textAlign` from its own column's `styleNames`. A row's `needs`
  gives the capabilities an engine must have to look on a layer; an engine
  without them goes on to the next. A text column's label reads the column's
  own `verticalAlign` only on an engine with
  `table.header.style.verticalAlign`; no keyword states that, as its cells have
  always read it. A
  layer that is on some rows only (`alternateStyle`, `conditionalStyles`) is
  below nothing. A reader that meets a layer it does not know should stop there
  rather than skip it. Layout does not read the table: tests write a value on
  one layer at a time and hold every row, and every layer a row leaves out, to
  what is drawn (`reference/facts/below/tests/`), for a table in a container
  and for one directly in the flow body, which are laid out by code of their
  own. They also hold that every row's part and layers are ones they draw.
- **A capability can cover part of a key**
  (`reference/facts/capabilities/partial.rs`).
  `x-shojiku-value-capabilities` on a choice gives the capability of each
  value that came later than the choice (`LineBreak` `strict`);
  `x-shojiku-style-capabilities` on a surface gives, for a style key that came
  to work there later than elsewhere, the capabilities that must all be
  present (an image's `opacity`). Both come on top of the
  `x-shojiku-capability` of the key itself. They say what a value or a key
  needs, not where it is allowed: `EdgeValue` `auto` is a value of
  `box.margin` only. A value whose number is the author's is named by its unit
  (`GridTrack` `fr`). On `Item.text.spans` the style keys are the text item's
  `style:` when it has at least one span; on `Span`, each span's own. The rows
  of a table and its layers are about their own `style:` and its text cells and
  labels, not a `text` item in a `cell:` column. A declared capability that
  no keyword states is listed in `UNGATED`, so a new one has to be placed.
- **A value's meaning is `x-shojiku-value-kind`, not `format`.** The
  standard `format` keyword already carries the derive's `double` on the
  numbers the derive writes, and a validator running format as an assertion
  may refuse a name it does not know. The kind says what the value IS
  (`color`, `fraction`, `points`), never which control draws it; a reader
  picks the control.
- **Every number that is not a whole one says what it measures.** A bare
  number of points is the shape `Points` (`core/src/schema/points.rs`), which
  carries `x-shojiku-value-kind: points` and reaches a key by reference; a 0–1
  share is `fraction`; any other is a number with no unit, listed by name with
  the reason (`reference/tests/value_forms/numbers.rs`: `lineHeight`,
  `flexGrow`, the bounds of a data definition, and the three shapes that take
  a number or a string). A new `f64` key lands in none of the three and fails
  that test until it is placed. The number inside a length is the length's.
- **A key's shape takes what its parser takes.** Where a field's Rust type
  says more than its parser reads, the field names a shape of the schema
  only: `SpacingLength` (no `%`; its key takes no `null` either),
  `PageLength` (the absolute units, for a custom page size), `InsetSpec` (a
  margin's forms with no `auto`, for `padding` and `page.margin`). The
  parsers stay where they are, each with its own refusal.
  `reference/tests/value_forms.rs` writes a percentage, an `em` length, an
  absolute length, `auto`, an `fr` weight, a number and `null` at every key
  that takes a number or a length, in the smallest document of its shape,
  and holds that the schema and the parser give the same answer. A map of
  sides is also read through each key that takes one, since two keys can
  share the map and differ in their parser. The places are listed by name,
  so a key whose shape stops taking a number fails too. Ranges are not
  compared there; the bullet on ranges below says what holds them.
- **A length lists its units (`x-shojiku-units`).** The pattern of the string
  form and this list are made from one constant (`core/src/schema/length.rs`),
  so a reader never has to take a pattern apart to learn which units it may
  offer. Two keys that take different units are two shapes: `letterSpacing` is
  a `SpacingLength`, which has no `%`, and a side of a custom page size is a
  `PageLength`, which has the absolute units only. A reader knows a length by
  the keyword, not by the name of the shape, so a new length shape needs no
  change in it.
- **The ranges and counts use the standard keywords, though the engine
  rarely refuses past them** (`reference/facts/limits.rs`: `minimum`,
  `exclusiveMinimum`, `maximum`, `maxItems`, `maxLength`, `maxProperties`, and
  `x-shojiku-max-cells` for the product of a grid's two counts). A guard warns
  and falls back, or draws the end itself, rather than failing the document, so
  here the catalog is NARROWER than the parser — the one direction that never
  teaches an agent to emit what the engine throws away. The numbers are the
  engine's constants, never written again. Three rules:
  - every length has a `maximum`: `MAX_RESOLVED_PT`, unless its key has a
    narrower one. The generation writes it on each key it finds a length at,
    so there is no list to forget;
  - every length and every number of points stops at zero (`RANGES`) or is
    listed as one that may be negative, with what that does (`NEGATIVE`). A
    new key in neither fails `reference/tests/value_forms/ranges.rs`;
  - the value at an end works with no warning about it, and the one past it is
    refused, warned about, or drawn as the end or as the key left out.
    `reference/facts/limits/tests/` lays out a document per key for each end,
    so a range with no document fails. The ends the engine passes over with no
    warning are listed there (`SILENT`): past any other end it must refuse or
    warn, so an end written too small fails even where the value draws nothing.
  A range is a number of points, and does not hold a string: `20000pt` passes
  the schema at a custom page size, and the parser refuses it. A reader that
  offers units resolves the string first.

**Home: `engine/authoring`.** The data files live under it and are
embedded with `include_str!`, so the surface needs no root path and a URI
can never become a filesystem path. Not a new crate: `engine/authoring`
is the single authoring substrate and CLI / MCP / WASM are its host
surfaces — the capability list is the same class of thing one level
coarser (a machine-readable inventory this crate owns and every host
reads), so a second crate beside it would put a parallel substrate where
the boundary says there is one. The artifact is committed at
`engine/authoring/reference/catalog.schema.json` and embedded as
`shojiku_authoring::reference::CATALOG`. The VitePress build reads
the data files directly, the way it already reads the one gallery source:
the site's reference sidebar takes the ITEM ORDER from the catalog's own
item union, so the order a reader sees is the parser's rather than a list
kept beside it.

**One identifier across every surface**, chosen before each surface grows
its own: the [../engine/](../engine/) page stem names a topic and
`<page>#<key>` names a key, so `shojiku://reference/<page>`,
`/reference/<page>` and `<page>.md#<key>` are the same spelling three
ways. The MCP surface serves that spelling (`mcp.md` § The read surface):
a page answers its markdown beside its catalog shapes, and `#<key>`
answers every catalog node on that page carrying the key — an
ENUMERATION, because a bare key is genuinely ambiguous on five pages and
picking one owner would be silently wrong.

**Four gates, all required**, mirroring the one that keeps the gallery
honest (regenerate, then fail on drift):

- **built** — the artifact regenerates from the parser and matches what
  is committed; a key added without regenerating is a red gate, not a
  silent lie. `make reference:generate` regenerates, `make reference:check`
  fails on drift. That target also runs the schema tests, because the
  drift comparison on its own is an *idempotence* claim: it protects a
  wrong artifact exactly as faithfully as a right one.
- **rendered** — every generated table in [../engine/](../engine/) is
  byte-for-byte what the generator would write; on the 22 nodes a
  `coverage: full` table names, every key is shown or excused with a reason a
  reader can check (203 of the catalog's 336 properties — the rest have no
  table claiming completeness, and the annotation gate above is what guards
  THEM); and every one of the 157 `DiagnosticCode` variants is documented by
  at least one row. At LEAST
  one: `not_an_array` and `container_depth_exceeded` are each raised at
  validate time and again at layout time, and each section says its own
  context-specific thing about them. Before this existed the reference's
  completeness against the registry was diligence, not a gate — and the site
  gate that checks Limitations claims was reading `diagnostics.md` AS the
  registry, so a code the page failed to document was, to that gate, a code
  that did not exist.
- **complete** — every artifact node has an annotation and every
  annotation names a real node, so a key added to the wire arrives
  un-annotated and is named rather than shipping as a silent gap. The
  rule is a pure function (`shojiku_authoring::reference::annotations::audit`)
  over the two committed files, checked in the DEFAULT test suite so the
  workspace coverage run sees every refusal.
- **hand-written** — the diagnostics sections the pages still write
  THEMSELVES. Twenty-two pages carry a `Code` table under `## Diagnostics`
  that no spec assembles, and a twenty-third (`char_grid.md`) states its
  codes as a sentence with no table at all. Column 1 of those tables is a
  CODE CLAIM and is held to `DiagnosticCode`; every other backticked token
  in the section that carries an UNDERSCORE is held to the code registry,
  the capability list, or the catalog's own vocabulary. The underscore is
  what makes the second half exact without an allowlist: every registry
  code contains one (asserted, so a code that ever arrives without one says
  so), while the single-word wire vocabulary a sentence quotes —
  `overflow`, `strict`, `hidden` — is excluded by shape.
  A THIRD rule reads the ordinary PROSE, outside any section, where a
  BACKTICKED code-shaped name went unread until `fonts.md` was found
  presenting a font-loading error tag as one, twice. Backticked is the
  scope, not a shorthand: an unbackticked `snake_case` word in a sentence
  is not presenting itself as an identifier and is out of reach, as it is
  for the other two rules. Its shape is narrower than the
  second's bare underscore — lowercase words joined by single underscores, no
  dots — so a dotted capability key and a `camelCase` wire key are out of
  reach by spelling. **Unlike the second rule it does carry a short named
  list, and that is the honest cost of reading prose about the engine's own
  API**: eight names over thirteen occurrences are legitimately not codes (a
  serde attribute, five MCP tool names, a pipeline stage, and that font tag),
  each excused with its reason. The list cannot rot into a blindfold: the
  census counts DISTINCT excusals actually hit and the drift test holds that
  equal to the list's length, so an entry that stops being needed reds.
  `features.md` is out of the rule's scope, because it is the decision log
  rather than a reference page and names Rust and C ABI symbols in that shape
  by design — measured, **35 of the 43** unaccounted code-shaped tokens in the
  doc set occur only there, the other 8 being the excused set, which is why widening the rule looked unviable
  until that page was separated out.

  `shojiku_authoring::reference::pages::audit` is the pure function, the
  drift test in the DEFAULT suite is one caller, and `reference-gen` is the
  other, and it audits BEFORE it writes, so `make reference:generate` stops on
  a page carrying a stale name with the tree untouched. **That sentence used
  to rest on nobody.** It was true of the audit and of nothing after it — an
  unrenderable table still aborted the page loop part-way, leaving the
  half-regenerated tree the rule exists to prevent — and the ordering itself
  lived in the binary's `main`, which `required-features` keeps out of the
  coverage build and which no test executes. Every output is now computed
  before any is written, the ordering lives in `reference::run`, and
  `make reference:check` drives it over a throwaway tree asserting both the
  refusal and that nothing was written.

  The CLASS is swept rather than assumed: all 29 `Code` tables
  in [../engine/](../engine/) are audited by exactly one of the two mechanisms
  — 22 here, 7 by the spec on `diagnostics.md`, none by neither — so a table
  filed under a third heading fails rather than sitting unguarded.

  **Why a SECOND mechanism checks a `Code` table against the registry, and
  why that is not an oversight.** The `rendered` gate can only hold what a
  spec ASSEMBLES: `tables.yml` has no audit-only mode — every table it
  describes is also rendered and spliced, and an `authored` column requires
  text on every row. Bringing these 22 in therefore means moving every row of
  page-scoped prose into a central YAML, and the great majority of those
  codes say something on their page that `diagnostics.md` does not — most
  carry at least one page sentence the registry page does not, and a large
  share have no sentence with it at all; the figure moves with the method,
  which is
  why the REASON is the durable statement here as it is for the description
  cells above. That is a table migration in its own
  right, not the gate this answers. The two are disjoint on the BYTES,
  measured and test-pinned: no splice marker sits inside any
  `## Diagnostics` section, so a table is audited by exactly one of them and
  which one is decided by the presence of a marker rather than by judgement.
  If the migration is ever done, the second half of this rule — the PROSE
  claims, which are a whole page's diagnostics surface on `char_grid.md` —
  still has no other home.

Prose is authored beside the schema rather than lifted from it. schemars
fills `description` from Rust doc comments for free, and taking the free
version would have defeated the completeness gate before it was written:
every node would arrive pre-annotated with text nobody wrote for an
author, in a register no second locale can carry, so "every node has an
annotation" would pass vacuously. Generation strips them and merges
`reference/annotations/en.yml` instead — English only, because the engine
does not translate and a localized reference is the site's to render.

**A node is not the same as a named shape, and the difference is where the
value is.** The wire's tagged unions are internally tagged, so schemars
emits them as `oneOf` branches rather than named `$ref` shapes: the 15
item types and the two body kinds — the keys an agent actually asks for —
live only there. So the node grammar is a named shape, one of its
properties, a DISCRIMINATED branch, and one of that branch's properties:
`Style`, `Style.fontSize`, `Item.text`, `Item.text.data`. Two corners of the
unions are nodes as well, because an agent reads every PROPERTY and an
undescribed one is a gap whatever the parent's prose says: a branch's own
`type` key (`Item.text.type`), and the keys of a branch with no discriminator
— the alternative FORM of a value shape (`BorderColor`'s per-side map,
`PageSize`'s `{ w, h }`, `PointSpec`'s anchor arm) — which has no name of its
own and so is addressed through the shape (`PageSize.w`). That spelling is
unambiguous only while no two branches of a shape share a key, so the audit
refuses a node spelling that addresses two keys, and the gate pins how many
anonymous branches exist. The two roots are described where they are built.
Over all of it, one test that knows nothing of the grammar walks every
`properties` map in the artifact and fails on a key with no description.

**A closed value set must have every value named in its prose.** A derived
schema describes the Rust shape, so prose is where the accepted set gets
stated — and prose that errs WIDE is the direction that misleads, because
it teaches an agent to emit input the parser rejects. The gate enumerates
the closed shapes from the artifact (a top-level `enum`, or a `oneOf`
every branch of which is a `const`/`enum`) and fails on a description that
omits one of its values.

What splits which way: key name, type, default, allowed values, the CSS
property mirrored, the effect on the resolved box, the diagnostics
emitted and the capability key are FACTS and live in the catalog;
which construct to reach for, worked examples, how features compose and
the authoring order that avoids rework are NARRATIVE and stay in the
pages. Pushing narrative into JSON produces a reference nobody can read;
leaving the facts in prose produces the drift this exists to end.

Two obligations follow for other components: the Designer's copied key
lists and default values are asserted against the artifact rather than
maintained beside it, and the MCP wire — which serves the reference now —
rides the list-then-fetch hybrid already decided for the bundled examples
rather than re-deciding a transport. That split is why an MCP page read
answers BOTH halves: the catalog fragment carries the facts, and the page
markdown carries the narrative the catalog is not allowed to hold.

## Boundaries — do not cross these

- Engine does not know about GUI concerns (drag-and-drop state, canvas
  selection, undo/redo). GUI calls engine through the preview/render API,
  never the reverse.
- Engine does not embed business/locale-specific formatting rules
  (Japanese era, accounting notation, JP address format) — those are
  `plugins/` or `lang/`. If you're tempted to special-case a business rule
  inside `engine/`, stop and reconsider whether it belongs in a plugin.
- `signing`/`verify` must not be invoked implicitly by `render-pdf`. Signing
  is a separate pipeline stage the caller invokes explicitly.

## Extension mechanism order

When something in `engine/` needs to be pluggable, prefer, in this order:
1. Cargo feature / optional dependency
2. Lang pack / plugin metadata bundled at compile time
3. WASM plugin
4. Subprocess plugin
5. Dynamic library plugin

Don't jump to (3)–(5) until (1)–(2) are proven insufficient.

## Mandatory lint/test gates (Rust)

Formatting/style and coverage follow the general rules in
[../guidelines.md](../guidelines.md) (`rustfmt` + `clippy` own style;
`cargo-llvm-cov` enforces 100% line coverage in CI). What follows is what's
specific to `engine/`:

CI must fail if any of the following fail. These are non-negotiable for
every crate in `engine/`:

- `cargo fmt --all -- --check`
- `cargo clippy --workspace --all-targets --all-features -- -D warnings`
- `cargo test --workspace`
- `cargo llvm-cov --workspace --fail-under-lines 100` (see
  [../guidelines.md](../guidelines.md) for the exclusion policy — no
  wholesale exclusions to hit the number)
- `cargo deny` (licenses + advisories; **no advisory ignored** in
  deny.toml)
- The line budget / `//!` role-header check
  (`scripts/check-line-budget.sh`) and the docker build/render/scan job

Run them via `make` (`make verify` = the full CI mirror) — there is no
local cargo toolchain (see the shojiku-rust-professional skill).

Not yet wired in CI (aspirational, do not assume they gate):
`cargo doc --workspace --no-deps` with no broken links, and
`#![warn(missing_docs)]` per crate.

**Unsafe code.** The workspace is safe Rust apart from one crate:
`engine/capi`, where a C ABI makes raw pointers unavoidable. The
standard it set applies to any crate that grows `unsafe` later:

- Declare it at the crate root — `#![deny(unsafe_op_in_unsafe_fn)]` so an
  `unsafe fn` gets no implicit unsafe body, and
  `#![deny(clippy::undocumented_unsafe_blocks)]` so every block states
  why it is sound. Both are denials, not warnings.
- **Confine it.** Raw pointers are dereferenced in the marshalling
  modules only; the code that decides anything is safe Rust over
  ordinary references. A reviewer then reads a handful of files rather
  than the crate.
- **A panic must not cross an FFI boundary** — `catch_unwind` at every
  entry point, and no profile building such a crate may set
  `panic = "abort"`, which would turn the shield into an abort.
- The caller's obligations that no code can check (a length that matches
  its buffer, a handle that has not been freed) are stated in the
  artifact the caller reads — the C header — not only in Rust doc
  comments they will never see.

Layout/render testing practice: **behavior tests asserting numbers on the
layout tree** (positions, pagination, page counts) plus structural
PDF/PNG assertions — not golden/snapshot files; there is no `insta` in
the workspace. See the shojiku-test-professional skill for the idioms.

Errors: use `thiserror` for library error types everywhere, including the
CLI (`CliError`); `anyhow` is not used in the workspace. Don't leak
ad-hoc error types through public library APIs.
