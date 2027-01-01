# Code map — gui/designer-core (headless document core)

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.
> Designer work often spans packages — seam work reads the neighbor's map too:
> [gui-core.md](gui-core.md) ← [gui-designer.md](gui-designer.md) ← [gui-app.md](gui-app.md).
> The `gui/designer` map is split by area — its index routes to
> [canvas](gui-designer-canvas.md) / [panel](gui-designer-panel.md) /
> [insert](gui-designer-insert.md) / [chrome](gui-designer-chrome.md).

## Workspace / toolchain preamble (applies to all of `gui/`)

GUI (TypeScript, `gui/`): the React Designer — a pnpm workspace (Node
24, pnpm 11) of three packages, dependency direction strictly downward
`designer-app → designer → designer-core`. Toolchain: TypeScript
`strict`, **Biome** (one stack for lint + format, NOT ESLint/Prettier),
Vitest with 100%×4 coverage thresholds; all gates run in Docker via
**`make gui:verify`** (in `make verify`) — no host Node toolchain, mirroring
the Rust/wasm gates. Two length gates, RuboCop-style (rule on, explicit
waiver list, burn it down): per FILE, `make gui:budget`
(`scripts/check-gui-line-budget.sh`, pure POSIX sh + awk, runs FIRST in
`make gui:verify` on the host) caps every non-test `.ts`/`.tsx` at **150
executable lines** — blank lines and comments do not count, so
documenting a file costs no budget — with an in-file
`line-budget-exempt: <reason>` waiver (the same token the engine budget
uses); per FUNCTION, Biome's `noExcessiveLinesPerFunction` at 150, test
files and `e2e/` excluded, with NO waiver list.

## gui/designer-core/src (headless document core — pure TS, no React)

- `index.ts` — the public barrel: the ONLY import surface
  `designer`/hosts see.
- `document.ts` — the parse/serialize home.
  **`parseTemplate(source, maxBytes?)`** = size-capped `eemeli/yaml`
  `parseDocument` → CST `Document` (default cap `MAX_TEMPLATE_BYTES`,
  raisable per-call toward `MAX_TEMPLATE_BYTES_CEILING` for inline
  images; **`clampTemplateMaxBytes`** fail-closes a hostile limit to the
  default and clamps to the ceiling). Parsing holds aliases as NODES so
  it is bomb-safe; **`readTemplate`** = `doc.toJS({ maxAliasCount })` is
  where alias expansion + the "billion laughs" cap live. **`readNode`**
  = the SAME cap over the subtree at a yaml-path (the panel's per-node
  read; missing → `undefined`; a RAW scalar leaf stored by `map.set`
  returns as-is, never `undefined`). **`serializeTemplate`** =
  `doc.toString({ lineWidth: 0 })`, the ONE serialization home —
  folding off so authored long lines survive; output is a fixed point.
  `TemplateParseError`.
- `ops.ts` — the op layer's ENTRY POINT + public surface. **Named patch
  operations are the ONLY edit path**, each a serializable `Op` value
  for AI parity: `setScalar`/`setStrings`/`removeKey`/`renameKey`/
  `putValue`/`moveItem`/`duplicateItem`/`insertItem`/`removeItem`
  (`moveItem` alone may name a SECOND sequence, `toPath` — the
  cross-parent move).
  `applyOp` dispatches by what an op ADDRESSES — the five MAP-KEY ops to
  `keyOps.ts`, the four SEQUENCE ops to `seqOps.ts` — and validates
  fully BEFORE mutating, so a failure returns a typed `OpResult` with no
  partial edit (`OpError` codes: `path_not_found`/`not_a_map`/
  `not_a_seq`/`key_not_found`/`index_out_of_range`/`aliased`/
  `invalid_value`; `aliased` = every refusal because of a YAML anchor or alias,
  whichever side the op addresses).
  Addressing: `path` is structural with `[n]` indices; `keys` is a pure
  map-key path under it. `path` is OPTIONAL on scalar/key ops — absent =
  the document ROOT map, the only way to reach top-level keys — and
  `path` addresses a SEQUENCE ELEMENT by index, which `keys` cannot: a
  leaf edit inside a list entry is a TARGETED op, never a whole-list
  `putValue` rewrite (the rewrite re-serializes sibling entries and
  DESTROYS their comments). The `keys` surface is AI-parity-public so it
  is capped (`MAX_KEY_DEPTH`, `setStrings` `MAX_STRING_VALUES`).
