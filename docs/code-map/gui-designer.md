# Code map — gui/designer (the embeddable React component)

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.
> Designer work often spans packages — seam work reads the neighbor's map too:
> [gui-core.md](gui-core.md) ← this component ← [gui-app.md](gui-app.md).
> **This component's map is split by area** — read the file for what you touch:
> [index/shell](gui-designer.md) ·
> [canvas](gui-designer-canvas.md) ·
> [panel](gui-designer-panel.md) ·
> [insert](gui-designer-insert.md) ·
> [chrome](gui-designer-chrome.md) ·
> [tutorial](gui-designer-tutorial.md).
> Granularity: file role + key exports + load-bearing conventions;
> behavior detail lives in the code's own headers.

Workspace preamble (pnpm workspace, three packages `designer-app → designer →
designer-core`, Biome + Vitest 100%×4, gates via `make gui:verify` in Docker):
[gui-core.md](gui-core.md).

`gui/designer/` — **the embeddable React component**: a live view of one
template document (engine renders, the GUI never draws or measures). This file
carries the composition root + its per-concern wiring hooks, the
session/tree/sidebar surfaces, the hook registry, and the test substrate.

| You touch | Read |
| --- | --- |
| engine transport, preview loop, canvas paint/overlay/zoom, drag·resize·snap | [gui-designer-canvas.md](gui-designer-canvas.md) |
| property panel (fields, placement, borders, page setup, styles, columns), diagnostics | [gui-designer-panel.md](gui-designer-panel.md) |
| insert menu + dialogs, container picker, scaffolds, image/paste import, field palette, sample data + the data-item editor | [gui-designer-insert.md](gui-designer-insert.md) |
| menubar, toolbar, help, i18n, `ui/` primitives, theme tokens, CSS, the chip text editor | [gui-designer-chrome.md](gui-designer-chrome.md) |
| the in-app tutorial: step data, coach mark, launcher, practice-document swap | [gui-designer-tutorial.md](gui-designer-tutorial.md) |

## Editor session

