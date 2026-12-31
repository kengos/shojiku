# Code map — packs/, examples/, docker/, docs/, site/, skills/, scripts/, .claude/hooks/

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.

## packs/

- `packs/fonts/<pack>/` — fonts-only packs (`manifest.yml` + files):
  `biz-ud` (OFL), `ipamj-mincho` (IPA — the lazy-tier rare-kanji
  fallback), `noto-sans` (OFL), `noto-sans-mono` (OFL code face),
  `noto-sans-tc`/`noto-sans-sc` (OFL CJK OTF/CFF — the only non-TTF
  faces; under the 25 MiB lazy threshold ON PURPOSE: a locale's DEFAULT
  face must paint the first preview), `noto-sans-devanagari` (OFL),
  `noto-sans-thai` (OFL).
- `packs/locale/<id>.yml` — shipped locale packs (`zh-tw`/`zh-cn`/
  `hi-in`/`fil-ph`/`th-th`), @generated from `PACK_CONFIG` in
  `scripts/gen-locale-builtins.py`. A locale with NO builtin ships the
  WHOLE pack; an id with a builtin (ja-JP/en-US) would be a per-key
  overlay. **A new locale is a pack, never engine code.**

## examples/ — bundled gallery + Designer presets

Grouped by DOCUMENT KIND, never by locale (`examples/<bucket>/<name>/`,
bucket ∈ `business`/`forms`/`typography`/`lifestyle`/`presets`/`dev`); locale is a
name SUFFIX so ja↔en twins and the receipt locale-comparison set stay
adjacent. **The preset id is the LEAF dir name, not the path**
(`isSafeAssetName` forbids slashes; the site assembly walks two levels
and rejects duplicate leaf names across buckets). The business samples
share one fictional 正直堂 world (indigo `#1a3c6e`,
`*.shojikudo.example`).

What each example PROVES (one line each):

- `business/invoice-ja` — the multi-page hero: table
  `repeatHeader`+`autoPageBreak`, per-tax-rate totals PRE-COMPUTED in params
  (engine does no math), bands + `page_number`, QR + link; `short`
  variant = single page.
- `business/estimate-ja` — invoice's sibling (estimate → invoice): single-rate
  one-pager, estimate-terms box, negative discount row.
- `business/delivery-note-ja` — the trade-doc third: `headerGroups`
  spanning band, data-driven `row.conditionalStyles`
  (`equals: partial`), a receipt-stamp field; `complete` variant proves both
  conditional states.
- `business/pickup-slip-ja` — **the Thinreports migration worked
  example**: `legacy/` holds a synthetic `.tlf` + Ruby host (excluded
  from every render/preset/roundtrip glob); the body is the flow+table
  regeneration; walkthrough in docs/migration-thinreports.md.
- `forms/application-form-ja` — absolute body, hand-ruled grid,
  text-`mark` circled options, multi-select `checkbox`, a 〒 `char_grid`, wareki
  `placeholder` blank ↔ filled-sample pair.
- `business/event-tickets-ja` — 2×4 `repeat` tickets, per-element QR,
  `placeholder`, `textOverflow: shrink`.
- `business/catalog-ja` — `repeat_flow` variable-height cards, dynamic
  `image` from params + `fit: cover`.
- `business/shipping-labels-ja` — 2×3 `repeat`, 〒 `char_grid`,
  contents `list` + `overflowText`.
- `forms/certificate-ja` — absolute landscape: `borderStyle: double`
  frame, `letterSpacing`, SVG + image `opacity`, negative-coordinate
  full bleed. `forms/certificate-en` — its en-US twin (real
  italic/bold, en-US date pattern).
- `typography/kokugo-print-ja` — horizontal + vertical `char_grid`
  with aozora ruby + practice cells.
- `typography/novel-ja` — a B5 vertical-writing booklet (Dazai, Aozora Bunko PD): the
  vertical-vocabulary showcase — ruby-aware column pagination,
  `lineBreak: strict` + `hangingPunctuation` + `textSpacingTrim`,
  tate-chu-yoko, vertical `page_number` band.
- `typography/genkoyoshi-ja` / `genkoyoshi-yoko-ja` — vertical 200-char /
  horizontal 400-char genkoyoshi (`char_grid` + aozora ruby).
- `business/restaurant-menu-us` — English-primary menu where
  `writingMode: vertical_rl` is the Japanese ACCENT; ja-JP locale (for
  the packs) + `defaults.currency: USD`.
- `business/invoice-en` — invoice-ja's en-US twin (Letter, USD cents,
  plural-aware `quantity`, 2 pages).
- `business/receipt-ja` (containers + `%`), `receipt-us` (custom-size
  80mm thermal), `receipt-zh-tw`/`receipt-zh-cn` (one geometry, two
  locales — the locale-pack render proof), `receipt-hi-in` (Devanagari
  conjuncts + lakh-scale grouping ON PURPOSE — smaller amounts would
  prove nothing) / `receipt-fil-ph` (Latin face + PHP) /
  `receipt-th-th` (Thai word-boundary wrapping + Buddhist-era dates; no
  `preset.yml`, because the Designer's preset catalog is keyed to its
  CHROME locales and there is no Thai chrome).
- `forms/rirekisho-ja` — an A3 two-page-spread JIS-style rirekisho (the zero-context
  authoring gap-driver): custom size + absolute body, `char_grid` 〒,
  text-`mark`, bounded tables, `spans`; ships the blank↔filled params
  pair proving `binding.placeholder`.
- `lifestyle/recipe-booklet-en` — the counter-side booklet the
  `shojiku-recipe-booklet` skill ships: photo-led hero row (flex `row`,
  `fit: cover`), a shopping `table` whose first column is a `cell:`
  checkbox and whose third carries substitutes, `page_break`, then
  `repeat_flow` step cards; `footer` band = source URL + `qr_code` +
  page number on every page. Its `definitions.yml`/`templates.yml` are
  the SOURCE for `skills/shojiku-recipe-booklet/template/` — the copies
  are byte-gated by `scripts/check-skill-template-sync.sh`. Assets are
  shape-only SVG placeholders (no fetched photos; SVG text is not
  rendered anyway).
- `presets/blank-*` — the per-locale blank preset family (each catalog
  locale opens a blank page at ITS standard size; engine locale = a builtin or
  a shipped pack; no definitions.yml; not gallery material).
- `dev/layout-showcase` — the visual index: EVERY new authorable
  feature adds a labeled section here (cycle Phase C).
