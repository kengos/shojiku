# Code map — gui/designer-app (the standalone app host)

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.
> Seam work reads the neighbor's map too:
> [gui-core.md](gui-core.md) ← [gui-designer.md](gui-designer.md) ← this map.
> Granularity: file role + key exports + load-bearing contracts.

`gui/designer-app/` — **the standalone shell** (Vite build, the first
shipping form): a locale-keyed preset catalog opening into the embedded
`Designer`. Pure orchestration over injected services (App is ONE host of
the component); every browser concern is a dependency-injected module
carrying the 100%×4 gate, and the browser-entry group
(`src/main.tsx` + `src/browser/`, both coverage-excluded) is the ONLY
place real browser globals (fetch/navigator/localStorage/wasm) are
wired: `main.tsx` keeps the COMPOSITION (which module gets which global,
in which order) over one module per browser surface — `browser/io.ts`
(the two fetch readers, the file-picker dialog, the download trigger),
`browser/imageCodec.ts` (the `<img>`/`<canvas>` `ImageCodec`),
`browser/dataSources.ts` (`makeLoadPreset` over the assembled `data/`
tree + the `config.json` mount probe; it asks for `definitions.yml` only
when the catalog entry declares one, via `wantsDefinitions`), `browser/enginePrep.ts`
(`makePrepareEngine`: await the module promise → `pickerCapable` →
boot → lazy loader → the capability-gated `FontController`;
`makeSpecimen`), `browser/moduleFetch.ts` (`fetchWasmModule`: the
`fetch` call only — the progress observation is the covered
`loading/observe.ts`), `browser/faker.ts` (the per-locale
dynamic-import map).
**Boot is catalog-first**: `main.tsx` starts the module fetch and does
NOT await it before the first render (the await is inside
`prepareEngine`, i.e. the first preset open), so the catalog paints
without the ~1.7 MB module; `index.html` carries an inline static splash
(literal colours — it renders before any token exists). Policy:
[docs/agents/gui.md](../agents/gui.md); mounted-host wire:
docs/designer-mount.md; hook registry: docs/designer-hooks.md.

## Assets + engine boot (`src/assets/`, `src/engine/`)

- `assets/manifest.ts` — type-only: the assembled `catalog.json` /
  `fonts/index.json` / `locale/index.json` shapes (`CatalogPreset` incl.
  `variants` + `assets`; `FontIndex` with per-pack tier primary|lazy;
  `LocaleIndex`). `assets/paths.ts` — `isSafeAssetName` charset guard +
  `thumbnailUrl` (runtime re-check, defense-in-depth over the build).
- `engine/wasmModule.ts` — coverage-excluded: `WasmFullEngine` interface
  + `loadWasmModule` (dynamic import of the gitignored pkg).
- `engine/boot.ts` — `bootEngine` (pure over injected engine +
  `FontSource`): capability gate, `setLocale(tag, overlay)`, inject
  PRIMARY-tier needed packs, `loadFontsSubset`; returns
  `{absentPackIds, packIds, familyIds, defaultFamily}` — the full
  re-inject set (the engine CONSUMES injected packs per load), the
  family-dropdown seed, and the locale's default family. Optional
  `onProgress` reports the face transfer as `{loaded, total}`, the total
  summed from the INDEX before the first fetch (monotonic by
  construction; discovering it pack-by-pack would walk the ratio
  backwards) and a face the index lacks counted as zero.
- `engine/families.ts` — pure family extraction over guarded YAML parse
  + `defaultFamilyFrom` (`===`-matched, hostile ids inert).
- `engine/fontSource.ts` / `localeSource.ts` / `assetSource.ts` /
  `variantSource.ts` — the four injected-fetch loaders (manifest+face
  bytes with `.partNN` reassembly / locale-pack overlay text / preset
  asset bytes / preset sample variants), each name/id re-guarded at
  runtime and size-capped; the engine parses/validates — these only
  decide existence and fetch. Asset injection (`EnginePrep.injectAssets`
  → `addAssetFile('assets/<name>', …)`) is session-RETAINED, unlike
  load-consumed font packs.