- `emptiedMap.ts` — `staysEmpty(doc, parent, path, keys)`: whether a map whose last key
  an op took stays as `{}`: one its item needs (`itemKeyFacts` of the type the item
  states, such as the `box` of a `rect`), or an entry its author named, in either
  document (`catalog/givenName.ts`).
- `keyOps.ts` — the five map-key ops. `setScalar`/`setStrings`/`putValue`
  auto-create missing intermediate maps (a key whose value is null
  counts as missing: `opCreate.ts`); `removeKey` prunes maps left
  empty, except one an alias elsewhere uses and the ones `emptiedMap.ts` names,
  which stay as `{}`; a map its `keys` name goes all the same.
  `removeKey` with `unlessAliased: true` succeeds without removing when an
  alias elsewhere uses the value, a part of it or what contains it, or when
  `keys` go through an alias: for an automatic clean-up only (the designer's
  `contentSwitch.ts` and `declCommit.ts`). **`renameKey`**
  `{path?, keys, to}` replaces the `Pair`'s KEY scalar IN PLACE (value node + position + comments preserved;
  `createNode(to)` authors a YAML-syntax `to` as a quoted scalar — no
  structural injection). **`putValue`** `{path?, keys, value}` is the
  map-key twin of `insertItem` — a JSON-shaped `SnippetValue` set at the
  key path, validated by the SAME snippet checker, then composed via
  `doc.createNode` (the styles-registry create-empty-style form); a map or a
  list with an entry keeps the comments of a null it replaces, before its
  first entry (`opCreate.ts`).
- `seqOps.ts` — the four sequence ops (required `path`; the root is a
  map, never a seq); the `moveItem` arm delegates to `seqMove.ts`.
  **`insertItem`** `{path, index, value}`: `value` is
  a plain JSON-shaped `SnippetValue` — never YAML text (no second
  grammar, no alias/anchor surface); a MISSING final `items`-like key on
  an existing map, or one whose value is null, auto-creates an empty seq,
  deferred until index validation passes. The FIRST item inserted into an empty seq clears
  the flow flag → BLOCK style, so an authored `items: []` stops reading
  as `items: [ … ]`; a non-empty flow seq keeps its form.
  **`removeItem`** splices one element; an emptied seq is KEPT
  (`items: []`), never pruned.
- `seqMove.ts` — `moveItem`, the ONE op that can address TWO sequences.
  Without `toPath` it reorders inside `path`; with one it SPLICES the
  node into that sequence instead, so the moved subtree keeps its
  comments, quoting and anchors — which a `removeItem`+`insertItem`
  pair cannot, since `insertItem` takes a plain JSON snippet. ONE index
  rule covers both: `to` is the index in the DESTINATION after the
  source removal (same-seq the post-splice index; cross-seq the plain
  insertion index, admitting `length` to append, and clearing the flow
  flag of an empty destination exactly as `insertItem` does). Refuses
  before the move, so a failure is byte-exact: a bad path/kind/index,
  and `invalid_value` when `toPath` lies INSIDE the moved node (the
  node would contain itself). The last refusal, `aliased`, is decided by a
  TRIAL splice, taken back before anything else is touched: a move after which
  some alias of the document points at another node, or at none
  (`watchAliases`). The test is exact where a boundary heuristic is not (a
  shared top-level `anchors:` block aliased throughout is safe to move
  around), and it costs nothing for a node carrying no anchors — which is
  every bundled template. The containment walk needs no budget — a parsed
  document is a TREE (an alias is a leaf node, not a back-edge), and this
  check is what keeps it one.
  The move itself hands the ENTRY'S part of each touched block seq's head
  comment to its first entry before the splice and back after it
  (`headComment.ts`), so entry 0's comment travels like any other's while a
  note about the list stays.
- `anchors.ts` — what the document's YAML aliases point at; changes no
  document.
  **`aliasTargets(doc)`** = every alias → its node (the last one before it
  with its name, as `eemeli/yaml` resolves; one walk).
  **`aliasedFromOutside(doc, part, holders?)`** = whether an alias outside
  `part` points inside it or at a holder; walks the document only when one of
  them has an anchor. The ops that take a value away — `removeKey`,
  `removeItem`, and a `setLeaf` that replaces a value (`setScalar` over a
  scalar keeps its anchor) — refuse on it before mutating, `aliased` +
  `ALIASED_REFUSAL`; an op whose `path` or `keys` go through an ALIAS is refused
  with the same code by `opTarget.ts`. **`watchAliases(doc, node)`**, called
  before a move of `node`, returns the check to run after it: whether every
  alias still points at the same node (`moveItem`).
  **`copyWithOwnAnchors(doc, node)`** = the copy `duplicateItem` inserts: each
  anchor renamed to the name less its last digits + the smallest number the
  document does not use (`d` → `d1`), the copy's aliases to them with it;
  `undefined` (→ `aliased`) when an alias uses an anchor outside the item whose
  name the item defines again after it.