- `editor/useEditor.ts` — `useEditor`/`EditorController`: the `Editor` in a
  STABLE ref + a `revision` state per mutation; `apply`/`applyAll`/`read`/
  undo/redo/select; `subscribe` attached at CREATION (never in an effect);
  `subscribeRefused` (on `DocumentEditor` only, the composer's controller)
  reports every refused `apply`/`applyAll`, whichever surface sent it;
  `replaceDocument(text)` swaps the whole document (fresh Editor at the
  session cap; history does not cross the swap) — the tutorial's
  practice-document mechanism.
- `editor/editRefusal.ts` — `EDIT_REFUSAL_KEY`: the catalog key for each
  `OpErrorCode` a refused `apply`/`applyAll` carries (`aliased` has its own
  sentence, the other codes share `edit.notice.refused`). Read by
  `useEditNotice` (an alias only) and by the dialogs that stay open after a
  refused edit (`FormatForm`, `StyleForm`, `StyleCaptureModal`): a dialog
  covers the bar, so it says the reason itself. `refusalKeyUnderBar` is the
  same key for a surface under the bar (the lists of `FormatsManager` and
  `StylesManager`): `null` for an alias, which the bar names.
- `editor/subject.ts` — `readSubject(read, selection)`: the ONE reader of
  "what is current" — the selected node while it still reads (returned with its
  value, so a caller reads it once), else `null` = the document is the subject
  (nothing selected, a ghost path, or a read that throws on a hostile document).
  Consumed by `PropertyPanel` (the document card), `LayerTree` (the root row's
  `aria-current`), `useMultiSet` (a multi-set only beside a primary),
  `FormatToolbar` (the formatting target), `DialogHost` (the column sheet's
  table), `useBlocks` (the savable selection) and `CanvasTopbar` (the placement
  chip). Before the last four joined, selecting a node a hostile document
  refuses to read left the panel and tree standing and crashed the Designer in
  the format bar. Deliberately NOT through it: the Delete/Duplicate menu entries
  and shortcuts (`topMenubar`, `useSelectionOps`) and the insert target — a
  hostile node must stay deletable, and an op aimed at a ghost path is rejected
  by the op layer.

## Values read from a document (`src/wire/`)

- `wire/record.ts` — the test for a map (an object that is not `null` and not
  an array) on a value read from a document. Import from it before reading
  keys off such a value: `isRecord(value)` (true or false), `record(value)`
  (the map, else `undefined`), `readRecord(read, path)` (`record` of the value
  at `path`; `undefined` also when `read` throws). A site that answers a throw
  differently from a path that holds no map keeps its own `try`.

## Layer tree + breadcrumb

- `tree/model.ts` — pure layer-tree model: `buildTree(text)` → `TreeView`
  (a DOCUMENT walk mirroring the palette walk so node paths ==
  box-index/diagnostic paths; a table's `headerGroups` get leaf nodes
  ahead of its columns, the order the table draws them; a sub-template
  FRAME — a repeat's or a column's `cell:`, a repeat_flow's `item:` — is
  ONE `cell_frame` / `card_frame` row (`frameNode`) with its fields under
  it, because the canvas selects the frame and the panel edits it; it has
  no index, so it is never a reorder source, and `receiverFor` refuses
  `…cell.` so it is never a drop receiver either; hostile posture:
  never throws, degrades to
  null, depth/node budgets → `truncated`). A node carries `conditional`
  when its item authors a `visible:` binding — the tree never EVALUATES the
  predicate (that is the engine's answer, arriving as the preview), it only
  reports that one exists, which is what explains a COLLAPSED item whose row
  highlights nothing on canvas because it emits no placed box.
  `tree/nodeFields.ts` holds the pure field readers the node builders share
  (`pickLabel`/`labelLine`/`bindingKey` + `MAX_LABEL_CHARS`), split
  out for the line budget — nothing there walks or recurses. `labelLine` is
  what keeps a MULTI-LINE value readable in a `nowrap` row: the first line plus
  a ` ⏎…` marker, the marker appended after clipping against a budget that pays
  for both it and the ellipsis. The row and the breadcrumb share `nodeLabel`,
  so both surfaces get it from the one place. Its two neighbours split off
  what happens to a BUILT tree: `tree/reorder.ts` (what a drag decides —
  `RowRect`/`dropIndexFor`/`seqPosition`/`moveOpFor` + the `MoveItemOp`
  shape) and `tree/selection.ts` (where the selection sits and goes —
  `breadcrumbChain` over a segment-wise prefix match, plus
  `seqLength`/`enclosingNodePath`/`nextSelectionAfterRemove`).
  `tree/itemsPath.ts` reads a path's SPELLING for who owns an item list:
  `itemsOf`/`itemsOwner` (the `.items` list of an owner, and back),
  `itemPosition` (`{owner, parent, index}` of an item) and `ownerPathOf`.
  `itemsOwner` answers `null` for a path that is not an `.items` list,
  `itemPosition` and `ownerPathOf` for a path that is not an entry of one.
  Beside it,
  `tree/subTemplate.ts` — the ONE door for "does this path repeat per data
  element", asked by `canvas/dnd`'s `receiverFor`, `canvas/manipulate`,
  `canvas/reparent`, `insert/flowPlacement` and `panel/placementModel`.
  TWO named questions over one pattern: `insideSubTemplate` (the item at
  the path REPEATS) and `isOrInsideSubTemplate`, which adds a `repeat`'s or
  a `repeat_flow`'s FRAME — asked wherever the frame must answer the same
  as its inside, which is every owner question AND `manipulate`'s selection
  one, the only site where the widening is observable. A TABLE COLUMN is
  outside that distinction: `\.columns\[` matches a PREFIX, so a column and
  its `cell:` frame answer yes to both. The pattern matches a path's
  SPELLING, sound only while nothing else addressable is spelled `cell` /
  `item` / `columns[n]` (stated in the file; `palette/cellTarget.ts` has
  the exact segment-walk form, for a different question). Telling the two
  apart by whether the caller appended a separator is what had produced
  three spellings of one concept.
- `tree/labels.ts` — kind → localized chrome key; exports `SECTION_PREFIX`.
- `tree/kindIcons.ts` — `kindIcon(kind)` → the row's decorative type mark
  (real SVG, never text chars — a row's `textContent` is exactly its
  label). The three document sections are ONE FAMILY, not one mark:
  identical page outline, band drawn where that section actually prints
  (top / middle / bottom). Position carries it rather than a letter —
  the initial of "header" is only an H in one of the six shipped
  locales. An unknown `section:*` falls back to the body mark.
- `tree/bandGhosts.ts` (pure) — `missingBands(view)`: which section bands
  the document does NOT author, read off the BUILT tree, in `sections:`
  order. An unparseable tree and one with no sections at all both yield
  none — the second because `Sections.body` is required on the wire, so
  offering a header beside a missing body would author a document the
  engine refuses.
- `tree/BandPlaceholderRow.tsx` — the row for a band the document lacks:
  the band's own name and mark over a muted second line saying it has
  nothing in it (two lines because the pane narrows to 180px — the
  `data/ItemListRow` shape), pressing it runs `activateBand`. **CHROME,
  not a document node**: it never enters `TreeView.roots`, so it stays
  out of `visiblePaths`, the drag order, the breadcrumb chain and the
  count the drag hint is gated on — which is why it is its own component
  rather than a synthetic `TreeNode`.
- `tree/LayerTree.tsx` — the outline panel frame: the fixed whole-document
  document-root row (current exactly when `readSubject` is null — the panel's
  own predicate), the band placeholders in their positional slots
  (header above the sections, footer below — `sections:` order, so no
  ordering work), collapse state, incoming-selection reveal, truncation
  notice, and the gesture hint at the foot (rows only) — one line plus a
  `HelpHint` naming the drag's HORIZONTAL meaning and the Alt+↑/↓ chord.
  Cross-parent drag shipped with no entry point and a walkthrough found it
  by accident; no `tree.*` string had mentioned dragging at all.
  `useRowReorder` is called AFTER the reveal effect (that order is
  the contract).
- `tree/TreeRow.tsx` — one row, recursing: twisty, kind mark, label,
  click/right-click/Alt+↑↓/collapse keys; registers in the shared
  `rowRefs` map. The label WRAPS (`line-clamp-3` +
  `[overflow-wrap:anywhere]`), it does not ellipsize: a bound row's label is
  the item's own text with its binding inline, so one nowrap line cut the
  binding key — the part naming the field — off every such row at the 240px
  default. Three is measured, not picked (two left the longer keys cut
  mid-word); a sentence-length label stays clamped, since `MAX_LABEL_CHARS`
  bounds the string and nothing bounds the height. The row's parts are
  TOP-aligned with the mark in a one-line-high box: centring against the whole
  block puts the mark beside the second line of a three-line row, so the marks
  stop lining up down the tree.
- `tree/useRowReorder.ts` — the row-drag gesture (Alt+↑/↓ + the pointer
  drag, the latter over the shared `hooks/usePointerReorder.ts` machine with
  `rowDropAt` as its drop and `rowDropOps` as its resolve): the pointer drags
  over ALL visible rows, so a drop may leave the row's own parent; Alt+arrow
  stays inside it. ONE transactional batch, selection travels, the machine's
  `consumeClick` swallows the click a finished drag leaves;
  `marksFor(node)` = the per-row drop-indicator derivation.
- `tree/rowDrag.ts` — what a row drag IS while it runs: `RowDragKey`
  (the carried row) and `ActiveRowDrag` (it plus the resolved `RowSlot`),
  `applyDrop` (the batch + the travelling selection), `visibleRows`/`siblingEnd` read off the
  `rowRefs` map at the moment they are needed (never captured at render
  time), `acceptsFor` (the destination predicate handed to the drop
  model, so an indicator can only point at a legal drop), `rowDropOps`
  (same-parent = one `moveItem`; cross-parent = the shared
  `canvas/reparent` batch through `treeReparentOps`, which `acceptsFor`
  calls too so indicator and release agree; a row landing DIRECTLY in a band
  gets the insert rule's point — `bandInsertY` off the document's margin box
  — unless it comes from a band or the absolute body with `x`/`y` already
  set, since the tree has no drop point and a band child without a
  margin-box position sits at the top of the page), and the pure
  `rowDragMarks` the hook's
  `marksFor` delegates to.
- `tree/rowDrop.ts` — where a row drag LANDS: `visiblePaths` (what the
  tree shows, in its own order), `ROW_INDENT_PX` (12, `TreeRow`'s
  `pl-3` — the unit the horizontal position is read in), and
  `rowDropAt`. The vertical position picks the GAP; the horizontal one
  picks which of that gap's meanings was intended, walking the ancestor
  chain out of the PATHS (so no depth bookkeeping travels with the
  rows). The DEEPEST reading is "inside the row above" when that row can
  receive items and shows no children (empty or collapsed) — the tree's
  only way to fill a container the canvas can drop into — else "after it
  among its siblings"; never shallower than the row after the gap, and
  every candidate is filtered through the caller's `accepts`.
- `tree/Breadcrumb.tsx` — the ancestor chain above the canvas;
  constant-height bar.

## Sidebar

- `sidebar/Sidebar.tsx` — the generic tab frame (roving tabindex, arrow
  cycle, stranded-id clamp) + a `trailing` slot (`SidePane` puts the
  collapse toggle there).
- `sidebar/width.ts` — `clampSidebarWidth` + bounds (hostile-safe;
  exported for host persistence). The left pane is resizable
  (`ui/ResizeHandle` separator) + collapsible to a narrow rail;
  pane width is Designer-local state, never in the template.

## The composition root

- `index.ts` — the package barrel: `Designer`, the editor session and the
  version marker directly; everything else through one re-export per AREA
  under `exports/` — `canvas.ts` (canvas + preview + the engine transport
  seam), `panels.ts` (property/diagnostics/palette panels, page setup, the
  outline trio), `document.ts` (the content models a host persists or feeds
  in: definitions edits, image import, blocks, sample data + variants,
  text), `chrome.ts` (menubar, i18n, theme tokens, shortcuts, `ui/`
  primitives), `registry.ts` (the hook-registry seams + tutorial). `Op` +
  the size-cap helpers are re-exported from designer-core here.
- `Designer.tsx` — the composition root, PURE assembly:
  `useDesignerWiring(props)` + the render tree, under the
  `SectionOpenProvider` (which collapsible panel sections are open — held at
  the root because the panel's tabs and selection branches remount below it;
  `panel/sectionOpenState.tsx`). Re-exports
  `contentWidthPt`/`contentHeightPt`/`isEditableTarget`/
  `DesignerProps`.
- `wiring.ts` — `useDesignerWiring`, the composer: ONE call per wiring
  concern into `hooks/`, in the order the concerns feed each other — this
  file owns the hook-call ORDER. Head (`useDocumentCore`) and tail
  (`useCanvasWiring`) are contiguous runs of that sequence lifted into one
  call each; the middle (edit surfaces) plus shared derivations stay here.
  Children take named BUNDLES (`host`, `dialogs`, the hooks' result
  objects), nothing spread flat.
- `wiringTypes.ts` — `DesignerWiring`, the composer's result type.
- `hostConfig.ts` — `HostConfig` + `hostConfigOf(props, locale)`: the
  RESOLVED host configuration, built once so a default cannot fork. The
  raw untrusted `hostMenuEntries` deliberately stays OUT (validated in
  `shell/topMenubar.ts`).
- `props.ts` — `DesignerProps`: the whole host-injection surface in one
  file (seeds, definitions, change/save callbacks, theme seam (`colorScheme`
  — the component never reads the OS preference), capabilities, image
  codec/budgets, template-size cap, menu actions, blocks, tutorial store,
  copilot).

### Shell (`src/shell/` — the render tree, presentational only)

NONE of the shell children holds `useState`/`useEffect` — all state/effects
stay in `hooks/`, so the render tree can be re-cut without reordering an
effect. Convention, not a gate: keep
`grep -rn "useState\|useEffect" gui/designer/src/shell/` at zero. Props are
REQUIRED-only (no `?:`/defaults) so the split added no new branch legs.

- `shell/TopChrome.tsx` — the top stack: `Titlebar` + `Menubar` + tutorial
  strip + `SlimToolbar`. The strip is muted PROSE plus an outlined opener
  (never `primary` — the work surface's one sanctioned filled control is the
  canvas empty-state CTA, and a first-run invite is not it), reusing
  `menu.help.tutorial` so the HIG pair with `tutorial.title` holds on both
  surfaces. It rendered the whole sentence as `text-accent underline`, and an
  accent-wearing AREA reads as a fill in peripheral vision: at a blurred glance
  the invite outranked the document.
- `shell/topMenubar.ts` — `useMenubarColumns`: the `validateHostEntries`
  memo over the UNTRUSTED host entries, `buildMenubar`, `openExportReview`.
  Every item dispatches an existing op or host callback (AI parity).
- `shell/SlimToolbar.tsx` — the slim `role=toolbar` row: undo/redo,
  `ViewControls`, `FormatToolbar`, `AlignToolbar`, copilot, notice pills.
  Every CONTROL cluster after the first owns its LEADING `ui/Sep` rule, so a
  cluster that renders nothing takes its rule with it and two rules can never
  be adjacent (gdoc-parity grouping). The trailing notice pills are outside
  that rule on purpose — alerts, not a control group.
- `shell/ViewControls.tsx` — the view cluster: grid step + its `HelpHint`, the
  sample-variant switch (>1 variant), zoom, and the capacity readout (host
  codec + an image item). Split out of `SlimToolbar` for the line budget and
  because the bar is an assembly of clusters; each conditional group carries
  its own leading rule.
- `shell/SidePane.tsx` — the left pane: collapsed rail ⇄ `Sidebar` tabs
  (layers always; data iff EFFECTIVE definitions) + `ResizeHandle`.
- `shell/CanvasArea.tsx` — the center column: `CanvasTopbar`, `PageRail`
  (≥2 pages), scrolling `DesignerCanvas`, preview-error alert, the
  empty-state card (`shell/CanvasEmptyState.tsx`, which reads
  `hasNoBodyItems` itself and carries the `actionConvention` primary
  exception); memoizes `canvasManipulate` over destructured editor locals.
- `shell/CanvasTopbar.tsx` — breadcrumb + the placement chip (`canvas.place.*`
  keys in an `<output>`; a refused drag's reason until the next selection)
  + edit/pdf/image notices (the edit one is `hooks/useEditNotice`) + the
  over-cap raise button. Renders CATALOG keys only, never document content.
- `shell/canvasManipulate.ts` — the overlay's manipulation wiring as a
  pure factory: every drop that changes an item's PATH (a same-parent
  reorder, a cross-parent move) and every move/resize/nudge is ONE
  `applyAll` batch = one undo step, with the selection travelling to
  wherever the item landed; a refused drag sets the chip state.
- `shell/EditorBody.tsx` — the main grid + fullscreen switch (pane ·
  canvas · panel, or `FullscreenView` full-width).
- `shell/PanelColumn.tsx` — the right column: `PropertyPanel` over the
  `placementGeometry` memo (last-good boxes, tagged `fresh` only when the
  shown render matches the live document).
- `shell/FullscreenView.tsx` — the `DocumentSettingsPage`/`DataEditorView`
  branch (either takes the whole editor area), under the `editNotice` strip
  while there is one (the view covers the canvas topbar); wires
  `useDefsRestructure` into the data-item editor (its `rename` / `remove`, and
  its `undo` as the data-item editor's undo — enabled while the editor's
  `undoEffect` says the newest step is a definitions one, described by
  `data/undoHint`). Its `editDefinition` hands the data-item editor the
  refusal of `defs.editDefinition` as it is (`DefsEditRefusal | null`) and
  names an alias in the strip.
- `shell/DialogHost.tsx` — every modal/overlay/popup, open-flag driven
  (shortcuts/glossary, `PdfPreviewModal`, the `Offcanvas` column sheet).
  The preview's `pageLabel` comes from `usePdfAction`, snapshotted WITH the
  bytes: a focus trap holds FOCUS, not the window-level keydown listener,
  so ⌘Z reaches the document while the modal is open and a live read would
  relabel the bytes with a page they were not rendered at.
- `shell/InsertDialogs.tsx` — the insert scaffolds' dialogs (iterable,
  field, paste, container picker).
- `shell/TutorialSurfaces.tsx` — `TutorialDialog` + `CoachOverlay`.
- `shell/BlockSurfaces.tsx` — block save/manage dialogs + the right-click
  `ui/ContextMenu.tsx` and the border popover it can open. A shell: it
  turns each row KIND into its chrome label and its action, nothing more.
  Every row is an ACCELERATOR — duplicate/delete also ship as Edit-menu
  rows and window shortcuts, wrap on the placement tab, border on the
  format toolbar, save-as-block in the Insert menu.
- `shell/contextMenuRows.ts` — pure: WHICH rows apply to one path, in
  menu order (`duplicate`/`delete` on a sequence entry, `wrap` when
  `isWrappable(path, node)`, `border` via `borderableView`, `saveBlock` when the
  host armed blocks). A row that does not apply is ABSENT, never
  disabled. The save-block row CARRIES its snippet, captured while the
  model has it narrowed. `readNodeAt` degrades a throwing read to
  `undefined`; `borderableView` is the ONE border rule, shared with the
  popover so the row and what it opens cannot disagree.
- `shell/BorderPopover.tsx` — the third host of the shared
  `panel/BorderEditor` (after the decoration tab and
  `toolbar/BorderControl`), over `ui/AnchoredSurface`. Re-derives its
  target every render and renders nothing once it is gone — an undo
  while it is open must not feed the editor a ghost path.
- `shell/ReviewSurfaces.tsx` — `SaveReviewModal` (save/export), the
  copilot dialog + its review modal (confirm re-checks `text === baseline`).

## Wiring hooks (`src/hooks/` — one concern per file)

A LEAF concern hook never imports a sibling: every cross-concern value
threads through the composer. The only sibling-importing hooks are the four
SUB-COMPOSERS, which exist to hold a call ORDER: `usePreviewSession`
(zoom → preview → auto-fit), `useDocumentCore`, `useCanvasWiring`,
`useInsertActions` (the four scaffold hooks). `usePopover.ts` and
`usePointerReorder.ts` are generic UI primitives. Hooks taking several
editor operations take the whole `editor: EditorController` and destructure ONCE at the top — memo dep
lists name the destructured stable fields, never `editor` itself.

- `hooks/geometry.ts` — shared page-geometry vocabulary (NON-hook):
  `PageHit`, `contentWidthPt`/`contentHeightPt` (the size of
  `canvas/marginGuide`'s `marginBox` over the pixel-derived page size;
  callers floor). (Which band an insert target is: `insert/flowPlacement`'s
  `insertTargetBand`.)
- `hooks/useDocumentCore.ts` — the head: transport + i18n handles,
  `useTemplateCap`, `useEditor` (a `DocumentEditor` whose history carries
  the definitions edit list as its companion, seeded once from
  `sanitizeDefsEdits`), `useSampleData`, `useDefsStepSamples`,
  `useDefinitionsOwnership`, `usePreviewSession` (at base
  `ACTUAL_SIZE_SCALE`), theme style memo.
- `hooks/useCanvasWiring.ts` — the tail: `usePageNav`, `usePaletteDrag`,
  `useImageImport`, `useInlineEdit`, `useHostNotify`, `usePdfAction`,
  `useDocDerived`.
- `hooks/useChromeDialogs.ts` — Designer-local dialog flags (column sheet,
  shortcuts/glossary).
- `hooks/useSampleData.ts` — sample-data ownership: props are the INITIAL
  seed, the editor owns after mount; `commitSet` is the ONE mutation path;
  Workshop mode = no engineer definitions + editable sample → `stub` inferred
  from non-empty params.
- `hooks/useDefinitionsOwnership.ts` — definitions ownership: base
  (engineer file | workshop stub | minimal doc) + the data-item editor's
  coalesced op list — the editor history's COMPANION, so it has no undo of
  its own — re-applied over it each render (the live list, read through
  `readCompanion`, capped at `MAX_DEFS_EDITS` — `editDefinition` lands each
  edit as one companion-only step, or returns why not: `edit_cap`, or
  `aliased` after a trial on a copy, `data/scratch`; `edits` / `base` exposed
  for planning); `effectiveDefinitions`
  feeds palette/editor, `definitionsForEngine` feeds preview/validate (a
  pristine stub never reaches the engine); reports text + ops with a
  dedup ref seeded to the base. Also derives `paletteGroups`.
- `hooks/useDefsRestructure.ts` — rename / delete as ONE action: the
  template batch and the new edit list land as ONE `applyAll` step carrying
  the plan's `DefsEffect`, then every sample variant (`handleVariantCommit`,
  which also clears the sample undo ring — its entries hold the old key; a
  `sampleReadOnly` host's samples are left alone); `undo` is the data-item
  editor's undo — the editor's own undo, taken only when the newest step is
  a definitions one (after a rename it returns the node's old keys path, so
  the editor keeps it selected; `false` otherwise). A refusal because of a YAML
  alias also goes to `refuseAliased`.
- `hooks/useDefsStepSamples.ts` — the sample half of an undo / redo that
  crosses a definitions step, from ANY control (toolbar, ⌘Z, the data-item
  editor): subscribes to the editor and re-applies the step's effect to the
  live sample set backward or forward (`samplesAcross`). Mounted with the
  document, since the toolbar undo runs while the data-item editor is
  closed.
- `hooks/useZoom.ts` + `hooks/useAutoFit.ts` — zoom is Designer-local UI
  state, never in the template: `renderScale` + instant `cssFactor`,
  ⌘/Ctrl+wheel via a non-passive native listener through a callback ref;
  auto-fit measures the last-good page on demand, one-shot initial fit.
- `hooks/usePreviewSession.ts` — composes zoom → DRAFT → preview →
  auto-fit; returns `renderedScale` (DEVICE px per pt — what `useAutoFit`
  divides a page's device-pixel width by)/`pixelRatio`/`cssScale` (the
  CSS px per pt the canvas lays out in)/`cssFactor`/`fresh`/`pages`
  (last-good, never blanked)/`boxes`/`setDraftOps`. `fresh` means the
  render is of the live COMMITTED document, so a draft render is never
  fresh — that is what keeps a geometry-derived action (today the
  placement pin) from authoring numbers measured off text nobody
  committed. Takes the session `maxBytes`: a draft re-parses the
  committed text, and under a different bound a legally oversized
  document would stop previewing the moment it was edited.
- `hooks/useDraftPreview.ts` — the draft state: the ops of an edit the
  document has not accepted, and the template string they produce
  (`preview/draftTemplate`). An edit that cannot be derived, or that
  reproduces the committed text exactly, is NO draft — the loop then
  renders the committed text and the session stays fresh. **Publishing
  is debounced, withdrawing is not**: a derivation costs a full re-parse
  (~55ms on the largest bundled example, ~32ms of it the parse), so
  running one per keystroke would block the main thread on exactly the
  documents worth editing — and every derivation but the last is thrown
  away by the render debounce anyway. An edit that has ENDED must stop
  rendering at once, so a withdrawal skips the timer. Because the ops
  have already settled by the time they reach the loop,
  `usePreviewSession` asks for the draft render with no further debounce.
  **Not the app's "draft"**: `designer-app/src/persistence` uses that word
  for the unsaved DOCUMENT it persists between sessions (reached through
  `onChange`, which carries the committed `editor.text`). This one never
  leaves the render loop.
- `hooks/useTemplateCap.ts` — the session's template-size cap: seeded
  `max(persisted cap, source byte size)`, raised via the image headroom
  prompt.
- `hooks/useAdvisories.ts` — the GUI's own advisories (drawn-text
  collisions; model in
  [gui-designer-panel.md](gui-designer-panel.md) § Diagnostics), memoized
  over the LAST-GOOD inspect and gated on `inspect.text_metrics`.