- `engine/lazyFonts.ts` — `LazyFontLoader` (fetch→inject→reload,
  single-flight; trigger = (`missing_glyph` OR `unknown_font_family` OR
  `layout_findings_omitted`) ∩ non-empty absent set; re-injects the FULL pack set — `packIds` is a
  FUNCTION read per run because the set grows after boot) +
  `ensureLoaded()` (the FORCED load the PDF path takes — a failed load
  REFUSES the render, never a silently degraded PDF) +
  `createLazyFontTransport` (an upgrade swaps transport identity → the
  preview re-renders). That wrapper **spreads the inner transport and
  overrides only what it WRAPS** — it enumerated its members once, forgot
  `formatCatalog`, and the shipped app therefore ran with no format catalog
  and no pattern probe at all (samples gone from every picker, a pack's own
  date variants unreachable, the pattern field's chips and preview line
  never drawn); a forwarder that omits an OPTIONAL member leaves no line for
  coverage to fail on. **The spread is a floor, not a guarantee**: it copies
  OWN properties, so it carries nothing for a class-shaped inner transport.
  `validate`/`renderRaw` are delegated explicitly and `renderPdf`/
  `formatCatalog` each get a presence-mirrored NAMED arm for exactly that
  reason — so a new optional method left to the spread alone would reach
  every transport built here and no prototype-shaped one. Name it.

## Google-Fonts picker (`src/fonts/` — all 100%-covered, zero new deps)

- `catalog.ts` — the checked-in snapshot's types + `searchFamilies`
  (popularity-ranked, capped) + `isUsableFamily` (runtime charset
  re-check, incl. `isValidPackId` over the id this family would MINT);
  the snapshot is `data/font-catalog.json`, generated by
  `scripts/gen-font-catalog.py` at ONE pinned google/fonts sha.
- `packId.ts` — **the engine's pack-id rule, mirrored**: `isValidPackId`
  (alnum + `-`/`_`, ≤ `MAX_PACK_ID` 64) + `PACK_ID_PREFIX` `gf-` +
  `packIdForFamilyId`. Deliberately STRICTER than `isSafeAssetName`
  (which admits `.` and bounds no length) — a safe URL segment is not
  automatically a usable pack id, and the engine fails the whole LOCALE
  PACK's parse on a bad `uses:` entry, not one font. Rule's home:
  `engine/formatter/src/lang/fonts/pack_id.rs`; `packId.test.ts` pins
  every family in the shipped snapshot against it, so a catalog refresh
  that introduces a bad id reds here.
- `manifest.ts` — `buildManifest` (pack manifest via the yaml
  serializer, ids prefixed `gf-` via `packId.ts`) + `sha256Hex` over
  exactly the injected view.
- `source.ts` — `makeGoogleFontSource` (parse-based `isAllowedUrl` —
  https raw.githubusercontent.com only, re-checked per fetch since
  draft pins are user-writable storage; size caps; errors carry no url).
- `overlay.ts` — `composeOverlay` (locale-overlay `fonts.uses`
  composition; sequences REPLACE on the engine merge so the whole list
  is restated; CST parse preserves other keys).
- `library.ts` — `FontLibrary` (session picks) + `composeFontSource`
  (picked packs ride the SAME `FontSource` interface — boot and the
  lazy loop cannot drop them).
- `install.ts` — `fetchFamily` (fetch-then-pin) + `applyLibrary`
  (overlay restates `baseUses` incl. absent lazy packs, or the upgrade
  never re-fires; draft-restored faces resolve via `fontFacesNeeded`).
- `controller.ts` — `FontController` (pick/restore/apply/exportOverlay/
  familyIds + `pickerCapable` = `fonts.face.url` ∧ `wasm.fonts.faces`).
- `zip.ts` — a store-only deterministic ZIP writer. `kit.ts` —
  `buildKit`: plain YAML only when no picks AND unedited sample AND no
  stub; else `<preset>-kit.zip` (templates + params per variant +
  definitions + font packs/licences + locale overlay + README); entry
  stems collapse dot-runs so `..` cannot survive.