- `headComment.ts` — the comment above a BLOCK seq's FIRST entry, which
  `eemeli/yaml` parses onto the SEQ (`commentBefore`) where every later
  entry's sits on the entry. The author's blank line decides whose it is:
  the lines below the LAST blank line are the entry's (`lift` hands them
  to it before the splice), the lines down to that blank line are a note
  about the list and stay; `settle` folds the new first entry's comment
  back under that note — the parser's shape, so the output stays at the
  fixed point. The parser keeps a blank line as an empty comment line (a
  bare `#` is a single space) and the serializer writes it back, so the
  reading survives every save. A key-line `items: # c` is parsed to the
  same place, so it reads as the entry's (the first save writes it onto
  its own line). A FLOW seq is skipped (a comment above `[ … ]` is the
  list's). `keepAsListNote` ends
  an EMPTY seq's comment with a blank line when the first entry lands in
  it, since it had no entry to describe. No public surface — pinned
  through `seqMove.test.ts`.
- `snippet.ts` — what a snippet VALUE is, refused without reading the
  document: depth/node caps (`MAX_SNIPPET_DEPTH` also terminates cyclic
  hostile values, `MAX_SNIPPET_NODES`), finite scalars only,
  plain-object maps only (exotic objects rejected; a JSON `__proto__`
  key stays inert data). **`isSnippetValue(value)`** is the exported
  type guard over the SAME walk — the ONE public home for the
  snippet-shape rule, so a consumer that persists/reuses a materialized
  node narrows hostile storage the way the op layer does.
- `opTarget.ts` — where an op LANDS, read-only: `resolveMap`/
  `resolveSeq`/`checkKeys`/`walkIntermediates`/`findPairByKey` (matches
  both parsed-Scalar and op-created raw-string keys), `aliasedHop` (the one
  place that decides a hop is an alias) with `refusePath` (the refusal of a
  path: `aliased` when an alias is on it, else the given code), and the two index
  checks: `inRange` (an existing element, `< length`) and `inSlotRange`
  (an insertion slot, `<= length`).
- `opCreate.ts` — the resolvers that CREATE a missing target:
  `setLeaf`'s intermediate maps, the deferred sequence auto-create. For both a
  key written `~`, `null` or with nothing after it counts as missing: `putCreated`
  puts the map or list there with the null's comments, and an alias elsewhere of
  the null's anchor refuses the op (`aliased`). `putValue` of a map or a list
  that has an entry goes in through `putCreated` too, so it keeps the comments of
  a null at its last key; an empty one, a scalar and the flow list of `setStrings`
  replace them. Its
  `writeLeaf` also decides the FORM of a written scalar: a string carrying a
  `\n` is authored as a BLOCK LITERAL rather than left to the serializer's
  per-value choice, which otherwise gives an ordinary multi-line address a
  plain scalar whose blank lines are its line breaks (deleting one silently
  joins two lines) and a `|-` block to any value holding an interpolation or a
  colon. Naming the type replaces the value node, so the old one's comments and
  ANCHOR are copied across; `yaml` falls back to a quoted form for a value no
  block can spell.
- `opTypes.ts` — the wire vocabulary (`Op`/`OpError`/`OpResult`) + the
  clip/fail primitives.
- `path.ts` — the structural **path grammar** shared with the engine box
  index (`sections.body.items[3]` → `PathSegment[]`); `parsePath`/
  `formatPath`/`toYamlPath`, `PathSyntaxError`.
- `history.ts` — what the undo stack IS: `HistoryEntry`
  `{text, selection, companion, effect?, bytes}` built by `historyEntry`
  (weighs the text + the serialized companion and effect once), the
  `MAX_HISTORY` count + `MAX_HISTORY_BYTES` budget, the pure
  `trimHistory`.
- `undoStack.ts` — `UndoStack`, the undo/redo pair: `record` forks and
  trims; `back` / `forward` park the current state on the opposite stack
  carrying the crossed step's effect, so it is reported again whichever way
  the step is crossed next; `undoEffect` peeks.
- `editorTypes.ts` — the Editor's wire types (`EditorOptions`,
  `EditorStep {companion, effect?}`, `EditorChange {ops, source, effect?}`,
  `EditorListener`), re-exported through `editor.ts`; type-only.