- `hooks/useDocDerived.ts` — shared read-only indexes memoized on the
  text: `treeView` (nullable), `styleUsage`, `formatUsage`, `styleFloor`
  — plus the two ENGINE answers, `formats` (the format catalog) and
  `localeFacts` (what the document's `defaults.locale` pick DOES). Takes
  ONE input bundle. The two engine answers share the catalog KEY, because
  `defaults.locale` and `defaults.currency` both live in the slice it
  names. `localeTag` is the document's `defaults.locale` VERBATIM — nothing
  substitutes it, since swapping a regional English for `en-US` made the
  panel explain a document the engine refuses — and `currencyKey` carries
  the currency inputs the amount depends on, narrower than the catalog key
  so a font-size commit blanks nothing. `localePacks` is the host's pack
  source (`hooks/useLocaleFacts.ts` — one call per (tag, slice), a bounded
  memory keyed by a tag that is user input, and an answer shown only while
  it still describes the tag AND the currency on screen). `formatUsage` also takes
  the palette groups (`defs.paletteGroups`, passed through from
  `useCanvasWiring`), because only the DEFINITIONS can say which bindings
  are dated and therefore which `format:` values reach the registry at
  all. That one is not a pure
  derivation (it is an engine answer, so `null` until it arrives and
  permanently on a transport that cannot answer) but lives here because
  it is keyed on the document and consumed by the same surfaces.
- `hooks/useFormatCatalog.ts` — asks the engine for the catalog, keyed on
  the document SLICE it depends on (`formats/catalogKey.ts` — the
  `formats:` and `defaults:` blocks, textually, so a body keystroke costs
  no engine call and a document that does not parse still produces a
  key). Keeps the last good catalog when a later ask fails, drops an
  answer that arrives after the key moved on, and probes against the LIVE
  text through a ref rather than the text the callback closed over.
  A transport with no `formatCatalog` simply leaves it `null` — a
  capability gate by PRESENCE, never a version sniff. `atCurrency(code)` asks
  for the catalog of a COPY of the document whose `defaults.currency` is
  `code` (`formats/currencyCopy.ts`, via the op layer), so a data item with
  its own currency is sampled in it; answers kept per code (≤
  `CURRENCY_CATALOGS_KEPT`), dropped when the key or the transport moves;
  `null` when nothing can answer.
- `hooks/useHostNotify.ts` — report `text` through `onChange` after every
  edit that CHANGES it (handler in a ref).
- `hooks/useMultiSelect.ts` — canvas multi-select + align/distribute: the
  gestures that grow the set (a Shift-click/Shift-sweep with no primary is a
  plain selection), `selectClearing`/`deselectClearing` (every PLAIN selection
  surface uses them — canvas, layer tree, field palette, breadcrumb), and
  `doAlign`/`doDistribute` = ONE `applyAll` over the primary's page. Owns
  `refused` (the placement chip's drag-refusal state).
- `hooks/useMultiSet.ts` — the set itself, held BESIDE the primary it was
  built next to: empty (and dropped during render) the moment the selection is
  another node, none, or a node that no longer reads — whatever route changed
  it (diagnostic jump, insert auto-select, undo restoring a selection) — and
  dropped on an edit that shifts sequence paths (`insertItem`/`removeItem`/
  `moveItem`/`duplicateItem`) or on undo/redo, via `editor.subscribe`. A value
  edit (an align) keeps it.
- `hooks/usePaletteDrag.ts` — palette drag-to-bind/scaffold: `useDrag`
  machine, live-rect hit test (`pageHitAt`), `planPaletteDrop` →
  `insertIndicator`, drop = ONE `insertItem` at the plan's path + select.
- `hooks/useImageImport.ts` — menu entry, canvas file drop, clipboard
  paste, panel replace and the panel's switch of a bound image to fixed
  (`onFixImageSource`) route ONE pipeline: size gate →
  `insertItem` (through `placeForTarget`; `ImageImportContext` carries
  `read` for it) or one `applyAll` batch (a `src` replacement; with
  `dropData`, the binding removed in the same batch);
  notices ride the topbar `<output>`; `applyRaisedCap`; returns
  `hasImageItem`/`nextCap`. The React wiring only — what the import DOES
  is `hooks/imageImportRun.ts` (`runImageImport` over an explicit
  `ImageImportContext`: the pre-op cap gate, then the op; `textBytes` is
  the RENDER-time size, deliberately not an accessor — plus
  `restoreImageSource`, the same gate over a `src` the panel remembers
  dropping, counted in UTF-8 bytes since a bundled path may be non-ASCII,
  and `dropInsertTarget`, where a canvas file drop lands).
- `hooks/useCanvasImageDrop.ts` — the canvas file-drop route into that
  pipeline (`onCanvasDragOver`/`onCanvasDrop`: no codec → inert, only the
  first file, the planned flow slot under the pointer).
- `hooks/usePasteImage.ts` — the window-level `paste` route into that same
  pipeline, and the guard ORDER that makes it safe: no codec → inert; an
  editable target → the platform's own paste keeps the event; a paste
  carrying no file → NOT consumed (`preventDefault` fires only once a file
  is in hand, so the insert menu's clipboard-TEXT import and every
  ordinary text paste are untouched).
- `hooks/useInsertActions.ts` — plain element insert (band-placed only
  when the target is a band directly — `insert/targetPlacement`'s
  `placeForTarget`), the
  insert-menu gates (`insertGroups` — a capability-less row is ABSENT
  rather than broken; `canDeclare`), and the four scaffold hooks over one
  shared `InsertContext`. Every scaffold selects the new item on success,
  leaves no orphan params on refusal.
- `hooks/insertContext.ts` — `InsertContext` (type only; carries the
  last-good `previewRef` a band insert measures from; one object
  argument per scaffold hook).
- `hooks/useContainerInsert.ts` — the container picker (placeholder slot
  replaced in place as ONE `applyAll`; an append into a band directly is
  band-placed through `placeForTarget`).
- `hooks/useIterableInsert.ts` — the iterable dialog (params rows first,
  typed refusal, then ONE `insertItem`, params committed only after
  success).
- `hooks/useFieldInsert.ts` — the create-data-field modal (workshop mode;
  the new bound text goes through `placeForTarget`).
- `hooks/usePasteInsert.ts` — the paste import (scaffold + verbatim
  params rows + ONE table insert).
- `hooks/useBlocks.ts` — reusable-block library: `blocks` prop is the
  host-owned app-global list; pure `insert/blockModel`; `insertBlock` is
  a plain `insertItem` (AI parity) batched with the fresh ids the copy
  takes (`ids/copyIds`), band-placed only when the target is a
  band directly (`placeForTarget`), refused when the block's node
  does not fit the resolved target's owner, or when that owner refuses
  something the block carries (`typeFitsOwner` / `insert/blockRefusal`'s
  `blockRefusedOwner` × `insertTargetOwner`) — the second refusal is of the
  WHOLE block, wider than the engine's per-item skip.
- `hooks/useSelectionOps.ts` — `deleteAt`/`duplicateAt` (PATH-scoped: the
  right-click menu acts on the path it was opened at, never on whatever
  the selection has become), `deleteSelected`/`duplicateSelected` as the
  selection-scoped wrappers the keyboard and the Edit menu use, plus
  `wrapSelected` and the context-menu anchor. A duplicate is ONE batch from
  `ids/copyIds`' `duplicateOps` — the `duplicateItem` plus the copy's fresh
  ids — so a duplicate never leaves two nodes answering to one anchor; a copy
  it cannot rename whole (over `MAX_BATCH_OPS`, or a subtree it cannot read
  whole) authors nothing and says why through the `refuseCopy` it is given
  (`hooks/useEditNotice.ts`). A delete selects the surviving neighbour. A table's header group is removed through
  `panel/tableSettingsOps`' `removeHeaderGroupOp`, so the last one takes the
  `headerGroups` key with it — the same file the group form's button leaves.
- `hooks/useDiagnosticFix.ts` — a diagnostics quick-fix's op batch as one
  `applyAll`, so one undo step.
- `hooks/useEditNotice.ts` — why the last edit did not happen, as a catalog key
  (`editNotice`) the canvas topbar shows — or, while a fullscreen view covers
  it, `FullscreenView` — until the next committed edit. `refuseCopy` sets it for
  a duplicate (`useSelectionOps`) and a block insert (`useBlocks`); the hook
  also hears EVERY refused edit from the editor's `subscribeRefused` and shows
  one sentence for the code `aliased`, so no call site reports an alias itself,
  except an edit tried on a copy first (`refuseAliased`, called by
  `useDefsRestructure`, and by `FullscreenView` for `editDefinition`). The
  sentence is `editor/editRefusal`'s. `shell/refusedForms.test.tsx` drives
  the Designer through the forms that keep their draft after a refused edit.
- `hooks/useSelectionShortcuts.ts` — the window keydown effect over pure
  `shortcuts.ts`, guarded by `isEditableTarget` (exported here, and
  re-exported from `Designer.tsx`). Escape's deselect also stands down for a
  target inside `[role="dialog"]` — the dialog's own dismissal (a confirm over
  the column sheet would otherwise close the sheet with it); the other
  shortcuts still reach a dialog.
- `hooks/useInlineEdit.ts` — double-click a static-text box → an editor over
  its content rect (same chip context as the panel); WHICH editor is
  `panel/spanConversion.flowSeed`: the FLOW surface (`text/SpansFlowEditor`) for
  a `spans:` item, and for a plain static text on an engine that renders spans
  (`text.spans`, plus `style.writingMode.surfaces` for a vertical block); the
  plain `TextEditor` otherwise. A commit is ONE `applyAll` — `commitOps` from the
  plain editor, `text/flowCommit.flowCommitOps` from the flow surface (which
  keeps a plain item `text:` until something is marked). A refused batch keeps
  the surface open.
- `hooks/useSaveFlow.ts` — validate-before-save fail-closed: fresh
  `transport.validate` at save time (errors block, a throw blocks); Save
  AND Export first open the save/export review pane; `baselineText` =
  the opened-document baseline.
- `hooks/useCopilot.ts` — the AI-copilot run (see § AI copilot).
- `hooks/useTutorialWiring.ts` — the tutorial reads/replaces the document
  through the SAME surfaces user actions use; owns the host adapter, the
  coach `currentStep`, the four `observe` effects, and `uiEvent` (the
  closed set of no-byte UI moments).
- `hooks/useDocViews.ts` — the two fullscreen views + their mutual
  exclusion (opening clears selection; later selection closes; Escape via
  live open refs); `docFocus` scroll-to-origin jump; renders
  `DataEditorView` over effective definitions + active params. TWO data
  entry points, not one widened: `openDataView()` (menu / tab gear —
  clears `dataFocus`, so it always lands on the no-selection surface) and
  `openDataField(target)` (a palette row's gear), whose `dataFocus`
  becomes the view's `initialSelection`.
- `hooks/useContainerMarks.ts` — selection + hovered-card highlight →
  `BoxOverlay` `containerMarks` with `containerKindLabel` chips.
- `hooks/useLinkHints.ts` — one `LinkHint {url, description}` per LINKED
  placement, for the canvas's destination chip and the accessible description
  its box carries. Driven by the ENGINE's `linked` flag rather than by the
  document, so a link the engine dropped (refused scheme, over the cap) gets no
  hint — a hint there would explain a badge that is not drawn. `undefined` for a
  document with no links, so the canvas prop stays ABSENT, which is where a host
  on an older engine lands. Called in `shell/CanvasArea`, NOT in `wiring.ts`
  beside `useContainerMarks`: unlike the marks it has exactly one consumer, so
  hoisting it would thread it through four components to reach one.
- `hooks/usePdfAction.ts` — render the real PDF via the engine; gated on
  transport `renderPdf` + host `onDownloadPdf` + the `wasm.render.pdf`
  capability (never a version sniff).
- `hooks/usePageNav.ts` — the page-nav rail (live-rect
  `mostVisiblePageIndex`, thumbnail jump).
- `hooks/useEditorPrefs.ts` — grid-step + pane width/collapsed prefs
  (normalized/clamped; never written into the template).

## Names (`src/ids/` — the `id:` namespace)

Pure, framework-free. The node NAMES an anchor points at — every item type, a
table column and the three sub-template frames carry an `id`; exactly two
spellings name one (an ellipse's `anchor`, a line endpoint's `item`).
Uniqueness is a DESIGNER rule (the engine has none): every write the
Designer UI makes that could leave two nodes sharing an id — the name field,
⌘D, a saved-block insert, picking an unnamed anchor target — goes through
here. Copilot replies are raw ops (`duplicateItem` keeps the copy's ids; only its
YAML anchors are renamed) that the user reviews before applying.

- `ids/walk.ts` — the bounded walk (own-property reads, the layer tree's
  descent and depth cap, `MAX_ID_WALK_NODES` budget → `truncated`) yielding
  HOLDERS and REFS; their types (and the walk's running state) live in
  `ids/holders.ts`, re-exported here. A holder is path, id, kind, the tree's
  label, `repeated` (inside a repeat cell / column cell / repeat_flow card at
  any depth), the bound `dataKey`, `foreign` (an `id:` that is not a string)
  and `owner` (the region holding the item DIRECTLY — `flow` / `absolute`
  body, `band` — else `null`); a ref is path + keys + id.
- `ids/idIndex.ts` — `buildIdIndex(read)` over the three sections (read from
  the document, never the box index; an unreadable document is `truncated`)
  and `subtreeIndex(value, at)` (a copy's namespace; a `…columns[n]` root is
  walked as a column). `takenNames(index)` = every holder id ∪ every reference
  id — the ONE taken set a minted name is checked against.
- `ids/idEdit.ts` — `idEdit(index, path, current, raw)`: trimmed; equal →
  no ops; empty → `removeKey` (`clears`); refusals `too_long`
  (`MAX_ID_CHARS` = the data-item name cap) / `control` / `truncated` /
  `duplicate` (with the holder) / `too_many` (`MAX_BATCH_OPS`); a rename
  carries the refs only when this node is the old id's SOLE holder
  (`followers`, counted in distinct referring items); a partial index refuses
  every write, a clear included (it would count no anchors and skip the
  confirm). `freshName` (`x` → `x_2`, `x_2` → `x_3`), the stem cut so a
  minted name stays within `MAX_ID_CHARS`. `isIdText` is the per-string half
  of the rule (non-empty, no control characters, within `MAX_ID_CHARS`),
  shared with the line endpoint's `item`.
- `ids/anchorTargets.ts` — what an anchor picker offers:
  `anchorCandidates(index, selfPath)` = the holders minus self, `page_break`,
  columns, the three frames, typeless entries, anything `repeated`, a
  `repeat`/`repeat_flow` whose `owner` is not `flow` and a `page_number` whose
  `owner` is not `band` (the engine skips both there), anything itself
  anchored (a ref's path), ids `isIdText` refuses and `foreign` ids (picking
  would overwrite one); an id two holders
  share once (the first); a truncated index offers only named holders.
  `pickTarget(holder, index)` → `{id, ops}`: a named holder's id with no ops,
  else a minted name (`mintBase`: the data key with dots → `_` when plain
  ASCII `[A-Za-z0-9_-]` within `MAX_ID_CHARS`, else `<type>_1`) through
  `freshName` over `takenNames`, written by one `setScalar`.
- `ids/copyIds.ts` — `copyIdOps(value, at, index)`: each copied id takes
  `freshName` over the whole namespace, refs INSIDE the copy that named a
  copied id follow it, refs outside are untouched; the taken set is
  `takenNames` (an orphan anchor's name is never minted). A partial DOCUMENT namespace removes the copy's ids instead (the
  copy's own walk is whole, so every one of them); a copy that cannot be
  walked whole is refused (`unreadable`), as is one over the batch cap
  (`too_many`) — `CopyIds`. `duplicateOps(read, parent, index)` = ⌘D's whole
  batch, refusing an original the materialization cap cannot read.

## Hook registry (`src/registry/` — host-composition surface)

Integrator doc: [designer-hooks.md](../designer-hooks.md). The
subscriber-style extension surface (`ShojikuGui.hook('init:presets', …)`)
— a HOST composes collected contributions into the existing
services/props; nothing in the component reads the singleton.

- `registry/registry.ts` — `HookRegistry` over a CLOSED `EventTable` (real
  `Map`; unknown names throw): notifications fan out in registration
  order (per-subscriber error isolation); provider events hold a SINGLE
  slot (second registration throws; call errors propagate — fail-closed);
  per-event deprecation metadata, warn-once.
- `registry/events.ts` — `HOOK_EVENTS`, the append-only v1 table (pinned
  literally by its test): notifications `init:fonts`/`init:presets`;
  providers `load:template`/`save:template`/`list:projects`/
  `load:project`/`save:definitions`/`suggest:ops`.
- `registry/copilot.ts` — the AI-copilot seam: `CopilotRequest`/
  `CopilotReply`/`CopilotProvider`, `COPILOT_INSTRUCTIONS` (drift-guarded
  against the op set), `sanitizeCopilotOps` (fail-closed shallow narrow
  of the untrusted reply; op-name allowlist is load-bearing — deep
  validation stays with the scratch-editor dry-run).
- `registry/fonts.ts` — `FontSource`/`InstalledFont`/`collectFontSources`
  (ctx closed after emit) + `chainFontSources` (first-fulfilled-wins).
- `registry/presets.ts` — `PresetContribution` + `collectPresets`:
  defense-in-depth over integrator code (id charset re-guard, first-wins
  duplicates — the host seeds bundled entries BEFORE the event fires,
  thumbnail scheme guard incl. control-char strip; invalid contributions
  dropped + reported, never a boot crash).
- `registry/persistence.ts` — the provider seam types
  (`TemplateStore`/`ProjectSource`/`DefinitionsStore`/…) — the
  interfaces' operation names ARE the provider events.
- `registry/singleton.ts` — `ShojikuGui`, the module-level instance
  integrator packages register into at import time.

## AI copilot (`src/copilot/`)

- `copilot/CopilotDialog.tsx` — the prompt modal over `ui/Modal` (chrome
  error KEYS only; ⌘/Ctrl+Enter `isComposing`-guarded).
- Designer wiring: `copilot?: CopilotProvider` prop (absent = hidden).
  Run = package request (prompt + `COPILOT_INSTRUCTIONS` + text +
  effective definitions + selection + params) → provider →
  `sanitizeCopilotOps` → dry-run on a SCRATCH `Editor` at the session cap
  (over-cap refused; a result after the dialog closed DROPPED by an epoch
  guard) → proposal opens `SaveReviewModal` mode `copilot`; confirm
  re-checks `text === baseline` (refuses stale), no-change applies
  nothing, else ONE live `applyAll` (one undo step, AI parity). Tests:
  `copilot/copilotFlow.test.tsx`.

## Keyboard

- `shortcuts.ts` — pure `shortcutAction`: the window key-chord → intent
  table (undo/redo/delete/duplicate/deselect); guards stay in Designer.

## Test substrate

- **Sibling-test convention**: every logic-bearing module carries a
  same-named `.test.ts(x)`; a module with no separate public surface
  (opTarget-style internals: `toolbar/cascade`, `sample/genWalk`/
  `genConstraints`) is pinned through its owning surface's test, which
  says so in its header. Composed-Designer FEATURE suites live next to
  their wiring hook (`hooks/use*.test.tsx` — sample data, palette drag,
  iterable/paste/image/field/container inserts, doc views, tutorial,
  page nav, blocks, pdf); `Designer.test.tsx` keeps the core suite
  (mount, menubar, editing, save/export review, canvas manipulation).
- `src/testkit/` — the shared substrate those suites import:
  `fixtures.ts` (tiny sources + fake render outcomes), `harness.tsx`
  (`draw` mount over a mock transport + menubar/data-editor helpers — its
  `pickMenu` matches a menu row as `^<item>…?$`, so a call site names the bare
  action while the shipped label carries the HIG ellipsis) and `sourceWalk.ts`
  (the ONE walker behind every convention gate: `sourceFiles`/`codeLines`/
  `nearestOpenTag`/`hits` over both packages' sources — its nearest-tag helper
  reads a generic type argument as a tag, so a rule that must exempt a module
  exempts it BY PATH). `engineWire.ts` reads the engine's template STRUCTS
  off disk (`itemVariants`/`structBody`/`templateSources`) for the drift guards
  that compare a designer copy with the wire (`ids/idWire`). `itemTypes.ts` is the 15 wire item
  types as a literal for jsdom suites, which cannot read the engine source;
  `ids/idWire.test.ts` asserts it equals the `Item` enum. `styleKeyNames.ts` is
  the 24 style keys known so far as a literal, and `known(keys)` drops the others,
  so a test over a catalog list fails for a key that is gone and not for a new
  one. `typesetting.ts` has the six typesetting keys, which of them get a row on an item and the
  values such a row lists. `entryTable/` is the entry table: what each
  typed entry and each ▲▼ click leaves in the document, for every number and
  length key with a field. `expected/<area>.txt` is the result, one line a
  field, compared by `src/entryTable/<area>.test.ts` and written again by
  `make gui:entry-table` (never by hand). A row is an `Entry` of `entry.ts`, in
  the `<area>Entries.ts` of its area: a document, what is selected in it and the
  field's English name, no production function.
  `tableRowPlaces.ts` makes one for each of a table's rows, a column and a heading group from a key and a field's name. `screens.tsx` opens the five
  screens the fields are on over a real editor, and is the one place that fixes
  what the Designer gives them (every box laid out at 9pt, no canvas grid, the
  data item a number); `drive.ts` types and clicks, and throws where a row's
  document does not show its field; `results.ts` runs a row over the entries and
  `table.ts` spells the table. Rows are listed by hand, one for each place a key
  is written from, and nothing fails while a second place has none: a change of
  a number field that changes no cell has no row yet. `entries.ts` gathers the
  rows and gives the reason for each key with no field (`NO_FIELD`);
  `src/entryTable/keys.test.ts` holds that each key the catalog has today has
  one or the other, `schemaKeys.ts` walking the catalog for the keys that take
  a number, typed so or not typed at all.
  `catalogRelease.ts` changes what one keyword of the key catalog says, the way
  an engine release would (`releaseCatalog`; `stateInCatalog` gives
  a place a keyword it does not have, such as a capability, and `addCatalogKey`
  adds a key to a shape; a place names a branch of a list by its `type:` or its
  index), and puts it back
  (`restoreCatalog`), so a suite sees which controls follow it.
  `cascade.ts` gives a test the cascade of a style in a document (`cascadeAt`).
  `rowPlaces.ts` says which settings rows have their control below the label
  (`rowsBelow`) and names the rows in order (`rowNames`).
  `schemaHost.tsx` is
  the catalog section's hosts over a real editor (`LiveHost` — one op per
  `FieldEdit`; `DraftHost` — local draft, one batch on save; `ItemHost` — live on
  an item's `style`, its unset fields showing the cascade). `contrast.ts` is the ONE WCAG ratio the suites measure
  thresholds with — `theme/tokens` (AA on every rendered pairing),
  `ui/chipContrast` (the unset chip's ring on both surfaces) and
  `canvas/paperInkConvention` (which tokens may paint on the paper) had a copy
  each; it wraps the product's own `relativeLuminance` rather than re-deriving
  the linearization, and THROWS on a non-`#rrggbb` input so a filter can never
  read a silent `NaN` as a pairing that passed. Coverage-excluded
  (`vitest.config.ts` `src/testkit/**`),
  but still budget-counted and typechecked/linted like any non-test source.
- `src/integration/wasm.test.ts` — real-engine integration (node env,
  never a mock): dynamic-imports the `make engine:wasm` pkg + injects
  en-US/noto-sans bytes; exercises op → re-render → re-validate, the
  save-block trigger, the layer-tree grammar-identity pin (every engine
  box path addressable in `buildTree`), reorder/duplicate re-renders,
  the canvas dnd pipeline over real inspect geometry, zoomed render
  scale, the page-setup size table against the engine, and the names
  `ids/` writes (a named target resolving an anchor, a rename it follows, a
  duplicated group with no `anchor_ambiguous_target`), and a list's
  declaration format and `overflowText` written by the panel's own ops
  (read off the raster: a list's box carries no line metrics), and `setLimits`
  with the errors it throws, which no host test of `engine/wasm` compiles.
- `src/integration/sampleData.test.ts` — sample-data generation and the
  workshop stub against the real engine: params generated from a bundled
  definitions schema validate with no `params_*` diagnostics, and a
  blank-start document (sample data + its inferred stub) validates and
  renders.
- `src/integration/definitionsAuthoring.test.ts` — the data-item editor's
  WRITE side against the real engine: every op its builders author (each of
  the seven add kinds into the root, a group and a table's rows; required on
  and off at each parent kind; the root's label / description / version) is
  applied to a realistic definitions file and validated error-free, with a
  positive control that a broken definitions file does red. The unit suites
  build on their own fixtures; this is the one that crosses the seam.
- `src/integration/definitionsMirrors.test.ts` — the facts about definitions
  the editor keeps a copy of (`MAX_ENUM_VALUES`, `engineFieldType`, the
  labels-ignored rule, a `u32` `precision`, a display format's keys), each
  asked of the real engine, for every field type the key catalog lists
  (`SchemaType`). The engine reads definitions with the crate
  `docdefs`, so there is no source in this repository to compare with.
- `vitest.setup.ts` — jsdom RTL setup: auto-cleanup, `ImageData`/
  `getContext` shims, no-op pointer capture and
  object URLs.