- `FontPicker.tsx` — the modal (search/filter/specimen/licence/Add);
  pure over props — the install flow lives in the editor wiring.

## First-load experience (`src/loading/` — all 100%-covered, no browser globals)

- `progress.ts` — `ByteProgress` (`{loaded, total?}`) + `readProgress`:
  the ONE place an unusable reading degrades. Returns `null`
  (indeterminate) for an absent/non-finite/non-positive total or a
  non-finite `loaded`; otherwise clamps `loaded` into `[0, total]` and
  yields `{ratio, percent, loadedText, totalText}`. Byte text is DECIMAL
  MB/KB (the label says MB, so the division must too).
- `moduleLoad.ts` — the app-global module transfer as a
  `useSyncExternalStore` source: `ModuleLoad` =
  `loading{bytes} | ready | failed`, `moduleLoadTracker()` with
  `expect(total)` / `advance(chunkBytes)` / `finish()` / `fail()`.
  `ready`/`failed` are TERMINAL (a straggling chunk cannot reopen the
  view); `get()` returns a stable reference between changes.
  `parseContentLength` accepts ONLY `/^\d+$/` + safe-integer + `> 0` —
  `Number()` is far too lenient for a header (`''`, `'0x10'`, `'1e6'`,
  `'Infinity'`, padded) and a wrong total is worse than no total.
- `observe.ts` — `observeResponse(res, tracker)`: what an already-fetched
  module `Response` MEANS — declares the parsed `Content-Length`, re-wraps
  the body so each delivered chunk advances the tracker while the bytes
  pass through un-buffered (streaming compile preserved; headers/status
  ride along — `instantiateStreaming` needs the `application/wasm`
  content-type), returns a body-less response AS-IS, and delegates
  cancel. Pure over an injected `Response`; the `fetch` stays in
  `browser/moduleFetch.ts`.