- `dev/live-flex` — the sample the homepage live block OPENS with, and
  the only example whose job is to be edited by a stranger: A5, one
  flex row, one padded card, and exactly three knobs the prose names
  (`page.margin`, `defaults.style.fontSize`, the card's `box.padding`).
  Keep it small — it has to fit a textarea — and keep those three keys
  spelled as the prose spells them.
- `dev/site-hero` / `dev/site-icon` — the homepage's brand renders
  (the hero banner + the lattice icon), engine outputs like everything
  else so the site's "this banner is a Shojiku render" claim stays
  hash-gated; the site assembly copies their previews to
  `/brand/*.png`.

`examples/gallery.yml` — the ONE gallery source (dir + title/blurb
en/ja + preview names, `featured:` marks the README-table set): the
README "Gallery" section (generated between `gallery:generated`
markers by `make site:data`), `/gallery` and `/ja/gallery` all render
from it — never edit those surfaces by hand.

`examples/deploy/<lang>/` — the production-packaging recipes the site's
tutorial pages TRANSCLUDE (python/ruby/node/dotnet/java: Dockerfile +
render program; python pulls params from SQLite built at image build).
Excluded from every render/preset glob (no preset.yml, not in
render-examples.sh); proven by `make proof:deploy`
(`scripts/install-proof/deploy-*.sh` — stages the receipt-ja example +
packs/ as the vendored app, builds against the PUBLIC registries;
network-dependent, on demand, never in `make verify`).

Each example commits its rendered `output.pdf` + `preview-<n>.png`
(`make examples:render` regenerates; the list lives in
`scripts/render-examples.sh`). `params-<variant>.json` files beside
`params.json` render `output-<variant>.pdf` etc. from the SAME
templates (auto-discovered, byte-checked). An example that is ALSO a
Designer preset carries `preset.yml` (locales + engineLocale +
localized name + thumbnail + optional variants); the site assembly
globs those manifests — a demo without a manifest is simply excluded.

## sdk/ — its own map

`sdk/` has moved to [sdk.md](sdk.md): Ruby is a built gem (the reference
implementation the other six mirror), and Python, .NET, Java, Node, PHP and
Go are all built and mirror it. Read that file before touching anything
under `sdk/`.

The binary the in-process ones load is `engine/capi`
(`docs/code-map/hosts.md`), built for a gate by `make engine:capi-lib` and for
release by `make engine:capi-dist`. The subprocess ones run the `shojiku` CLI
instead — `make engine:cli-bin` for a gate, `make engine:cli-dist` for release.

## docker/, docs/, site/, skills/, scripts/

- `docker/` — the runtime image. Two trees outside `engine/` are
  COMPILE-time inputs of the builder stage because `shojiku-mcp`
  `include_str!`s them (`COPY examples`, `COPY docs/engine`); dropping
  either line breaks the image and no Rust gate can see it.
  `.trivyignore.yaml` (repo root) is the scan's accepted-findings list,
  mounted into the trivy container by `_docker-scan` because that container
  cannot see the checkout. Every entry carries a reason and an `expired_at`;
  past that date trivy reports the finding again and the gate reds, so an
  acceptance cannot become permanent by being forgotten.
  `docker/toolchain.Dockerfile` is a different image: the toolchain every
  engine container runs in (rust + rustfmt/clippy/llvm-tools-preview, the
  wasm32 target, git, cargo-llvm-cov, and cargo-deny / wasm-bindgen /
  wasm-opt as checksum-pinned release binaries; no workspace crate built
  in), published to
  `ghcr.io/<owner>/shojiku-toolchain` for amd64+arm64 by
  `.github/workflows/toolchain-image.yml` on a main push touching its inputs
  or by hand; the job summary prints the multi-arch digest, which the
  Makefile pins as `TOOLCHAIN_DIGEST` (`RUST_IMAGE`; `TOOLCHAIN_TAG` names
  its versions, checked by `engine:lint`'s `_engine-toolchain`). Its `ARG`
  defaults must equal the Makefile variables of the same names (rust,
  cargo-llvm-cov, and the versions + per-arch checksums of the three
  release binaries); `scripts/check-toolchain-pins.sh` compares them in
  `engine:budget`, and the workflow refuses to publish on a mismatch, then
  runs `scripts/check-toolchain-image.sh` over both halves of what it
  pushed. `make docker:toolchain` (`PLATFORM=`) builds it locally and runs
  the same two checks. The engine containers mount
  only `CARGO_HOME` (the `shojiku-cargo-cache` volume: downloads,
  cargo-fuzz, and any of the three release binaries whose Makefile pin the
  pinned image does not hold, fetched by `scripts/pinned-tools.sh`), never
  the image's own cargo/rustup homes.
  `docker/deps.Dockerfile` is a third image: the compiled registry
  dependencies of the engine workspace, a cargo build-dir at `/build` for
  every gate configuration (debug, clippy, llvm-cov in its own
  `/build/llvm-cov-target`, release, wasm), built `FROM` the toolchain image
  (`ARG RUST_IMAGE`, no default: the caller passes `TOOLCHAIN_DIGEST`'s image)
  with `scripts/deps-warm.sh`, and carrying only `/build` (workspace units
  deleted). Tag = the key `scripts/deps-key.sh` prints. It is published to
  `ghcr.io/<owner>/shojiku-deps` for amd64+arm64 by
  `.github/workflows/deps-image.yml` (native runners, push by digest, one
  merged manifest list, a build-provenance attestation) on a main push or a
  same-repository pull request touching a key input, and pruned weekly by
  `.github/workflows/deps-image-prune.yml`. `make docker:deps` builds it
  locally. NOTHING RUNS IT YET: no gate mounts it; wiring the gates to it is a
  later change.
- `site/` — the public site (Cloudflare Pages): a STANDALONE pnpm project
  (not a gui/ workspace member), VitePress, eleven nav pages + the index
  ×2 locales (en canonical, `/ja` twin; copy is written JAPANESE-FIRST per
  `shojiku-copywriter`'s vendored prose standard, EN derived), PLUS the
  projected reference. It is the reader-facing home for the reference —
  sourced in `docs/engine/`, rendered here rather than restated. The rule
  and the list of which docs pages are projected live in
  [../architecture.md](../architecture.md) § Where a doc paragraph goes.
  **The reference (`/reference/**`, `/ja/reference/**`)**: every
  `docs/engine/*.md` becomes one route EXCEPT the repo-only
  `features.md` (`reference.ts` § `REPO_ONLY` — the capability record is
  development history, not authorable syntax; it is not routed, not
  staged raw and not inlined in llms-full, and `referenceStems()` is the
  single filter all three readers use: `assemble-data.ts`, `config.mts`
  and the gates. A `docs/engine/` page links to it as
  `](../engine/features.md)`, which the outlink rewrite absolutises and
  round-trips; `bareRepoOnlyLinks` fails the gate on the sibling form).
  Routes are generated into `site/reference/`
  and `site/ja/reference/` (both GITIGNORED — nobody edits them) by
  `assemble-data.ts`. `README.md` is the landing (`index`, full width);
  each page gains a provenance strip and a live demo. Each source page
  declares `reference:` FRONT-MATTER — `group` / `order` / `keys` /
  `shapes` / `summary` — which is what the sidebar tree is built from,
  crossed with the parser's key catalog
  (`engine/authoring/reference/catalog.schema.json`): the `item` group's
  ORDER comes from the catalog's own item list, so nobody maintains a
  second taxonomy. Four groups under `templates.yml` (root · item · item
  keys · layout modes), `definitions.yml`, and six Concepts — exactly the
  33 feature pages. A page missing its front-matter FAILS the build.
  The projection makes exactly FOUR reversible edits to a body (links
  leaving `docs/engine/` → absolute repo URLs; `README.md` → the landing;
  inline code holding `{{` → `v-pre`, since Vue reads a double brace as an
  interpolation; the generated blocks between `<!-- rf:begin/end -->`
  markers) and `src/reference.test.ts` undoes all four and demands the
  source body BYTE FOR BYTE — so a fifth edit is a red gate. It also holds
  BOTH totals, not `> 0` (35 source files, 34 routed — pinning only one
  would let a `REPO_ONLY` addition shrink the site silently), the
  catalog↔front-matter bijection (every
  shape of `$defs` claimed exactly once), tree coverage, the internalised-outlink
  negative sweep, the bare-sibling sweep over the repo-only pages, and
  the Limitations claims (every code named on a
  `## Limitations` section must exist in `docs/engine/diagnostics.md`).
  **The demos** (`src/demos/<page>/`, one per feature page:
  `templates.yml` + optional `params.json`/`definitions.yml`/`expect.json`)
  are staged to `public/data/reference/` and rendered in the reader's tab.
  `expect.json` declares the diagnostics a demo is SUPPOSED to emit (so
  `diagnostics.md`'s demo can honestly warn) and the engine CAPABILITY
  KEYS its wire needs. That last part matters because `.data/wasm` is a
  RELEASED build while `docs/engine/` documents HEAD: a demo whose keys
  the served engine lacks degrades to a static listing plus a notice, and
  `src/integration/referenceDemos.test.ts` renders it against
  `engine/wasm/pkg` instead — so it is still proven, and a re-pin lights
  it up with no edit. Version strings cannot detect that gap (both builds
  report the same one); capability keys can.
  Structure: `src/lib/` = the tested pure modules (gallery.yml
  parse/validate, font-tier subset manifests, README-gallery
  render/splice, `sbomCounts` — the tech page's SBOM sentence rendered
  from the committed `sbom/*.cdx.json` in BOTH locales from one set of
  numbers, spliced between `sbom:generated` markers (they were
  hand-transcribed before, and two of the three counts were wrong on both
  pages at once), llms renderers, `engineClient` — the site's OWN thin
  glue over the raw `engine/wasm` pkg (deliberately NOT
  `@shojiku/designer`'s transport; keeps the package standalone),
  playground knob→template generation, `seo.ts` = `pagePath`/`twinPaths`/
  `headTags` deriving canonical + en↔ja hreflang + the OG/twitter card
  from a page's `relativePath`, `wasmSource.ts` = the SITE ENGINE PIN —
  parse/render of `.data/wasm-source.json`, the drift check, the
  CHANGELOG released-version read, and `repinRefusal`, the guard that
  refuses new bytes under an already-pinned version), 100%×4 vitest +
  `src/integration/liveRenderer.test.ts` (REAL wasm from
  `engine/wasm/pkg` — a fresh build of HEAD: tier gate, receipt renders,
  both playground demos) + `src/integration/committedEngine.test.ts`
  (the REAL bytes Pages SERVES — `.data/wasm` self-reports the version
  the record pins it to, and the released engine still renders the
  site's own demos) + `src/headers.test.ts`
  (pins BOTH `_headers` CSP scopes; `/designer/*` must equal the
  designer's canonical file) + `src/parity.test.ts` (en↔ja page set /
  components / section counts). `.vitepress/theme/` = brand tokens +
  the live components (LiveRenderer — renders on a 400 ms debounce after
  typing, no Render button, with Reset back to the committed example;
  HeroBanner — the `home-hero-before` slot both index pages rely on,
  which is WHY neither declares `hero.image` or `hero.text`;
  PropertyPlayground — its source panel is a COLLAPSED `<details>`; it has
  always held the whole runnable file, and collapsing it lets the rendered
  page lead; GalleryGrid,
  ReferenceProvenance / ReferenceDemo / ReferenceSidebarBadge (the
  reference page's strip, its capability-gated live block, and the
  `Generated` badge — scoped to the SIDEBAR, the one derived thing on the
  page, via the `sidebar-nav-before` slot),
  EngineVersion — the label stating which engine a live block runs, read
  from the binary's OWN `capabilities()` report rather than a string kept
  beside it; browser glue, coverage-excluded). `scripts/assemble-data.ts` =
  build-time pure-Node assembly (public/data wasm+tiered fonts+live
  examples, gallery previews, brand renders, llms.txt/llms-full.txt —
  which inlines the reference's AUTHORING pages, bodies only, so an agent
  asking about `flex` has it. `features.md` is absent because it is not a
  reference page at all (§ `REPO_ONLY`) — it is the decision log rather
  than authorable syntax, and at ~148 KB it would be a THIRD of the
  payload; llms.txt names it under Repository truth so an agent that
  wants it still knows where it is. llms.txt's
  Site list is `SITE_PAGES` in `src/lib/llms.ts`, hand-ordered to follow
  the nav, and `checkSitePages()` fails the build when it and `site/*.md`
  drift apart in either direction — an entry with no file renders as a
  404 an agent follows, and a file with no entry is invisible to one;
  the reference projection + demo staging;
  25 MiB Pages cap asserted). It is what `pnpm dev` runs first, too —
  without it a dev server has no reference routes; `scripts/refresh-data.ts` = the COMMITTED
  halves, in three modes: default (`make site:data`) regenerates the
  README gallery section between the `gallery:generated` markers AND the
  two tech pages' SBOM bullet between the `sbom:generated` ones;
  `--check` (`make site:check`) compares them all; `--release-wasm`
  (`make site:wasm-release`) is the RELEASE-TIME re-pin.
  **`site/.data/wasm` holds a RELEASED engine build, not HEAD's** — it is
  what Pages serves, so a visitor's playground can never be ahead of the
  package they install. The check pins it by the sha256 digests in
  `site/.data/wasm-source.json` and by that record's version being one
  `CHANGELOG.md` lists as released; it does NOT rebuild, which is what
  makes it say the same thing on every host architecture (the `.wasm`
  binary is not byte-reproducible between arm64 and CI's x86_64); `scripts/build-pages.sh` = the Cloudflare
  build (stages .data/wasm into engine/wasm/pkg, builds+assembles the
  Designer, merges it under `/designer/`, strips its own _headers —
  root `public/_headers` carries both CSP scopes; and
  `inject-csp-hashes.ts` swaps the `__INLINE_SCRIPT_HASHES__` token for
  the sha256 of the inline scripts VitePress actually emitted, keeping
  the site scope's no-'unsafe-inline' stance — the token appears ONCE,
  and its survival is a build failure). `.vitepress/config.mts` holds the
  ONE `HOSTNAME` constant every absolute URL is built from (sitemap
  `<loc>`s, canonicals, card URLs) — a custom domain moves it in one
  place; `transformPageData` applies `seo.ts` to every page, and each page
  carries its own `description` frontmatter (the `ja` locale sets its own
  default, so a Japanese page never inherits the English sentence).
  `public/robots.txt` replaces Cloudflare's managed file: its Content
  Signals preamble VERBATIM (no signal expressed — that is a policy
  decision) plus the crawl grant and the `Sitemap:` line. Gates: `make site:verify` /
  `site:check` / `site:build` (CI job
  `site`); `make site:wasm-release` is release-only and in no gate. Font tiers: immediate = noto-sans Regular+Bold (~1.2 MB),
  lazy-ja = BIZ UDP pair (~8.9 MB — ja-JP's default family);
  ipamj-anything stays static-PNG only (45 MB > the 25 MiB cap).
- `.github/actions/java-m2-cache/action.yml` — composite action the java rows of
  `ci.yml` (`sdk` matrix, `install-proof`) run their make target through: restores
  `.cache/java-m2` (key from `sdk/java/pom.xml`), builds with `JAVA_M2_SEED`, and
  saves the image's Maven repository (`sdk:java:m2-export`) when the key did
  not match exactly and the export succeeded, so Maven Central's 429 on shared
  runners only matters when the pom changes or the seed lacks something.
- `.github/workflows/ci.yml` — the merge bar: every job on every PR and `main`
  push, no path filter. Its last job `all-gates` (named `All gates`, the one
  check for the branch rule of `main` to require) prints the jobs in its `needs`
  whose result is not success and fails if there is one; a new job goes into
  that list (`make ci:check`).
- `.github/workflows/codeql.yml` — CodeQL over the workflows only
  (language `actions`, advanced setup; default setup must stay off). The
  one CI analysis that is not a `make` target; why, and what it can and
  cannot say, is `docs/agents/verification.md` § Code scanning. Runs on
  PRs and `main` pushes touching `.github/workflows/` or
  `.github/actions/` (no schedule); `github/codeql-action` is SHA-pinned.
- `docs/` — the doc set (`docs/engine/` = the per-feature template
  reference; `docs/migration-thinreports.md` = the worked migration
  walkthrough; `docs/mockups/` = per-design-session handoff artifacts,
  deleted once shipped — currently empty).
- **`.claude/hooks/` + `.claude/settings.json`** — the only tracked part of
  `.claude/` (`.gitignore` narrows the directory rather than excluding it):
  two hook scripts and the settings file that registers them, three files in
  all (`git ls-files .claude`). Two POSIX-sh scripts reading a
  hook event on stdin and writing at most one decision: `guard-bash.sh`
  (PreToolUse over Bash — denies a piped gate, a HEAVY command (`is_heavy` in
  `heavy_verdict`, the one list: cargo, docker run/build, pnpm/npm/npx
  test·build·tsc·vitest·playwright, gh run view --log / watch, claude -p)
  piped into tail/head/grep/less/awk NR/sed -n — redirect to a file and read
  it; `| tee file` is allowed, a filter after it is not — `make -n`, a host `cargo`, a
  commit with signing disabled or an attribution trailer, a commit, merge or
  pull that skips or redirects the commit hooks (`--no-verify` or a prefix of
  it, commit `-n`, core.hooksPath, an alias or an include set by `-c`,
  `--config-env`, the environment or `git config`, an assignment to
  SHOJIKU_GITLEAKS_DOCKER, or to a variable whose name has an upper-case
  letter and is not in a short list, when the assignment is written before the
  git invocation, exported in the same command, or written as a statement of
  its own while the variable is set in the Claude Code environment or is named
  PATH, HOME, TMPDIR, GIT_*, DOCKER_*, XDG_* or SHOJIKU_* — PATH, HOME and
  DOCKER_HOST, for example, can each replace what the hook runs), a
  commit, merge or pull while the project clone's shared hooks directory does
  not hold `.githooks/` exactly as committed in HEAD or origin/main (or while core.hooksPath
  is set), a push at `main`, a
  `git reset --soft` onto a remote-tracking ref (no local squash: GitHub's
  squash merge makes the one commit);
  ASKS on `gh pr merge`; notes a bare `make` in a worktree, a `pgrep` watcher,
  an unquoted `--include` glob, a `git add -f` on the lockfile) and
  `guard-edit.sh` (PostToolUse over Edit/Write — notes only: the `.rs`
  300-line cap and `//!` header, the gui 150 executable-line cap, work-item
  codes reaching tracked files).
  **The ASK is advisory, not a control.** A session running under bypass
  permissions auto-approves an `ask` decision, and that is the mode an agent
  cycle runs in — measured: `gh pr merge` went straight through with no
  confirmation surfaced. So the per-change merge authorization is enforced by
  the cycle's own policy and by the human answering, exactly as before; the
  hook only records the intent. Every DENY does work under that mode, which is
  why the rules that must hold are denies.
  **The deny/note predicates are scoped to the command they are about, and that
  is load-bearing rather than tidy.** `make -n` and a piped gate are decided
  per INVOCATION of make, from that invocation's own words (`make_verdicts`, over
  the `GITSCAN` whole-command read below, which records each command-position
  `make`, its arguments and whether an unquoted `|` ends it), because a
  whole-string test denies `grep -n`, `head -n` and `sort -n` whenever make is
  mentioned anywhere in the same call — which is the ordinary shape of running
  a gate and then reading its log. Only a GATE counts: `make`, `make help` and
  `make --version` ask for nothing that can be reported green.
  **Separators are decided by the shell's reading — quoting, every line, heredoc
  bodies as data — and each earlier approximation failed open somewhere.** A raw
  string match was wrong in BOTH directions: a quoted `|` or `-n` DENIED a
  legitimate call (`make gui:test F='a|b'` is the ordinary way to run two
  suites), while a quoted `;`, `&&` or `||` truncated the scan and let
  `make gui:test F='a;b' | tail -40` THROUGH. A quote-blanking per-line view
  fixed that but `exit`ed on the first line, so `cd x` then a piped gate on line
  2 was allowed. Reading the whole command once settles all three and keeps a
  heredoc body that merely names a piped gate — prose about this rule — from
  being one; `||`, `>|` and `2>&1` are not pipes. A scan that fails denies, as
  for the git rules. The `$MAKE` regex survives only as the worktree NOTE's
  presence test, which reads the raw string (so a quoted `; make …` can still
  earn the note).
  `at_command_position` is the general form of "is this a command or just a
  name", and the cargo rule uses it. It reads the command names `GITSCAN`
  (below) records, so the shell's own reading decides. It used to tokenize
  each LINE of the blanked view, and every refinement of that missed a shape:
  a quoted argument with a space after a separator opened a command position
  inside the quotes (twelve wrong denials across two cycles, six of them on the
  edits documenting and fixing the first six), and later a heredoc body line
  starting with the word, or a prose `(no` taken as a subshell whose NEXT word
  is the command. A guard that refuses the documentation of its own defect
  stops being read as a decision, which is the failure mode the whole
  directory exists to avoid.
  **The git rules (the two push rules and the signing rule) go one step further
  and read the git INVOCATION's own words** through `GITSCAN`, which walks the
  whole command once as the shell would and records each command-position `git`
  as its global options, subcommand and arguments; one scan (`git_verdicts`)
  answers all three rules. The push rules decide from a refspec's DESTINATION and
  the push's own flags (`--mirror`/`--all` carry main); the signing rule from
  that invocation's `-c` options, the flag on a command that takes it, or git's
  environment spelling (`GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_KEY_n`/`VALUE_n`,
  prefixed or exported). Anchoring only the `git` verb had left them testing
  `push`, `-f` and `main` (or the signing flag) anywhere in the call, so a
  command that pushed nothing — prose beside an `rm -f` and a
  `git worktree list` — was refused as a force push to main.
  **The reader has to fail CLOSED, and its first version did not.** A
  zero-context review found it ending the git command at `(`, `)` and a
  backtick (so `git -C $(pwd) push -f origin main` went through), reading a
  here-string `<<<` as a heredoc and skipping the rest of the command, and
  discarding the environment prefix — seven spellings the old whole-string match
  had denied. So a substitution or subshell is a NESTED level the outer command
  resumes after, a heredoc body is skipped only when its closing line exists
  (`<<""` closes on an empty line) and its command is not a shell (`sh <<EOF`
  is commands, and is read), and an assignment counts where one can
  stand — a command position, or after `export`/`declare`/… — never as a
  search pattern. Transparent prefixes (`sudo`, `env`, `command`, …) and the
  words that open a command (`then`, `{`, …) keep the command position open.
  **Speed is part of failing closed**: the hook's 10 s timeout means a slow scan
  decides nothing and the push proceeds. A second zero-context pass found the
  reader quadratic under macOS's `/usr/bin/awk`, whose `substr(s, i, 1)` costs
  the length of `s` (an 850 KB command took 14 s; mawk and gawk stayed fast),
  and quadratic in every awk on a burst of unclosed `<<`. So characters are read
  from a moving 4096-character window, heredocs through a line table built once.
  A third pass found the SAME cost one layer out in the per-line quote-blanking
  view the make rules then used (a 400 KB single-line command took 11 s); that
  view is gone, and the make rules ride the same scan. `scripts/check-hooks.sh`
  carries four large commands — many lines (ending in a push, and in a piped
  gate), many unclosed heredocs, one long line — that must be denied within
  5 s. A scan that FAILS denies rather than going quiet — the
  self-test breaks awk to prove it. That pass also found a `0x01` byte splitting
  the awk record and discarding the push before it, a shift inside `$(( … ))`
  arming a heredoc skip, and a substitution inside DOUBLE quotes going unscanned;
  all three are handled and pinned. What the text cannot decide it does not guess at: an
  omitted refspec, a refspec in a variable, a quoted `sh -c '…'`, `$'…'`
  quoting. The work-item-code
  pattern lists its prefixes for the mirror-image reason: the general
  `[A-Z]{2,}-[0-9]+` shape matches `UTF-8`, `SHA-256`, `OFL-1` and every sample
  order number, and a note that fires on almost every edit teaches people to
  ignore it. **A list rots, and this one had**: six live two-letter families
  and two hyphenated ones — `SKILL-` and `DOC-`, both current queue items —
  were invisible to it, so the guard could not see the codes of the work being
  done to it. The script now carries the command that re-derives the
  population, and the rule for admitting a family: it must name OPEN WORK —
  not a member count, since three of the eight have one member each — AND
  count zero over the tracked tree first, which is what kept `LB` out (UAX
  #14's own rule names; `LB19` is cited in `engine/layout`). Its fixtures are
  one per FAMILY: a single line naming all eight passes while any one of them
  matches, because the gate reads note-versus-silent and never the note's
  content. No gate can catch the next rot, because the queue defining the
  population lives outside this repository.
  The shape — controls as code, and a hook as the approval gate an agent can
  drive up to but not through — is the Build and Deploy half of Anthropic's
  AI-native SDLC playbook (https://claude.com/blog/the-ai-native-sdlc-playbook),
  which is what prompted this directory.
  **The rules in it were carried as prose in the untracked development
  skills and broken anyway**; they are tracked because settings are read from
  the WORKING DIRECTORY and every cycle works in a git worktree, so an
  untracked hook never fires where the work happens. `scripts/check-hooks.sh`
  is the gate (`make hooks:verify`, job `versions`): it asserts both halves —
  the deny cases blocked AND the legitimate spelling beside each one allowed —
  and refuses a run in which fewer than eight denies fired, since a hook that
  quietly stops deciding reddens nothing on its own.
  **Read a change here as CODE, not as config.** These scripts execute on every
  Bash and Edit/Write tool call in whatever checkout they sit in, so a pull
  request touching them runs on the reviewer's own machine the moment the
  branch is checked out, with that reviewer's privileges. `make hooks:verify`
  checks that the deny table still behaves; it has nothing to say about what a
  hook script does.
- **`.githooks/` + `.gitleaks.toml` + `.gitleaksignore`** — the secret scan.
  `.githooks/pre-commit` is a git hook, not a Claude Code hook: `make
  secrets:install` (`scripts/install-commit-hooks.sh`) copies it and
  `pre-merge-commit`, as committed in HEAD (or origin/main), into the clone's shared hooks
  directory (`git rev-parse --git-common-dir`/hooks), so it runs for every
  `git commit` and merge commit in every worktree and on every branch of the clone, whoever commits.
  The install refuses when core.hooksPath is set (git would then not read that
  directory; a local `.githooks` value from an earlier install is removed) or
  when that directory holds another pre-commit. The hook writes the staged blob
  (`git cat-file`, so no .gitattributes conversion applies) of every file that
  differs from HEAD (the index git is about to record, so `commit -a` and
  `commit <path>` are covered) into a temporary
  directory (created inside the git directory, which a Docker VM that shares
  only `$HOME` can still mount) beside a generated check token that gitleaks
  must report, runs (with `--ignore-gitleaks-allow` and
  `--max-archive-depth=8`, so neither the inline `gitleaks:allow` marker nor an
  archive hides a value)
  gitleaks over them in a
  `--network none`, `--pull never` container with a read-only mount and the
  `.gitleaks.toml` committed in HEAD (origin/main's when HEAD has none), and refuses the commit on a finding
  (rule, file and line; values redacted) or when it cannot scan (jq missing,
  Docker stopped, the image not pulled, gitleaks failing, the check token not
  reported). `pre-merge-commit` runs the same script for a merge commit. git
  does not run either for cherry-pick, rebase, revert, am or commit-tree. Its `IMAGE=` line is
  the only gitleaks image pin; `mk/secrets.mk` reads that line with sed.
  `guard-bash.sh` is what keeps a session from skipping the pre-commit hook
  (see the hooks entry above); it also refuses a commit, merge or pull while
  an installed copy is missing or differs from `.githooks/` in both HEAD and origin/main of
  `$CLAUDE_PROJECT_DIR` (out of date, or edited without a commit), reading only
  the project clone's state, never the command's target directory. `.gitleaks.toml` is gitleaks's default rule set plus
  `generic-api-key` allowlists matched on the reported VALUE, never a path; a
  fixture that looks like a key is built at run time instead of allowlisted.
  `.gitleaksignore` lists, by fingerprint, the findings in commits made before
  the hook existed; only `make secrets:scan` reads it. `make secrets:scan`
  (run by hand; no CI job runs it) first checks that a generated value for
  each of four rules is reported and one example of each allowlisted shape is
  not, then scans the whole history (the git common directory, mounted at a
  fixed container path so a worktree gives the same result). `make
  hooks:verify` runs real commits through the hook, installed by the same
  script the install uses, against a `docker` stub
  that writes no report unless the hook passes `--network none`, `--pull
  never`, a read-only `/scan` mount, `--max-archive-depth=8` and `--config`,
  and refuses a passed configuration that holds the word `WIDENED` (a case
  stages one, so passing the staged `.gitleaks.toml` fails).
- **Top-level `skills/`** — the product-facing AI skills, kept OUT of
  `docs/` so `npx skills add <owner>/shojiku` discovers them (flat
  `skills/<name>/SKILL.md`, `name`+`description` frontmatter — these are
  for people USING Shojiku, not for working on it):
  `shojiku-template-author` (author from requirements; owns the
  canonical **Engine access** MCP-first/CLI-fallback command table the
  others reference — never restated), `shojiku-render-debugger`
  (validate→preview→inspect loop), `shojiku-thinreports-migrator`
  (legacy `.tlf` → visual regeneration, no parser),
  `shojiku-definitions-author` (derive definitions.yml + the
  params-building code from an existing schema/DB/API source; proves
  the mapping via the `params_*` validation diagnostics; references
  the deploy recipes' SQLite shape),
  `shojiku-recipe-booklet` (a Japanese recipe video → a printable
  booklet in the READER's language, Japanese nowhere in the output:
  schema.org `Recipe` JSON-LD extraction, implicit Japanese cooking
  technique spelled out, local sourcing/substitutes, step stills from
  the page or — kurashiru has none — from `video.contentUrl` via
  ffmpeg. The ONLY skill that BUNDLES a template
  (`template/*.yml`, so a standalone `npx skills add` install still
  works); that copy is byte-gated against
  `examples/lifestyle/recipe-booklet-en/`).
  `skills/evals/` holds ONE eval case per skill — the case tree
  `make skills:verify` gates and `make skills:eval` runs. A case aims at a
  decision the skill exists to force (the template author refusing to predict a
  render, the migrator refusing to write a `.tlf` parser), never at whether the
  rule's WORDING is present: a model that has loaded a skill quotes it back, so
  a grep-shaped grader passes for free.
- `mk/` — Makefile includes, ONE FILE PER SCOPE: `engine.mk`, `gui.mk`,
  `site.mk`, `sdk.mk`, `docker.mk`, `hooks.mk`, `secrets.mk`, `skills.mk`, `investigate.mk`, `proof.mk`,
  `release.mk`, `ci.mk` (twelve — `ls mk/` is the check). Each holds both halves of
  its GATES — the public `<scope>:<job>` wrapper and the private
  `_<scope>-<job>` target carrying the recipe; a NON-gate target (the two
  model-calling ones in `skills.mk`, the `docker:clean:*` housekeeping in
  `docker.mk`) carries its recipe directly, because the
  private half exists for the quiet PASS/FAIL treatment a gate needs and a
  non-gate does not. `make make:check`
  refuses a target filed under the wrong one. The root `Makefile` keeps
  the sanctioned-commands header, the shared variables, `help` / `quiet` /
  `verify`, and the gates belonging to no single scope (`reference:*`,
  `examples:*`, `sbom:*`, `version:check`, `clean*`, `make:check`).
  `investigate.mk` = the `investigate:<thing>` surface (tree /
  last-error / docker / gates / pins). NOT gates: they print state and
  check nothing, which is why they are a separate file; `make help`
  still lists everything via `$(MAKEFILE_LIST)`.
  `engine.mk` also holds the on-demand, local-only jobs outside `verify` and
  CI: `engine:fuzz` (cargo-fuzz) and `engine:mutants` (cargo-mutants at
  `CARGO_MUTANTS_VERSION`, installed on the cargo volume on first use).
  `_engine-mutants` on the host writes `.make-logs/mutants.diff` (the `.rs`
  changes under `engine/` since the merge base with `MUTANTS_BASE`, default
  `origin/main`) and `.make-logs/mutants.files` (`git ls-files -co`). In the
  cargo container it copies those files to `/tmp/mutants-src` and runs
  cargo-mutants `--in-place --in-diff` on the copy, building into
  `engine/target/mutants`. Results land in `.make-logs/mutants.out/`.
  `gui.mk` holds the gui/ counterpart, `gui:mutants` (@mizchi/mutator,
  pinned in `gui/package.json`; local only). `_gui-mutants` computes the
  merge base with `MUTANTS_BASE` on the host, skips each Designer package
  with no change under its `src/`, and runs `mutator --since <base>` per
  package in the full `GUI_MUTANTS_IMAGE` (the slim `NODE_IMAGE` has no
  git), mounting the git common directory read-only at its host path (and
  over `/repo/.git` in the main checkout) so the host's index is not
  rewritten. The gate is `--fail-on-survived --threshold-break 100`
  (NoCoverage counts). mutator inserts mutants through a Vite transform,
  never into the source files; its cache is `gui/<package>/.mutator/`, its
  reports `.make-logs/gui-mutants/<package>/`.
  Verbosity is a FLAG, not a second name: every gate is quiet by default
  and `V=1` gives the raw output, so a job never has two spellings that
  differ by one punctuation mark.
- `scripts/` — repo gates (`skill-eval.py` — `make skills:verify` (offline)
  and `make skills:eval` (calls a model, NOT a gate): the eval suite over the
  skills. `check` parses every case in `skills/evals/`, validates it against
  the schema `claude plugin eval` itself enforces, and fails when a product
  skill has neither a case nor an exemption carrying a reason; `run` puts each
  case to a fresh agent in a `mkdtemp` sandbox and scores the transcript, which
  it WRITES (with the prompt and the tool trace) to
  `<cases>/results/<timestamp>/run-N-{with,no}-skill/`; a failing grader names
  that directory. The two ablation arms get separate leaves on purpose — a
  collision would overwrite the evidence for one with the other, and the scores
  would not show it.
  **Being outside the checkout is not what isolates it** — that only stops
  `CLAUDE.md` auto-loading, and a measured baseline run in a temp directory came
  back quoting `examples/business/pickup-slip-ja/legacy/pickup_slip.tlf` by name.
  The sandbox therefore carries a settings file denying reads of `~` and of the
  repository. Only `Read(path)` deny rules are honoured (a `Glob`/`Grep` rule is
  inert), `Read(//**)` is too blunt because it denies the sandbox too, and
  `--restricted` hides the skill under test. `--ablation` runs each case a
  second time WITHOUT the skill and reports the delta: a case that scores the
  same either way is measuring the model, not the skill. The case format uses the
  official schema's key names and bounds, and rejects what it rejects — so the
  CASES survive if that command opens up; this script is the replaceable part.
  The sandbox does NOT exclude the operator's own skills (`--settings` merges,
  `--restricted` and `--bare` each break something worse), so a score depends on
  `~/.claude` and a `tool_used` grader needs `input_match` to name the skill
  under test. It never executes author-supplied code: `scaffold_script`
  is refused rather than gated behind a flag. Self-tested first against
  `scripts/fixtures/skill-eval/` — a good tree that must stay silent and one
  bad tree per rule that must fire, plus an assertion that every rule id the
  source can emit HAS a bad fixture, `check-line-budget.sh`,
  `check-versions.sh` — `make version:check`, CI job `versions`: every
  place naming a shojiku RELEASE COORDINATE (cargo path-dep pins, maven
  dependencies by groupId, `PackageReference Include="Shojiku"`, the npm
  version, the four per-language version constants, `shojiku-<semver>`
  artifact filenames, release download URLs, the assembly's `VERSION=`)
  must equal `[workspace.package]`. The rules are TREE-WIDE and
  structural rather than a list of known files, because the failure it
  exists for IS an incomplete list; each carries a measured MINIMUM hit
  count so a rule that silently stops matching fails instead of reading
  clean, and a self-test runs the real scanner over a known-bad fixture
  (one case per rule, both escape hatches) before the tree is touched.
  `check-publish-workflow.py` — `make release:check`, CI job `versions`, host
  python3 + PyYAML, not in `make verify`: what has to stay true of
  `publish-packages.yml` (trigger, approval, per-job permissions and secrets in
  the table `JOBS`, pinned actions, `cargo publish --no-verify`, no container
  or services in a publishing job, no publish after a failed build), and that no other workflow uses its secrets or the
  `release` environment. `problems(files)` maps file names and contents to the
  list of problems and does no I/O; `main` reads the folder, prints and sets
  the exit code. A job missing from `JOBS` gets no permission and no secret.
  `check_publish_workflow_test.py` runs first in the same target.
  `check-ci-summary.py` — `make ci:check`, CI job `versions`, host python3 +
  PyYAML (jq for the shell suite), not in `make verify`: the job named
  `All gates` in `ci.yml` waits for every other job with `if: always()`,
  `pull_request` leaves no PR out, no job has `continue-on-error`.
  `check(content)` returns the job count and the problems and does no I/O.
  `check_ci_summary_test.py` runs before it, `ci_summary_shell_test.py` (the
  real job's shell under `bash -e`) after it.
  `workflow_yaml.py` — `parse(content)`, the ONE reading of a workflow file,
  imported by those two checkers.
  `gate-diagnose.sh` — the failure READER beside `gate-culprits.sh`:
  culprits answer WHICH FILE, or for a failed quiet `docker-build.sh` build
  WHICH STEP (the `docker build failed at step #N` heading + that step's
  last lines); diagnose answers WHY and prints the command that fixes it
  (flake -> re-run one gate; `--locked` refusal -> `make <scope>:lock`;
  example drift -> `make examples:render`). Both normalise
  ANSI + the `pnpm -r` package prefix first, should match the tool's OWN
  output rather than a script name or flag (every log echoes its recipe
  line, so `gate-lock` / `--locked` appear in passing runs too; the biome
  and reference remedies still key on a name), and both are
  validated by inducing a real failure, never by reading the regex.
  `coverage-why.sh` — `make engine:coverage-why`, the reader of a red
  coverage gate: lcov.info for the uncovered / never-called lines (its
  one-copy-only section is kept for a report with several SF blocks per file;
  the current cargo llvm-cov writes one, already the union of the copies),
  and (needs `jq`) `engine/coverage.json`, which the gate writes only when it
  fails, for NO SINGLE COPY RUNS EVERY LINE — functions whose every copy (own
  unit-test build, build linked into a dependent, generic instance) skips a
  line another runs. llvm-cov merges the copies by the largest line count and
  the largest covered-line count, taken separately, not by the union of
  covered lines. LINE TOTAL SHORT is only what those leave unnamed.
  `gate-lock.sh` — one gate per working tree (re-entrant; the outermost
  hold makes an id, `<UTC time>-<pid>-<random>`, writes it to `<lock dir>/id` and
  exports it as `SHOJIKU_GATE_ID`; on exit it runs `gate-volume.sh
  release <id>`, from the EXIT trap only, and removes the lock dir only while
  `<lock dir>/id` is that id). `gate-volume.sh` — the cargo build volumes of one gate: every
  engine container runs through it (`TARGET_DOCKER`), which at the first engine
  container of the outermost hold writes the record
  `~/.cache/shojiku/gates/<id>` (the lock dir's path and the host name — `scutil
  --get LocalHostName` on macOS, else `uname -n`; `XDG_CACHE_HOME` honoured); every engine container of a hold first makes `shojiku-gate-<id>-build` (at `/build`, with
  `-e CARGO_BUILD_BUILD_DIR=/build`) and `shojiku-gate-<id>-target` (OVER
  `/repo/engine/target`, so no in-container path changes), both labelled
  `io.shojiku.gate=<id>`, and removes them on `release`. A recorded hold is
  held while its lock dir still carries the id, else ended; no pid is looked at,
  and only the holds recorded by your user on this host are candidates. One removal serves the start of a hold, `release` and
  `clean`: stopped containers, then `docker volume rm` per volume; the record
  goes only when every volume did, and stays when docker refuses (a container
  mounts it) or cannot list. At its first container a hold first removes
  those of ended holds (`gate volumes: removed N left by dead gates`), then asks
  `deps-image.sh ensure` once and, when that names an image,
  initialises `/build` with `docker run --rm --pull=never -v <build>:/build
  <image> true` (an image another tree removed meanwhile, or a failed
  initialisation, is one line and a cold build with an empty `/build`, never a
  failed gate). `engine:coverage` sets `CARGO_BUILD_BUILD_DIR=/build/llvm-cov-target`
  itself (`COVERAGE_BUILD_DIR`). `status` / `busy` / `clean` back
  `investigate:gates` / `docker-clean.sh` (`status` and `clean` report each
  volume as held, ended, or not recorded; `busy` reads records and lock dirs
  only); `clean` also calls `docker volume rm` once for each volume
  `shojiku-target-<k>` of the pool this replaced that has no `<k>/lease` (a
  gate of an older checkout), removing no container first, and never writes to
  that pool's state directory `~/.cache/shojiku/target-pool`: one `kept
  directory` line gives the command that removes it. Off
  (`GATE_VOLUMES=0`) under `CI` and outside a gate lock: docker runs unchanged
  and engine/target stays on the bind mount.
  `docker-clean.sh` — the `docker:clean:*` housekeeping: stopped containers
  of a `shojiku-*` image or volume, the volumes of ended gates and of the earlier
  target pool (through `gate-volume.sh clean`, run under the gate lock; `SLOT=`
  is refused, exit 2), the cache volumes and the pre-toolchain-image
  `shojiku-cargo`/`shojiku-rustup`, this WORK_TAG's built images and every pin
  of the toolchain image; the caches and images are kept while
  `gate-volume.sh busy` reports a gate that holds volumes. Every resource
  prints a `removed` / `kept` line with
  the reason; the fuzz corpus, other WORK_TAGs' images, base images and the
  default builder's build cache are only listed. The image/volume names come in from make, so
  none is re-derived in the script. `docker-clean.sh cache` prunes the cache of the
  builder `shojiku` only (`buildx prune --builder`; removes nothing when the builder
  does not exist yet; a stopped builder is started first; pruned even while a gate
  holds volumes, since buildkit does not prune the cache records a running build uses) — never the default
  builder's cache, never `buildx rm`.
  `docker-build.sh` — every image build the make targets and the e2e / install-proof
  scripts run: `docker buildx build --builder $SHOJIKU_BUILDER --load "$@"`, creating
  the docker-container builder (from `$SHOJIKU_BUILDKIT_IMAGE`, with `--bootstrap`) on
  first use, ignoring the create error when a concurrent make created the builder first.
  A builder keeps the endpoint of the docker context it was created on; after switching
  docker context, run `docker buildx rm shojiku`; the next build creates the builder again
  on the new context. Both names come from the Makefile.
  A first-argument `-q` is quiet mode: `--progress=plain --iidfile`, the build output
  goes to a mktemp file; success prints the image ID + newline (as `docker build -q`)
  and, on stderr, only the builder-creation line when it creates the builder; failure
  prints the whole log, then `docker build failed at step #N; its last 30 lines:` and
  the last 30 `#N ` lines (N = the first `#N ERROR:`; no such line, no heading).
  Any argument other than a first-argument `-q` that starts with `-q`, or is `--quiet` or
  `--quiet=...`, exits 2 before any docker call, and so do `--progress`/`--iidfile`
  in quiet mode.
  The cache of the default builder is shared by every repository on the daemon;
  the cache of builder `shojiku` is what `docker-clean.sh cache` prunes. The buildkit container does
  not use the daemon's registry-mirrors, so image pulls during
  builds go to the registries directly. `scripts/release/assemble.sh`
  still builds with plain `docker build` (it runs on release runners, outside make).
  `check-toolchain-pins.sh` — the toolchain image's `ARG` defaults vs the
  Makefile's pins of the same names (its `PINS` list; exit 1 on a mismatch
  or a pin it cannot read; `--github` appends `rust=` / `llvm_cov=` (the
  tag) and the `build_args` lines to `$GITHUB_OUTPUT`). Run by
  `toolchain-image.yml`, `engine:budget` and `docker:toolchain`.
  `check-toolchain-image.sh <image> [<platform>]` — runs a built toolchain
  image once and compares each tool's reported version with the Makefile's
  pins, plus the wasm32 target and git. Run by `docker:toolchain` and by
  `toolchain-image.yml` over the pushed digest, per architecture.
  `deps-key.sh [--github]` — the deps image's tag: the first 16 hex of a
  sha256 over `engine/Cargo.lock`, every `engine/**/Cargo.toml` (not
  `engine/fuzz`, not `target/`), `engine/.cargo/config.toml`, the Makefile's
  `TOOLCHAIN_DIGEST`, `docker/deps.Dockerfile`, `scripts/deps-warm.sh` and
  itself (path and content of each). POSIX sh, no Docker, `sha256sum` or
  `shasum`; `--github` appends `key=` to `$GITHUB_OUTPUT`. Run by
  `deps-image.yml`, `deps-image-prune.yml` (main's key) and `docker:deps`.
  `deps-tag-exists.sh <image> <tag>` — prints `true`/`false` for a registry
  tag; `false` only for not found / manifest unknown / 404, or for `denied` /
  403 when the packages API says the package does not exist yet; any other
  failure exits non-zero. One definition for the jobs of `deps-image.yml`.
  `deps-attested.sh <image> <tag> <owner/repo>` — `true`/`false`: does the tag
  carry an attestation signed by `deps-image.yml` (`gh attestation verify`);
  `deps-image.yml` uses it to attest a tag whose merge job failed before
  attesting.
  `deps-warm.sh` — run INSIDE the deps image build, in `/repo/engine`: the
  cargo commands, one per gate recipe of `mk/engine.mk` (each commented with
  its gate), then deletes the workspace units under `/build`. A command that
  drifts from its recipe costs a cache miss, never a wrong result; find drift
  with `cargo test --workspace --locked --no-run -v` over a volume
  initialised from the image (registry crates `Fresh`, not `Compiling`).
  `deps-prune.sh <owner> <dry-run> <main-key>` — collect (every package
  version, and the manifest of each from the registry; any answer other than
  HTTP 200 stops it), decide (`deps-prune.jq`), delete in the decided order.
  `deps-prune.jq` — the pure decision: a version is deleted when it belongs
  to the unit (itself plus everything reachable through manifest-list,
  attestation-subject and `sha256-<hex>` fallback-tag edges) of an expired
  root (tags all 16-hex keys, none the main key, older than 30 days) and to no
  unit of a root that stays; roots first, then the versions they point to. It
  fails on a version without a manifest or when no version carries the main
  key. `check-deps-prune.sh` — its self-test over
  `scripts/fixtures/deps-prune/<case>/` (`versions.json`, `manifests.json`,
  `main_key`, `now`, `expected` ids written by hand), then runs
  `deps-prune.sh` against emulations of `gh` and `curl`
  (`scripts/fixtures/deps-prune-stubs/`: arguments parsed as the real tools do,
  `--jq` applied to paged output, the registry's headers and error bodies) and
  checks the exact DELETE calls and exit status over every fixture in delete
  mode, plus dry run, order, collect and delete failures; it also runs
  `check-deps-prune-props.py` (python3, seeds 1..300, the first 50 also end to
  end through `deps-prune.sh`: random listings checked
  against reachability properties computed independently of the jq: nothing
  reachable from a root that is not expired is deleted, the deleted set is
  exactly the expired units minus the kept units, roots first, an incomplete
  input fails with no output); run by
  `deps-image-prune.yml` before every deletion and on a pull request that
  changes those files (not a make target).
  `deps-image.sh ensure` — prepares the deps image for the current tree and
  prints the image reference to initialise `/build` from (one line on stdout),
  or nothing for a cold build; the status line (local / pulled and attested /
  unavailable / attestation failed) goes to stderr. Order: the key
  (`deps-key.sh`; its failure is the only non-zero exit besides exit 2 for
  arguments other than `ensure`), `docker` installed, the local image
  `<repo>:<key>`, `gh` installed and logged in to github.com,
  `docker buildx imagetools inspect` for the digest (no pull; its stdout and
  stderr are captured separately without a temporary file; a failure is not
  classified: one fixed "registry lookup failed" line and the whole stderr,
  indented; the value must be exactly `sha256:` and 64 lower-case hex digits,
  judged over the whole value), `gh attestation verify oci://<repo>@<digest>`
  with `--repo kengos/shojiku` and the signer workflow `deps-image.yml`,
  `docker pull <repo>@<digest>`, and only then `docker tag` to
  `<repo>:<key>` — so a tagged image has been verified, and a run that stops
  early leaves an untagged image that the next run verifies again. The script
  traps no signal and holds nothing to clean up; stdout names an image only
  after the local check or the tag step has completed. Once the current image
  is present, the images of every other key (16 lower-case hexadecimal
  characters, the form `deps-key.sh` prints; listed digits, not a range, so the
  match does not depend on the locale) of the repository are removed unless a
  running container uses them; on a cold build nothing is removed. Another
  working tree's `ensure` can remove the printed image, so a
  caller runs it with `docker run --pull=never`. `$DEPS_IMAGE_REPO` names the
  repository. It has no caller yet: the gates do not run it until they are
  wired to it.
  `check-deps-image.sh` — its self-test, one case per output line plus the
  old-key, stopped-earlier-run, digest-shape and verification paths, over
  `scripts/fixtures/deps-image-stubs/{docker,gh}` (emulations that parse their
  arguments as the real tools do for exactly the calls the script makes, fail
  on another repository, are driven by environment switches, and log every
  call, read-only ones too, and every call they reject). Every case, the key
  and usage cases included, compares the whole stdout, the whole stderr and the
  log of every docker and gh call byte for byte, and the exit status (run under
  `LC_ALL=en_US.UTF-8`, plus one case with only `LC_COLLATE`). Run by
  `make docker:scripts` (no Docker, seconds; CI job `versions`).
  `check-gate-volume.sh` — the self-test of `gate-volume.sh`, of the hold id of
  `gate-lock.sh` and of `docker-clean.sh volumes`, over
  `scripts/fixtures/gate-volume-stubs/docker` (answers every call from one state
  file of volumes, containers and images, as Docker 29 does; the only faults are
  an unreachable daemon and a failing n-th call; logs every call and rejects
  unknown ones) and an emulated `deps-image.sh`. Scenarios: outside a lock and
  volumes off; first and second container of a hold, the cold builds; a volume
  or the record that cannot be made; ended, held and unrecorded holds at the
  start of a gate (stopped and running containers, partial removal, a failing
  list); `release`, `busy`, `status`, `clean`, the earlier target pool; whole
  gates under `gate-lock.sh` (two containers, TERM with a container still
  building, TERM and INT releasing once, a lock taken over by another id,
  SIGKILL, two worktrees at once, a failing release); the lock
  refusal, `SLOT=` and usage. Each case compares the whole stdout, stderr and
  call log, the volumes, containers and records left, and the exit status.
  `CHECK_SH=<shell>` picks the shell under test; `make docker:scripts` runs it
  with the default `sh` and with `/bin/dash`.
  `pinned-tools.sh` — SOURCED inside an engine container (the Makefile's
  `PINNED_TOOLS` prefix passes the pins and sources it; `engine:deny`,
  `engine:wasm`): `pinned_tool cargo-deny|wasm-bindgen|wasm-opt` keeps the
  image's copy when it reports the Makefile's version, else fetches that
  release (checksum-checked, same URLs as the Dockerfile) into
  `$CARGO_HOME/tools/<tool>-<version>-<arch>/` and puts it first on PATH —
  so a pin can lead `TOOLCHAIN_DIGEST` without a stale tool running. It also
  puts `$CARGO_HOME/bin` LAST on PATH: cargo otherwise searches that
  directory first for `cargo deny`, ahead of the checked copy.
  `check-make-namespace.sh` — `make make:check`, the invariant over the
  target surface itself (CI job `versions`, no Docker): a target defined in
  `mk/<x>.mk` belongs to scope `<x>`, a public target is colon-named or
  one of five allowlisted bare names, every `$(call gate,…)` names a
  defined internal and labels itself correctly, every `.PHONY` entry has a
  rule of its own (make answers a declared-only name with "Nothing to be
  done", so it passes for a target however a doc spells it), and every
  `make <target>` named in code ANYWHERE in the tracked tree — a backtick span, a shell
  fence, a yaml `run:`/`target:`, including a name a CI matrix builds by
  interpolation — is a target that EXISTS. That last rule is the only
  thing in the repo that can catch a doc teaching a command that was
  renamed away, and it reads every tracked file rather than a chosen set
  of extensions (Dockerfiles, Rust and TypeScript doc comments, `.toml`,
  `.json` and `.gitignore` all carry these commands). Self-tested over
  `scripts/fixtures/make-namespace/` (one seeded violation per rule plus
  a waived line that must not count) before it reads the real tree, with
  a `make-namespace-exempt: <reason>` per-line hatch.
  `check-work-item-codes.sh` — work-item codes (the forward-looking set's
  entry names) must not reach the TRACKED text; reads `git ls-files`, so a
  new file is only scanned once staged. `check-gui-line-budget.sh`,
  `check-skill-template-sync.sh` — the
  first step of `make examples:check`: a skill's bundled
  `template/*.yml` must be byte-identical to the example it came from,
  so the rendered+hash-checked example is the proof for the copy that
  ships standalone; the example is the source, the skill the copy;
  `check-example-text-indent.sh` — the step beside it: no block scalar
  under `examples/` or `skills/` may be indented with ordinary spaces or
  tabs, because WRAPPED text collapses line-head whitespace the way CSS
  does (tabs join the same space run) and such a code sample renders
  FLUSH LEFT while every gate stays green. Hard indentation is U+00A0.
  `char_grid` is the exception — it takes the same `text:` key but never
  reaches the wrapper, so a leading space there is a real occupied cell
  (1字下げ); waive per block with a `text-indent-exempt: <reason>`
  comment on the opener line, same shape as `line-budget-exempt`. It
  self-tests against a known-bad fixture before scanning, so a detector
  that stopped detecting fails instead of reporting OK)
  `check-cli-stack.sh` — last step of `make engine:cli-bin`: the release CLI
  lays out definitions of the largest `maxSchemaDepth` (the `levels-64-*`
  seeds of `engine/fuzz/corpus/core_definitions`) on a main thread with a
  1 MiB stack, the size Windows gives it, and refuses one level more. It runs
  the Linux build, neither the Windows binary nor `shojiku-mcp`; a prebuilt
  CLI is not checked again
  `check-php-licenses.sh` — first step of `make sdk:php:verify`: `sdk/php` keeps
  its OWN copy of the root `LICENSE-*` set, because the php package is
  published from a subtree-split repository whose root is `sdk/php` and a
  split cannot inject files. Derives the file list from the ROOT, so a
  fourth licence is a failure rather than a silent omission, and refuses a
  run that matched no files at all.
  + `generate-sbom.sh` (`make sbom:generate` — syft-in-Docker CycloneDX
  inventories committed under `sbom/`; regenerate + commit whenever a
  lockfile changes. Scans `file:<lockfile>`, never the DIRECTORY: a
  `dir:` scan walks `engine/target/`, picks up the lockfile copies cargo
  leaves under `target/package/` plus the build binaries, and on a
  genuinely built tree returns 1757 components against the lockfile's 255
  — making the artifact depend on what the host last built. Owns the
  lockfile→
  inventory MAP, `--list` prints it, and a row may name `-` plus a reason
  instead of an inventory. IDEMPOTENT via `sbom_place`: an inventory
  whose content is unchanged keeps its committed bytes instead of being
  restamped, so a one-ecosystem bump is a one-file diff and a re-run over
  a clean tree leaves it clean. Prints `preserved`/`written` per row)
  `sbom-lib.sh` — sourced by BOTH of the others, and the single
  definition of "these two inventories say the same thing": the
  `timestamp`/`serialNumber` mask, the comparison, and the arity
  assertion that stops the mask growing into a blindfold. Shared because
  the generator uses it to decide what to PRESERVE and the checker to
  decide what is DRIFT — two scripts disagreeing about that would write
  drift into the tree and then certify it green.
  `check-sbom.sh` — TWO gates in one script, split by `--lint`.
  **`make sbom:lint` (CI job "sbom", no Docker, seconds)** runs everything
  that does not go stale as lockfiles move: two self-tests, plus the
  assertion that the map's lockfile set equals the one git tracks, so a
  new ecosystem cannot arrive uninventoried in silence. The self-tests are
  the comparator over a four-case fixture — one case differing ONLY in the
  masked fields, so a mask that became a blindfold fails rather than
  passing everything, and one RENAME at the same version, without which
  widening the mask to `"name"` would go unnoticed — and `sbom_place` over
  all three of its states (preserve / overwrite / no destination), because
  it is the half that WRITES and an over-eager preserve rule is this
  pair's fail-open shape.
  **`make sbom:check` (the full run, NO ci.yml job)** adds the drift
  comparison: regenerate through the generator into a scratch dir (where
  preservation is inert, there being no file to preserve) and compare
  through the shared predicate. It is a RELEASE-time gate — the committed
  inventories describe the last release rather than every commit, which is
  what an SBOM is a statement about, and the per-commit version of the rule
  made every dependency bump red on arrival with no way for dependabot to
  fix it. The site's tech page says the release cadence in as many words
  rather than claiming CI holds the two together.
  + codegen (`gen-engine-map.mjs` — `make engine:map` / `engine:map-check`
  (in `engine:lint`): the
  GENERATED `docs/code-map/engine-structure.md` — crate layers from the
  `Cargo.toml`s, the per-file dispatch/recursion index over the item-tree
  enums (their variants and nesting variants are PARSED, only the enum's file
  is declared), and the module tree with line counts + the FIRST SENTENCE of
  each `//!` paragraph (not the first line: most role sentences wrap). Zero-dep
  Node in `$(NODE_IMAGE)` so macOS and Linux produce identical bytes; fails
  closed on a walk that finds <100 files. `--into <md> --crates a,b` scopes
  the same sections to a crate set and rewrites only the
  `<!-- generated:start -->`/`<!-- generated:end -->` block of an existing
  map (refusing a file without exactly one marker pair) — the mechanism a
  hand-written component map can carry its own census by; no target wires
  it yet;
  `gen-locale-builtins.py` — authoring-time CLDR
  fetch, ONE emitter for builtins AND packs; `gen-uax50.py` —
  authoring-time pinned Unicode fetch → the UAX#50 table in
  `engine/layout`).
- `scripts/release/` — the release assembly (`normalize.sh` flattens the
  release-artifacts workflow's download into `dist/release/bin/<slug>/`;
  `assemble.sh [component…]` builds the publishable packages into
  `dist/release/packages/` — 5 platform wheels, 5 platform gems, npm
  entry tarball + 5 platform packages with the optionalDependencies
  block injected POST-build (the frozen lockfile predates those names),
  one nupkg carrying all 5 RID assets, the java jar set + 5 classifier
  jars, SHA256SUMS). Assembly only, deliberately: publishing is the
  irreversible half and stays a separate act. The platform spelling
  table (slug ↔ wheel tag / gem platform / npm name / RID) lives at the
  top of assemble.sh and is the single place a new target is added.
  `split-php.sh` is the same boundary applied to php, whose publish is a
  REPOSITORY rather than an archive: it runs `git subtree split --prefix=
  sdk/php` over HEAD and over every `v*` tag, asserts each produced
  commit's root tree IS `sdk/php`'s tree at that ref (an object-id
  identity, not a file diff) and that every tag split is an ancestor of
  main, and writes `dist/release/php-split.txt` for the workflow to push.
  It never pushes or tags a remote. Because the tag set is derived from
  tags that already exist here, the derived repo cannot serve a version
  this one has not released.
- `scripts/install-proof/` — the seven per-language install proofs
  (`make proof:<lang>` / `make proof`; CI job `install-proof`): embed
  the host-arch payload the way a release does, build the REAL package
  (wheel / platform gem / RID nupkg / classifier jar / npm platform
  package / composer / go module), install it into a clean
  floor-version container with NO injected engine, and render a bundled
  example through it. `common.sh` carries the shared mktemp/assert
  plumbing and the doctrine comment (why gates can't prove this — the
  classifier-jar incident). Network-dependent by nature, so
  deliberately NOT part of `make verify`. Proof-side arch mapping
  (RID / platform package / classifier) derives from `uname -m` — an
  arm64 payload filed under linux-x64 is correctly refused by the
  consuming runtime.
  `published-*.sh` (`make proof:published` for all of them, or
  `make proof:published:<lang>` for one) asks the same question
  of the REGISTRY copy and takes no local artifact at all; go needs none,
  since its publish IS a repo tag. Every one asks about ONE version,
  resolved in `common.sh` as `SHOJIKU_VERSION` or else the tree's own
  `[workspace.package]` — never the registry's "latest", which during a
  release means the PREVIOUS release and made a bare run a true statement
  about the wrong subject. `published-php.sh` is the one drawing on
  two publish channels — the composer package from Packagist and the CLI
  from the GitHub Release, archive chosen by `uname -m` — because that
  package drives a binary rather than carrying one.
  `published-image.sh` (`make proof:published:image`, part of
  `proof:published`) is the container image's arm: it resolves the tag
  (`SHOJIKU_IMAGE_TAG`, default the proof version) in every repository of
  `SHOJIKU_IMAGE_REPOS` (default ghcr and Docker Hub), requires one index
  digest across them (and `SHOJIKU_IMAGE_DIGEST` when given) carrying
  amd64 and arm64, then runs that digest from each: its user (the
  nonroot uid), `--version`, the
  default render, sign + verify with keys from `gen-test-keys.sh` (run
  in the python image), and an MCP `initialize`; the image itself always
  runs under `--network none`. It removes the image from the local store
  before each pull, so a fresh runner downloads every registry's layers
  (a workstation may still share base layers with other images).
  `publish-image.yml`'s `proof` job runs it after the push on both
  architectures; no other published proof has a CI job.
- (The throwaway `spike/wasm-preview/` is removed — the production
  bindings shipped as `engine/wasm`; its baseline numbers live in
  docs/engine/features.md § Decision log.)