- `editor.ts` — **`Editor`** session = live `Document` +
  `serializeTemplate` snapshot undo/redo, each `HistoryEntry` restoring
  text, selection AND the host's COMPANION state (undo of a
  `moveItem` re-selects at the OLD path; redo re-selects an inserted
  item); a selection-only change is NOT a history step; selection is
  keyed by the path grammar. `Editor<C, E>`: a host may keep a companion
  document beside the template (the Designer's definitions edit list) —
  `create(source, {companion})` seeds it, `companion()` reads it,
  `applyAll(ops, {companion, effect})` changes it in the SAME undo step as
  the ops (with no ops: a companion-only step), and the step's `effect` is
  reported with the batch and with every undo/redo that crosses it
  (`undoEffect()` peeks the next one), so an action spanning both documents
  is one undo. **`create(source, {maxBytes})`** +
  **`setMaxBytes`** thread the template-size cap through EVERY re-parse
  (rollback / undo / redo) so a legally-oversized document stays
  editable. **`subscribe(listener)`** reports each COMMITTED change
  (`{ops, source: 'apply'|'batch'|'undo'|'redo', effect?}`) after the document
  and history settle — observation only (a refused op and an empty
  batch report nothing), so the op surface stays the single mutation
  path. **`applyAll`** applies a batch transactionally — all land as
  ONE undo step, or the first failure rolls back byte-exact and returns
  the failing op's `index` (`BatchResult`, `MAX_BATCH_OPS`).
  **`read`** exposes `readNode` for the panel, and **`ReadFn`** —
  `(path: string) => unknown` — is exported HERE as the document-read
  contract every pure model in `designer` takes (it used to live in a
  `designer` feature area, which had dozens of consumers importing a
  document type from a feature module).
- `wire.ts` — type-only read views of the template wire subset,
  mirroring `engine/core` serde names (`data` is a `DataBinding
  {key?,format?}` map, never a bare string; enum unions copied from the
  engine); no runtime code.
- `catalog/` — the engine's key catalog
  (`engine/authoring/reference/catalog.schema.json`) and the reads a panel
  needs from it. No layer barrel: `src/index.ts` re-exports each file.
  - `defs.ts` — the build-time JSON import (`resolveJsonModule` in
    `tsconfig.base.json`; the gui container mounts the whole repo, and
    `gui/designer-app/Dockerfile` COPYs the one file into its app stage),
    read lazily inside each function so a bundle calling none of them drops
    the JSON (one that applies ops has it: `emptiedMap.ts`); the typed `$defs` view (`defs`, `CatalogNode` = the JSON
    Schema + `x-shojiku-*` keywords the reads look at, `ObjectNode`) and its
    lookups: `itemBranch`, `itemTypes()` (the item `type:` values in
    `Item.oneOf` order; the designer's `gallery/` reads it), `refName`, `defNode` (a `$ref` → its `$defs`
    node, `undefined` for an unknown or prototype-only name), `isRequired(node, key)` and
    `ownEntry(map, key)` (an own key of a keyword's map, else `undefined`).
  - `givenName.ts` — `isGivenName(shape, keys)`: whether the last of `keys`, followed from
    an object of `shape`, is a name the author gave and no key of the engine's: an entry of
    `styles`, `formats`, `bindings` or a definition's `properties`, by the
    `additionalProperties` of the map it is in.
  - `styleSurface.ts` — `StyleSurface`, every place a `style:` is written:
    `style` / `defaultsStyle` / `itemStyle` of a `type`, with `spans` /
    `frameStyle` / `markStyle` / `lineStyle` / `spanStyle` / `tableStyle` of a
    `place` / `columnStyle` of a `content`; `styleShape(surface)`, the shape that
    defines its keys (`LineStyle` for a line, else `Style`), and
    `surfaceNodes(surface)`, the nodes whose keywords narrow them (a text with
    spans has two, the item's and its `spans` key's).
  - `enumValues.ts` — `enumValues(name)`: the values of one of the engine's
    choices (a `$defs` name such as `TextAlign`), in the catalog's order,
    however the shape is written (one `enum`, a `const` per value, or a mix);
    empty for a shape that names no values and for an unknown name. Every
    designer control that offers an engine choice reads its list here.
    `enumSpec(node)` reads the same forms for `fieldSpec`: `enum`, only when every
    value is a string.
  - `style.ts` — the style fact reads: `styleKeys`, `styleKeyFacts`
    (initial value, inheritance, bounds), `itemStyleKeys` / `spanStyleKeys`
    (the style keys a surface takes), `itemTakesStyle(type, key)`.
    An unknown type or key falls to an empty answer, never a throw.
  - `keyNode.ts` — `shapeNode(shape)` and `keyNode(shape, key)`, internal to
    `catalog/`: `shape` is a `$defs` name (`RowSpec`) or `Item.<type>` /
    `Body.<type>`, and `key` one of its own keys or a key of its form with no
    `type:` (a side of `InsetSpec` or `BorderWidth`). A shape or a form that
    only refers to another (`PageMargin`, the map form of `EdgeSpec`) has the
    keys of that one. `statedAt(node, word)` is what a keyword says of a key's
    value, on the key or on what it refers to.
  - `limits.ts` — the ranges and counts of any shape `keyNode.ts` finds:
    `keyBounds(shape, key)` (the range of a number, on the key or on what it
    refers to: `OptBox.padding` has `InsetSpec`'s), `keyLimit(shape, key)`
    (`maxItems` / `maxLength` / `maxProperties`; for `OptBox.columns`, its list
    form's) and `maxCells(shape)` (`x-shojiku-max-cells`: the two keys whose
    product is held, and its maximum). What is inside a list or a map is not
    read by key; `shapeBounds(shape)` is the range of a shape that is one value,
    such as an entry of a list (`GridTrack`). An unknown shape or key has no limit, never a throw.
  - `units.ts` — `keyUnits(shape, key)`: the units a length at a key can be
    written in (`x-shojiku-units`), empty where it takes none; `shapeUnits(shape)`
    for a shape that is one value.
  - `initials.ts` — what an unset key means, for the same shapes:
    `keyInitial(shape, key)`; plus `surfaceInitial(surface, key)` (the value a style key starts at on any
    `StyleSurface`; internal to `catalog/`),
    `itemStyleInitial(type, key)` (the value an item type starts a style key at:
    its own override, `null` where it works the value out itself, else the `Style` value),
    `itemInitialOverrides` (the style keys an item type starts at a value of its
    own). An unknown shape or key
    answers `undefined` or an empty object, never a throw.
  - `support.ts` — the capabilities an engine must declare for a style key or
    a value to have its effect, as lists of names of which all are needed:
    `surfaceNeeds(surface, key)` (`x-shojiku-style-capabilities`: what an item
    type, a text with spans or a span needs beyond the key's own),
    `styleKeyNeeds(surface, key)` (the key's own `x-shojiku-capability`, then
    those), `keyNeeds(shape, key)` (the same keyword on a key of any other shape) and
    `valueNeeds(choice, value)` (`x-shojiku-value-capabilities` of a
    `$defs` choice). Empty for an unknown name. They do not say whether the
    surface takes the key (`itemTakesStyle`), and do not look at an engine: the
    designer's `panel/engineSupport.ts` compares them with its capability list.
  - `effects.ts` — where a style key a surface takes does nothing or less, as
    the catalog writes it: `styleKeyCondition(surface, key)` (`{ writingMode }`,
    from `x-shojiku-style-effective-when` on the surface, else
    `x-shojiku-effective-when` on the `Style` key; `undefined` = always acts;
    whether it holds for one item is the caller's), `inertValues(surface, key)`,
    `decorationOnly(surface)`, `notInherited(surface)` (lists, empty for an
    unknown name; no Designer code reads the second, whose answer
    `styleKeyBelow` holds) and `ignoresPadding(surface)`.
  - `below.ts` — `styleKeyBelow(surface, key)`: where the engine looks a key up
    after the place's own `styleNames` (`x-shojiku-style-below`), a row for each
    part that reads it (`Below`: `part`, `layers` nearest first, `needs` = the
    capabilities a layer waits for). Empty where the initial value comes next.
    A field of `surfaceFields` carries the same answer as `below`.
  - `itemKey.ts` — `itemKeyFacts(type, key)`: whether an item type takes a key
    of its own object (`box`, `link`, `styleNames`), whether it is required, and
    the capabilities it `needs` there.
  - `fieldKinds.ts` + `fieldSpec.ts` — **`fieldSpec(node, composites)`**:
    a node's SHAPE → the one `FieldSpec` kind a generic renderer draws
    (`enum` / `length` / `number` / `percent` / `boolean` / `color` / `ref`
    / `text` / `sides` / `composite` / `map` / `opaque`). Only shape and
    markers decide, never a key name: `color` / `percent` from
    `x-shojiku-value-kind` (`color` / `fraction`; BorderColor carries it on
    its scalar arm and each side, not the union), a `number`'s `unit: 'pt'`
    from the same keyword's `points` (the shape `Points`, reached by `$ref`;
    any other number has no `unit`), `ref` from
    `x-shojiku-ref`, `length` with its `units` from `x-shojiku-units` (on
    `Length`, `SpacingLength` and `PageLength`, never their names), `sides` from a
    `oneOf [scalar, top/right/bottom/left object]` (its `scalar` = the
    scalar arm's kind, the union's bounds laid over it), `composite` from a
    `$ref` whose `$defs` name the CALLER passes in `composites`
    (`CompositeNames` = anything with `has`, so the renderer's editor
    registry `Map` is the one table), `map` from an object whose
    `additionalProperties` entry is an object with listed keys (its `entry`
    = those keys' `CatalogField`s). `anyOf [X, null]` / `type [T, null]`
    read as X / T, and `anyOf [number, string]` (`Version`) as `text`; a `$ref`'s own keywords (bounds, markers) lay over its
    target. `MAX_SPEC_DEPTH` ends the catalog's
    recursive shapes (a data definition's `properties` map) as `opaque`; an
    empty enum is `opaque` too, and an `integer` reads as `number`. An `enum`
    behind a `$ref` keeps its `$defs` name as `choice`, for `valueNeeds`.
    `CatalogField` = `{key, spec, needs, required, initial, condition,
    inert}`: `needs` every capability the key needs there, `condition` when it
    acts, `inert` its values that are drawn like the initial one.
    `fieldSpec` itself is internal to `catalog/` — callers get each spec
    from `surfaceFields`.
  - `surface.ts` — **`surfaceKeys(surface)` / `surfaceFields(surface,
    composites)`**: the catalog half of a "more settings" section's list
    (`CatalogSurface` = `StyleSurface`; `item` of a `type` — its own keys
    less the structural set `type`/`id`/`box`/`style`/`styleNames`/`visible`; or
    `shape`, an object of the shape of that name, such as `RowSpec`, with all its
    keys). **`surfaceShape(surface)`**: the shape's name, as `keyBounds` and the
    other reads by shape take it. For a `StyleSurface`, `surfaceStyleKeys` (`style.ts`) has its keys
    and `surfaceInitial` (`initials.ts`) where it starts one; each field carries
    what `support.ts` and `effects.ts` answer for it. The keys a hand-made
    control already owns are the caller's to take away; no capability filtering
    here (both live in the designer's `panel/schema/`: `fieldOffer.ts`, `capableFields.ts`).
- `scripts/normalize-examples.ts` — the `normalize:examples` one-shot:
  rewrites every `examples/*/*/templates.yml` to the
  `serializeTemplate` fixed point.

Tests are sibling-per-module (`keyOps.test.ts` = the five map-key ops,
`seqOps.test.ts` = the four sequence ops, `anchors.test.ts` = removals, moves,
copies and edits through an alias, through `Editor`, plus generated documents
compared with the `yaml` package's own resolution, `seqMove.test.ts` = what a
SECOND sequence brings to `moveItem` plus whose the comment above a
seq's first entry is (`headComment.ts`), `snippet.test.ts` =
`isSnippetValue`, `history.test.ts` = `trimHistory` + `historyEntry`,
`editorCompanion.test.ts` = the Editor's companion channel (and `undoStack.ts`
through it), `ops.test.ts` =
dispatch + the root-addressed form), all exercised through `applyOp` —
`opTarget.ts`/`opCreate.ts`/`opTypes.ts` have no separate public surface
and are pinned through those suites (their headers say so). Round-trip
is tested against a canonical fixed-point fixture (eemeli round-trips at
canonical-CST fidelity — comments + key order preserved, flow-seq inner
spacing normalized to `[ x ]`), so an op touches only its keys;
`roundtrip.test.ts` also globs every bundled `templates.yml` and asserts
`serialize(parse(src)) === src` — the **permanent fixed-point gate**
(bundled presets are stored normalized so a first-edit diff stays
clean).