- `phase.ts` — the wait as three named stages: `LoadPhase` =
  `engine{bytes} | fonts{bytes} | render | failed{stage}`, `OpenStep`
  (what an open flow reports: `fonts{bytes}` → `prepared`, or `failed`),
  `phaseOf(load, step)` (module failure wins, then an open refusal → the
  fonts stage, then the module wait, then the flow's report),
  `activeStage`, `stageViews` (earlier = done, later = todo), and
  `phaseReading`.
- `ProgressBar.tsx` — the one bar, two heights; `aria-valuenow` present
  ONLY when determinate, indeterminate fills the track with
  `motion-safe:animate-pulse`. `LoadingView.tsx` — the preset-open panel
  (document name + stage rows + byte counts on the active transfer + the
  percentage, or the failure and its remedy in place of the bar); used by
  BOTH bodies. `EngineLoadBar.tsx` — the catalog-time chrome:
  `EngineLoadBar` (hairline rail under the header) + `EngineLoadStatus`
  (the header's muted line), both nothing once the module is in.

## Catalog + locale (`src/catalog/`, `src/locale/`)

- `catalog/catalog.ts` — `catalogFor`/`presetDisplayName` (per-locale
  derivation over the boot-collected `PresetContribution` list; a
  preset surfaces only for its own language tags) + `wantsDefinitions`
  — whether to ASK for `definitions.yml` at open, `=== true` and never
  truthiness, since `catalog.json` is fetched at runtime and the field's
  type is a compile-time claim about a file this code does not produce.
- `catalog/CatalogView.tsx` — localized cards (pre-guarded thumbnails).
- `catalog/blankCatalog.test.ts` — the blank-preset cross-check GATE
  over the real `examples/*/*/preset.yml`: every registry locale
  surfaces exactly one `blank-*` at `pageSizes[0]`, engine locales
  match, no orphans.
- `locale/detect.ts` — `detectLocale` (override > navigator > default).

## Persistence (`src/persistence/` — implementations; the seam TYPES live in `@shojiku/designer` `registry/`)

- `storedDoc.ts` — the untrusted payload-field vocabulary, shared
  because the draft, snapshot and mounted-host readers all take values
  of these shapes: `isInstalledFont` (a font entry is MANIFEST fields
  only — read by all three), `parseStoredSample` (the sample-variant
  set: caps, duplicate-id reject, `active` must name a variant;
  malformed = `null`, so the caller misses cleanly rather than
  partially restoring — draft + snapshot), and `isString` (draft +
  host readers).
- `draftEnvelope.ts` — what a stored draft IS, both directions:
  `Draft`, `buildEnvelope` (current v6) and `parseEnvelope` (the v1…v6
  read ladder — v6 = text + font pins (never bytes) + optional
  rev/rename + the sample-variant set + working definitions + the
  `definitionsEdits` op list, sanitized on read; older versions
  upgrade, malformed fields = a clean miss).
- `drafts.ts` — `DraftStore` (TemplateStore over injected `Storage`):
  the LOCAL working-copy store — the key namespace and the
  save/load/clear around the envelope; quota → typed outcome, a
  corrupted entry is pruned on read.
- `snapshotEntry.ts` — one restore point: `Snapshot`/`SnapshotDraft` +
  `parseSnapshot` (untrusted entry guard; over-long name CLIPPED, bad
  id/createdAt/text/fonts/sample = `null`).
- `snapshots.ts` — `SnapshotStore` (the named-restore-point RING, key
  separate from the draft so a point survives draft-clear; capture
  REFUSES at `MAX_SNAPSHOTS` — never silently evicts; list drops
  invalid entries and prunes a corrupted envelope).
- `blocks.ts` — `BlockStore` (APP-GLOBAL single key, cross-document;
  `sanitizeBlocks` on load; quota → typed outcome).
- `httpIds.ts` — the seam's id vocabulary: `isSafeId` (charset +
  length, checked BEFORE any URL composition) and the
  `<projectId>/<templateId>` doc key (`docKey`/`splitKey`).
- `httpReaders.ts` — what a host RESPONSE means: `parseBody` (body cap)
  + one reader per payload (`readSummaries`/`readProject`/`readDoc`/
  `readSavedRev`), every field runtime-guarded and every list capped;
  malformed = `null`.
- `http.ts` — `HttpStore` (TemplateStore+ProjectSource+DefinitionsStore)
  — the mounted host's CLIENT: routes + fail-closed outcomes
  (`credentials: 'same-origin'` — auth is the proxy's; 409 → conflict;
  a network throw or non-2xx → typed error); `saveDefinitions` PUTs
  `projects/{id}/definitions`.
- `prefs.ts` — locale/theme/grid-step/size-cap/pane-width prefs
  (accessor-read per mount, validated/clamped — user-writable storage
  never reaches a CSS var) + `tutorialStore()` (raw string on purpose —
  only the component knows real step ids).
- `files.ts` — size-capped `openText` + sanitized export filenames, over
  TWO stem rules because the two inputs differ: `safeStem` narrows a
  build-validated preset ID to `[a-z0-9._-]` (`buildExport`), while
  `safeDocumentStem` (`buildPdfExport`) keeps a USER-authored document
  name and strips only what is dangerous — C0/C1 controls, the invisible
  formatting characters, path separators, the punctuation Windows refuses —
  then
  caps by UTF-8 BYTES on a code-point boundary. The ASCII-only rule it
  replaces failed silently: `領収書` downloaded as `template.pdf` and
  `白紙 (A4)` as `a4.pdf`, on a product shipping ja/zh/hi. The bidi range
  matters only once non-ASCII is admitted — U+202E reverses how the rest
  of the name displays, which is the classic download-name spoof. ZWNJ and
  ZWJ are the deliberate exception and are KEPT: zero-width, but meaningful
  in Devanagari and in emoji sequences.

## App composition (`src/app/`, `src/i18n/`, `src/theme/`)

- `i18n/appCatalog.ts` — `APP_CATALOG` spread-extends `DEFAULT_CATALOG`
  (app chrome in en+ja; others fall through per-key).
- `app/config.ts` — mount-config discovery: `parseMountConfig` +
  `resolveApiBase` (same-origin, no userinfo; ANY failure → null =
  standalone, never a crash).
- `app/hookup.ts` — the boot composition over the hook registry:
  `collectBoot` SEEDS the app's own contributions BEFORE firing the
  `init:*` events (first by construction — integrator import-time
  registrations run before main()'s body), then derives
  `{presets, fontSources, remote?, copilot?}`;
  `registerRemoteProviders` registers mount-discovered stores as the
  persistence provider events; drops reported, never a boot crash.
- `app/services.ts` — the `AppServices` injection surface: stores +
  injected `now` clock, `presets`, `EnginePrep` (incl. `injectAssets`,
  the picked-font `FontController` gated by `pickerCapable`), the
  watchable `moduleLoad` source + the progress-reporting
  `prepareEngine(locale, onProgress?)` (catalog-first boot renders before
  the module is in, so the transfer is OBSERVED here rather than awaited
  ahead of the app), `localePacks` (the SAME `LocaleSource` the engine
  boot uses, handed to the Designer so its document-settings panel can ask
  the engine what a `defaults.locale` pick does — including for a locale
  this session is not rendering through), optional
  `copilot`/`remote` (remote present = mounted mode), optional
  `loadFontCatalog`/`specimen`/`loadSynth` (the faker-backed synth —
  `src/sample/fakerSynth.ts`, seeded determinism, money fields
  synthesize whole amounts; the per-locale dynamic-import map lives in
  `browser/faker.ts`).
- `app/App.tsx` — `I18nProvider` + `AppShell` branching on
  `services.remote` (mounted → `MountedApp`, else `StandaloneBody`);
  owns theme preference + the header's open-document context.
  `app/StandaloneBody.tsx` — the standalone body's RENDER TREE (catalog →
  draft prompt → editor), the sibling of the mounted one; a restore hands the
  draft's definition edits back as OPS (`initialDefinitionsEdits`), as the
  mounted host does;
  `app/standaloneNav.ts` — its view vocabulary + open flow
  (`useStandaloneNav`), split the way `MountedApp`/`mountedNav` are:
  engine prepared PER preset-open keyed on `engineLocale`, with the
  open's reported step held beside the view so the staged `LoadingView`
  describes the wait, EVERY step of the open (including `injectAssets`
  and the draft read) inside the try so a refusal becomes a failed step
  rather than an unhandled rejection, and an **open GENERATION** counter
  bumped by each open and by cancel and re-checked after every await —
  so a cancelled open's late settling, in either direction, cannot pull
  the user back out of the catalog. `app/AppHeader.tsx` — the
  gdoc-style header (brand icon, then LANGUAGE and theme over the
  designer `Menu`'s icon-trigger variant; language comes first and
  carries its own name as `triggerText`, because two 36px monochrome
  glyphs are indistinguishable at low acuity and both foveal-vision
  walkthroughs reached for the language switch and opened the theme
  menu. Its accessible name is `app.localeLabelWith` — `Language: 日本語`,
  the visible value INSIDE the name, because WCAG 2.5.3 asks that a
  speech-input user be able to say what they see; `gui:e2e` matches the
  prefix); `app/EditableTitle.tsx` — the
  click-to-rename title: uncontrolled input seeded once, BLUR as the
  single exit with Enter/Escape driving it, both ignored mid-IME
  composition.
  `theme/scheme.ts` — pure over injected `SchemeMedia`
  (`resolveScheme`/`subscribeScheme`/`isThemePreference`); the resolved
  token set applies on `document.documentElement` so portaled overlays
  resolve tokens. CSS: `main.tsx` imports `tailwind.css` (Tailwind v4,
  preflight off, `@theme inline` bridges `--sj-*` colors); `app.css` is
  page-root base only; shared utility strings in `app/chrome.ts`.
- `app/DraftPrompt.tsx` — the shared restore/discard prompt.
- `app/SnapshotDialog.tsx` — the restore-points Modal: the shell + the
  CAPTURE row (pure over props; the confirm selection is owned here so a
  closed dialog forgets it). `app/SnapshotList.tsx` — the saved points:
  freshness via pure `app/freshness.ts` + the inline restore-CONFIRM face
  that replaces a row — never one-click destructive. The dialog has no Modal
  footer, so it holds Material 3's ONE FILL rule at runtime instead: arming a
  row's restore steps the capture button down to outlined for exactly that
  span (emphasis only — it stays enabled). `SnapshotDialog.test.tsx` counts
  the fills in both states; `designer`'s `ui/actionConvention.test.ts` pins
  both lines as the sanctioned out-of-footer primaries.
- `app/MountedApp.tsx` — the mounted body's RENDER TREE: project list →
  template list → editor; an `opening` view is a document open and gets
  the staged `LoadingView`, while a plain `loading` (a remote list read,
  no stages to report) keeps the one-liner; definitions editable via the data-item editor
  (edit ops re-apply over the live host base; explicit save via
  `saveDefinitions` after the template save). `app/mountedNav.ts` — the
  view vocabulary + the remote reads (`useMountedNav`): open = parallel
  load + engine prep, then draft check; back re-fetches the project;
  every read carries its own `retry` closure, so the error view
  re-enters exactly the read that failed. A document open is its OWN view
  kind (`opening`, carrying the name and the project it came `from`)
  rather than a `loading` with a nullable name — so `cancelOpen(from)`
  always has somewhere to return and no unreachable "cancelled with
  nothing to go back to" branch exists; it shares `standaloneNav`'s open
  GENERATION guard against a cancelled open settling late. `app/MountedLists.tsx` — the
  two list views over one `EntryList` + the localized error state.
- `EditorScreen.tsx` + `app/editorWiring.ts` — the per-document
  ASSEMBLY, split composer/render-tree the way `designer` splits
  `wiring.ts`/`Designer.tsx`: `useEditorWiring` owns the hook-call
  order (synth load FIRST (`app/useSynthLoad.ts`), `useFontInstall`
  next, the header report LAST (`app/useHeaderReport.ts`) — effect
  order is load-bearing and unchanged by the split); `EditorScreen.tsx`
  owns only the render tree; `app/editorProps.ts` carries
  `EditorScreenProps`. Keyed by `docKey`; state in
  `app/useWorkingCopy.ts`; actions in `app/editorActions.ts` (a PURE
  factory — extracting them moved no effect). Threads
  `services.copilot` and `prep.capabilities` (the ACTUAL engine's keys)
  to the Designer; feeds the File menu via `menuActions` (incl.
  `onDownloadPdf` routing engine bytes to the same download seam);
  holds the app-global block library; derives
  `definitionsProjectScoped`; reports name/save-status/rename up to the
  app header (`customName ?? documentName`; a standalone rename to
  exactly `documentName` clears it).
- `app/draftSave.ts` — pure over an explicit `DraftContext`: the ONE
  home for the local draft envelope (`pristineWith` baselines on
  `files.source`, never the restored seed — clearing a pristine draft
  can never lose unregenerable content; `buildDraft`/`saveDraft`).
  `DraftOver` members are optional ON PURPOSE (`'key' in over`
  distinguishes clearing from untouched); **`fonts` is an ACCESSOR,
  not a snapshot** (picks persist after their async install settles).
- `app/useHostSave.ts` — where an explicit save lands: standalone =
  local draft with typed outcome; mounted = fail-closed
  `TemplateStore.save` with the tracked rev (409 keeps the working
  copy); definitions PUT only AFTER the template save and only while
  differing. A monotonic edit counter captured at dispatch keeps
  "Saved." honest; `noteEdit()` is the one entry point.
- `app/useFontInstall.ts` — fonts for one mount: the lazy transport
  wrapper, the picked-font flow, the narrowed `picker` gate, and BOTH
  font restores (draft on mount; `restoreFonts(fonts, onDone)` — the
  `onDone` runs only after the reload settles). Failures degrade to
  `missing_glyph` previews behind a localized banner.
- `app/useSnapshots.ts` — the restore-points dialog state + store I/O
  (the RESTORE itself stays with the document state it reseeds).
- `app/EditorBanners.tsx` — the error-class status strip
  (`saving`/`saved` deliberately absent — the app header owns them).
- `app/sampleEdited.ts` / `app/pristine.ts` — the pure export-kit and
  pristine predicates.

## Build / assemble / deploy / dev

- `src/build/assemble.ts` — what the deployed FILES look like:
  `planFace`/`partNames` (>20 MiB chunked), `packTier` (>25 MiB → lazy),
  `buildFontIndex`/`buildLocaleIndex` (an unsafe or non-lowercase name
  THROWS = fails the build), `packTextFiles` (every `.txt` a font pack
  carries rides beside its faces; a pack with no `*License*`/`*OFL*` text
  THROWS — the hosted Designer redistributes the faces), deterministic order; re-exports the preset
  half so consumers keep one import surface.
  `src/build/presetManifest.ts` — what a preset DECLARES, validated:
  `validatePreset` incl. variants, `validateAssetNames`,
  `resolvePresetBuckets` (leaf dir = catalog id, bucket collisions
  rejected), `buildCatalog`, plus `presetWithFiles` — the two facts only
  the FILESYSTEM knows (which assets it bundles, whether it carries a
  `definitions.yml`), kept pure and out of the copy loop because the
  assembly script itself runs in no gate. The seven blank presets carry
  no definitions, so without that flag every blank start logged a 404
  the app could catch but not un-log. Driven by `scripts/assemble-site.ts` (the
  DRIVER) over `scripts/assembleIo.ts` (the resolved paths + the two fs
  primitives), `scripts/assemblePresets.ts` (the preset copy) and
  `scripts/assembleAssets.ts` (font chunks + license texts, locale packs,
  the wasm pkg); the driver re-checks every pack's license text EXISTS in
  the assembled output, so a dropped copy fails the build that deploys
  — node type stripping, so every relative runtime import carries `.ts`.
- Test substrate: `src/testkit/` — the shared EditorScreen-suite
  substrate (`fixtures.ts` = fake engine/transport/prep + the injected
  `AppServices` builder + `fixedModuleLoad`/`READY_MODULE` (the snapshot
  is CAPTURED once — a `get()` minting a fresh literal fails the render
  with React's "getSnapshot should be cached"); `harness.tsx` = header-report mount + menubar
  helpers; `fonts.ts` = the pinned Lato install + fake FontController).
  Coverage-excluded (`vitest.config.ts` `src/testkit/**`), still
  budget-counted and typechecked. `EditorScreen.test.tsx` keeps the core
  per-document suite; the remote-save / font / header-report /
  restore-point suites live next to their hooks (`app/use*.test.tsx`).
  A module with no separate public surface (`draftEnvelope`,
  `snapshotEntry`, `httpReaders`) is pinned through its owning store's
  test, which says so in its header.
- Real-engine integration tests (node env, never a mock, `initSync` the
  `make engine:wasm` pkg): `hookBoot` (the registry boot path; an EMPTY
  composition fails boot — seeding is load-bearing), `lazyFonts` (the
  missing_glyph upgrade loop), `googleFonts` (pick/pin/restore/tamper/
  survive-lazy-upgrade), `variantPreset` (variant switch changes the
  page break), `presetAssets` (session-retained injection + the
  withheld negative), `localePacks` (zh-TW/zh-CN boot from real packs,
  the typed `locale_error` negative, every registry engineLocale
  boots). `fontLicenses` (no engine) runs `packTextFiles` over the real
  `packs/fonts/` tree, so a pack added without its license fails a gate
  rather than the deploy.
- Build: Vite `base: './'` (the SAME dist serves at root or under a
  reverse-proxy sub-path; mounted host = this build + `config.json` +
  the host JSON contract). Deploy: `public/_headers` (Cloudflare Pages
  CSP — same-origin + `wasm-unsafe-eval`; `connect-src` additionally
  allows raw.githubusercontent.com for the picker) + an explicit
  standalone `config.json` (`{}`).
- Browser e2e (`e2e/tests/golden.spec.js` + `csp.spec.js`, `make gui:e2e` — on-demand locally
  and not part of `make verify`, but it IS a CI job, the only one that drives a
  real browser and so the only one that reads layout). **Every spec takes
  `test`/`expect` from `e2e/csp.js`**, an auto fixture that resolves the
  Designer's CSP out of the mounted `site/public/_headers` (Cloudflare's
  `/designer/*` + `!` semantics, no copy), adds it to every document fetched
  over the network via `context.route` (the nginx image sends none; a `blob:`
  frame such as the PDF preview inherits its minting document's policy), and
  fails the test on any `securitypolicyviolation` (`playwright.config.js`
  refuses to start when a file under `tests/` names `@playwright/test`);
  `csp.spec.js` holds the positive control (a
  forbidden load IS reported) and an image placement, the `img-src blob:` path
  (the golden path's PDF dialog walks `frame-src blob:`). The golden path (preset → panel
  edit painted on canvas → a line break through to the exported YAML → band +
  page number → page size → export → PDF), a shipped-locale preset whose pack
  and CJK font are FETCHED, and the link badge's click PASS-THROUGH. That last
  one is here because jsdom does no hit testing at all, so the unit suite can
  pin the `pointer-events: none` DECLARATION and nothing more. It authors a
  link through the panel rather than opening one of the eight bundled presets
  that carry a `link:` — authoring drives the whole path the badge rests on,
  and it shares the golden path's own catalog locator — then asks
  `elementFromPoint` at the badge's own centre what would receive a pointer,
  before clicking there for real. A human running it is the whole mechanism, so
  its failures NAME what intercepted. Its one coupling is geometric and
  asserted rather than hoped: the badge rides the rendered width of the
  preset's sample text, so a widened `params.json` address would move it off
  the item — a precondition says so in its own sentence, keeping that red
  distinguishable from a broken pass-through.
- Run/dev: `designer-app/Dockerfile` (wasm → build → assemble → nginx)
  behind `make gui:serve` (:8788) and `e2e/run-e2e.sh` (Playwright,
  `make gui:e2e`); **`e2e/shot.js` + `run-shot.sh` (`make gui:shot`)**
  screenshot the RUNNING `gui:dev` into `.shots/` (catalog / editor /
  panel / document settings; `SHOT_ITEM=<tree label>` picks what the
  panel shot shows, `SHOT_PRESET`/`SHOT_LOCALE`/`SHOT_SCHEME` the rest;
  `SHOT_PAGE=gallery` shoots the whole schema gallery page instead, light
  and dark)
  — it asserts nothing and is not in `verify`: it exists because a
  chrome change that measures 0px of skew can still be visibly broken
  (a pill overlapping the border under it shipped exactly that way), and
  because a zero-context reader can be handed the PNG. Two traps it
  absorbs: Vite 403s a Host it does not allow (an IP literal is fine, so
  the wrapper resolves the gateway), and the catalog is locale-keyed off
  Accept-Language (a default en-US context never sees 納品書);
  `make gui:dev` = Vite dev server (:5173) over the
  repo mount (builds wasm if absent, runs assemble);
  `scripts/dev-data-plugin.ts` maps `/data` → the assembled `dist/data`
  (traversal-guarded; 404 on miss, NEVER the SPA fallback; 503 when
  unassembled). `.devcontainer/` = the editor-integrated variant over
  the shared pnpm store volume.
- `gallery.html` + `gallery/main.tsx` — the dev-only schema gallery page
  (`make gui:dev`, then `/gallery.html`): the stylesheet, the theme tokens,
  the i18n provider and a scheme / language switch (every `LOCALES`
  tag, starting at the app's `detectLocale`) around the gallery page body
  (exported as `SchemaGallery`)
  from `@shojiku/designer/gallery`. `vite build` takes `index.html` alone, so
  the page is not in the built app; outside `src/`, so outside the coverage
  gate (typecheck, Biome and the line budget do cover it).
- `src/css.d.ts` — the `declare module '*.css'` shim.
