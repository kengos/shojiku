# Contributing to Shojiku

## Prerequisites

**Docker and `make`, for everything that builds.** There is no host Rust or
Node toolchain — every gate that compiles anything runs in a pinned image with
cached volumes, so a clean machine produces the same result as CI. `make help`
lists every target.

A few cheap targets are the exception and run on the host, because putting a
container around them would cost more than they take: `make hooks:verify` needs
`jq`, `make release:check`, `make skills:verify` and `make skills:eval` need
Python 3 with PyYAML (`python3 -m pip install --user pyyaml`), and
`make ci:check` needs both. Each says so by name if the tool is missing. They
are CI-only in the sense that `make verify` does not run them — run them
yourself before pushing.

## Checking your work

Checking a *result* and debugging a *failure* are different jobs, and
they use different commands.

To check a result, use the `<scope>:<job>` grid — scope first, so the
table reads down a column. Each prints **one PASS/FAIL line** and exits
with the gate's **real exit code**:

| | `engine` | `gui` | `site` | `docker` |
| --- | --- | --- | --- | --- |
| `:budget` | `make engine:budget` | `make gui:budget` | — | — |
| `:lint` | `make engine:lint` | `make gui:lint` | `make site:lint` | — |
| `:test` | `make engine:test` | `make gui:test` | `make site:test` | — |
| `:verify` | `make engine:verify` | `make gui:verify` | `make site:verify` | `make docker:verify` |

The `sdk` scope nests one level further, one entry per language, because
each has its own toolchain and container: `make sdk:ruby:verify`,
`make sdk:python:verify`, `make sdk:dotnet:verify`,
`make sdk:java:verify`, `make sdk:js:verify`, `make sdk:php:verify` and
`make sdk:go:verify` — all seven, each with its `test:` and `lint:`
slices.

- **`<scope>:verify`** is that scope's whole bar — budget + lint + tests
  plus whatever else the scope needs (100% coverage, cargo-deny, the
  publish dry-run, the key-catalog drift gate, example byte-compare and the WASM build for
  `engine`). It is the slow,
  conclusive one.
- **`:budget` / `:lint` / `:test`** are the fast slices to iterate on.
- **Every job has exactly ONE name, and it is quiet by default.** Add
  `V=1` — `make gui:verify V=1` — for the raw output when you are
  reading it to debug rather than asking whether it passed. There is no
  second, verbose spelling of a target to pick between.
- **`make verify`** is every scope at once: the full CI mirror, and the
  bar a change must clear before it ships.
- **`make engine:package`** builds every published crate from the tarball
  crates.io would receive (`cargo publish --workspace --dry-run`, the
  release workflow's dry run, here on every pull request). It is the only
  pull-request gate that notices a crate reading a file the tarball does
  not carry — one outside the crate's directory, or one its manifest
  excludes — which every in-place build still finds.
- **`make quiet T=<target>`** gives anything that is not already a gate
  the same treatment.
- **`make engine:map`** regenerates `docs/code-map/engine-structure.md`, the
  engine's GENERATED structure map (crate layers, the per-file dispatch index
  over the item-tree enums, each file's line count and the first sentence of its `//!` header). Never
  edit that file by hand: `make engine:map-check` — part of `engine:lint` —
  fails when it drifts from the tree, and a merge conflict in it is resolved
  by re-running `make engine:map`, not by picking a side.
- **`make skills:verify`** gates the eval cases over the skills — that every
  case in `skills/evals/` parses and every product skill still has a case or an
  exemption carrying a reason. It never calls a model, so it costs nothing. CI
  runs it on every PR. **`make skills:eval` is the other half and is NOT a gate**:
  it puts each case to a real agent and scores the answer, which costs money and
  is not deterministic. Run it when you change a skill, not on every commit
  (`make skills:eval CASE='<glob>'` for one case). Both need PyYAML.
  `make skills:eval-dev` is the same for the development skills under
  `.claude/skills/`, whose cases live outside the checkout; those skills are
  gitignored, so from a worktree pass `DEV_SKILLS=<primary checkout>/.claude/skills`.
  Each run's transcript, prompt and tool trace are written to
  `<cases>/results/<timestamp>/` (gitignored), and a failing grader names the
  directory on its own line — a grader that fails is the one moment you need
  the answer it scored, and re-running gives you a different sample rather
  than the one that failed. `--no-save` turns it off.
  Add `ABLATION=1` to run every case a second time WITHOUT its skill and print
  the delta — a case that scores the same either way is measuring the model
  rather than the skill, and is worth rewriting.

- **`make release:check`** gates `publish-packages.yml`, the workflow that
  uploads the packages: it starts by hand only, its publishing jobs wait for
  the approval of the `release` environment, and each job has only the
  permissions and secrets listed for it in `scripts/check-publish-workflow.py`.
  No other workflow may use those secrets or that environment. Each problem it
  prints names the file and the broken rule. A new job in that workflow starts from
  `permissions: {}`, and gets more by an edit of that list in the same pull
  request.

- **`make ci:check`** gates `ci.yml` itself. Its job `All gates` fails unless
  every other job succeeded, and is the one check for the branch rule of `main`
  to require. So `All gates` has to wait for every job (a new one goes into its
  `needs`) and run with `if: always()`, `pull_request` may have no filter, and
  no job may have `continue-on-error`. A pull request whose head commit says
  `[skip ci]` runs nothing, so it cannot be merged until a commit without it is
  pushed.

- **`make make:check`** is the gate over this surface itself: it refuses
  a target filed under the wrong `mk/<scope>.mk`, a public target with no
  scope, a `.PHONY` entry no rule defines (make answers "Nothing to be
  done" for it, so it passes for a target), and — the reason it exists —
  any tracked file naming a `make` target that does not exist. It reads
  every tracked file, so a command spelled in a Dockerfile or a doc
  comment counts too.

A few targets are deliberately **on-demand** rather than part of
`verify`, because they cost minutes and answer a question most changes
do not raise: `make engine:wasm-e2e` (browser golden path),
`make engine:fuzz` (below), `make engine:mutants` (cargo-mutants over the
engine diff: which rewrites of the changed lines no test detects), and the
two cross-build targets.
`make gui:e2e` is on-demand LOCALLY for the same reason and **does run in
CI** — it is the only job that drives a real browser, so it is the only
one that can read layout at all. `make engine:capi-dist`
cross-builds
the C ABI cdylib for the
platform matrix the FFI SDKs ship (linux x64/arm64, windows x64-gnu)
into the gitignored `dist/capi/` with a `SHA256SUMS` beside it;
`make engine:cli-dist` does the same for the `shojiku` BINARY, over the same
matrix into `dist/cli/` — those are the prebuilt CLIs a GitHub Release
offers, which the subprocess SDKs tell users to install and which
neither of them ever downloads on its own. Not to
be confused with `make engine:capi-lib` and `make engine:cli-bin`, which are NOT
on-demand: they build the single host-architecture cdylib the FFI SDKs'
gate containers load and the host-architecture `shojiku` binary the
SUBPROCESS ones run, and every `sdk:<lang>` target depends on one of
them. `make engine:cli-bin` also runs that binary once
(`scripts/check-cli-stack.sh`). macOS
artifacts need a macOS runner and are produced at release time. (The
ordinary `make engine:test` gate still LINKS the cdylib once in dev profile —
`cargo test` alone only builds the rlib, and the shared library is the
crate's actual deliverable — so only the cross matrix is on-demand.)

### Fuzzing (on demand, not a gate)

The parsers that read input nobody vetted have libFuzzer targets in
`engine/fuzz`, in seven groups: **sign** — the shared PDF reader and the
signature-container decoders — **wire** — the authored-input doors
(template, params, definitions, the aozora-ruby scanner, and the locale
and font pack manifests) — **scalar** — the single-value checks (a
font's fetch URL and its redirect hops, a link URL, a date pattern with
its era table, and the font-pack file paths and pack/locale ids) —
**text** — the measurement of params text (line wrapping, shaping over a
Latin, Japanese, Thai and Devanagari font chain, and the `shrink` and
`ellipsis` overflow policies) — **image** — image assets (raster
bytes through the format check and the pixel decoders, SVG markup
through the subset parser, and a params image value through the asset
source policy) — **box** — the box-model math (the flex distribution,
length resolution and grid tracks) — and **host** — the input a host
passes to the engine (the MCP server's stdio frames and resource URIs,
the format catalog, and the C ABI request envelope).

```bash
make engine:fuzz FUZZ_GROUP=wire                          one group
make engine:fuzz FUZZ_TARGET=cms_container FUZZ_SECS=600  one target, longer
```

`make engine:fuzz` with no arguments runs every target for a minute each,
which is now over ten minutes — reach for `FUZZ_GROUP` when you have
changed one side. A `FUZZ_GROUP` that names no group is refused
rather than quietly fuzzing nothing. It is
deliberately outside `make verify`: fuzzing has no natural end. What the
gates run instead is the corpus **replay** — every committed seed through
the same entry points — so the targets cannot rot between runs.

A crash lands in `engine/fuzz/artifacts/<target>/`. Turn it into a
committed file under `engine/fuzz/corpus/<target>/` (the replay tests then
guard it forever) together with the fix; do not commit the artifact
itself, and do not commit anything the seed step generated — a signed
document embeds a certificate, and this repository holds no key material.

### When a gate fails

The failing run is written to a fixed path:

```bash
cat .make-logs/last-error.log
```

It opens with the target, the **tree it ran over**, the exit code, the
time, and the last `== step ==` the run reached — so that one file
answers "where did it fall over?" without re-running anything. When the
failure is one the repository has met before, the same block also names
**what it is** and prints the command that fixes it: a registry flake to
re-run, a lockfile to re-resolve with `make <scope>:lock`, an example
output to re-render with `make examples:render`. The file is cleared
automatically when that same target next passes. Per-target logs sit
beside it (`.make-logs/<target>.log`); the whole directory is
gitignored.

The tree line is worth reading rather than skipping. Every gate names the
checkout it ran over, because that is the one mistake with no other
symptom: run from the wrong directory, a gate finds a Makefile, a full
source tree and a warm cache, and prints **PASS for the wrong branch**.
If the name is not the tree you are working in, re-run it as
`make -C /path/to/your/tree <target>`.

### Asking the build a question

Not everything is a gate. `make investigate:<thing>` answers the
questions a failure raises rather than settles — each one a command
rather than a document:

| | |
| --- | --- |
| `make investigate:tree` | which checkout do gates run over from here, and what else is checked out |
| `make investigate:docker` | is the daemon healthy — and can it actually pull? (a daemon that answers `docker version` can still pull nothing) |
| `make investigate:gates` | what is running, and how to cancel it (Ctrl-C does not reach the container) |
| `make investigate:last-error` | re-read the last failure with its diagnosis |
| `make engine:coverage-why` | which lines failed the 100% coverage gate |
| `make engine:render` | render one template to PDF with the pack directories already correct |
| `make engine:preview` | the same, to PNG — how to LOOK at a template without a browser |
| `make investigate:pins` | are the cached images the pinned versions, or something that moved |

`make help` lists them beside the gates.

### If the failure does not tell you *what* failed

That is a bug in the gate, not something to work around silently. Add an
entry to [docs/make_issues.md](docs/make_issues.md) — what you ran, what
it showed instead, and what actually answered the question. No approval
or scoring needed; the release engineer works through that list. Say it
while the log is still in front of you, because the next run overwrites
it.

### Do not pipe a gate to `tail`

```bash
make gui:verify | tail -40     # WRONG
```

A shell pipeline reports the **last** command's status, so this exits
`0` even when the gate **failed** — and `tail` throws away the earlier
steps you would need to diagnose it. The commands above exist so you
never need this; if you must pipe, set `pipefail` first.

### Changing a dependency

Every gate installs from a committed lockfile (`--locked` for cargo,
`--frozen-lockfile` for pnpm) and refuses to re-resolve on its own, so a
manifest edit is not finished until the lockfile catches up. Two verbs,
over the four lockfiles — `engine`, `gui`, `site`, `sdk:js`:

```bash
make gui:lock
```

re-resolves after you edited a `package.json` or `Cargo.toml`; anything
that already satisfies its range stays put. And:

```bash
make gui:update
```

bumps to the newest release each range still allows. That one moves
dependencies you did not name, so read the lockfile diff before
committing it. `make engine:lock` on its own is the engine scope, as it always
was; engine changes stage `engine/Cargo.lock` normally — an old note
said a global gitignore hides it and `git add -f` is needed, which was
a misread of `*.log` in the global excludes.

Neither verb reaches a **transitive** dependency — if the parent's range
is already satisfied, pnpm keeps the version it resolved, which is how a
security advisory can survive a full `update:`. Force it with an
`overrides:` entry in that project's `pnpm-workspace.yaml`
(`pnpm audit --fix=override` writes them) and apply it with `lock:`.
Treat every such entry as temporary: it pins a dependency the tree would
otherwise move past on its own, so drop it once the parent widens.

For the engine, `make engine:update PKG=<crate>` updates only that
package, which may also be a transitive dependency, and `PRECISE=<version>`,
given together with `PKG`, picks an exact version. A version published less
than 7 days ago additionally needs `ALLOW_YOUNG=1`; the comment above
`engine:update` in `mk/engine.mk` explains.

These write files; they check nothing. Follow them with the scope's
`verify:`.

**Moving a lockfile does not oblige you to touch the SBOMs.** The
committed CycloneDX inventories under `sbom/` describe the last RELEASE,
not every commit — an SBOM is a statement about a released artifact, and
requiring each commit to carry a matching one made every dependency-bump
PR red on arrival for no reader's benefit. `make sbom:generate` is run and its
output committed as part of the release, where `make sbom:check` verifies
it.

What CI does check on your PR is `make sbom:lint`: the detector's own
self-tests, plus the rule that every committed lockfile appears in the map
at the top of `scripts/generate-sbom.sh` — either with an inventory name,
or with `-` and the reason it ships in nothing. **So adding a lockfile
does need you.** One that appears in neither fails the gate rather than
going quietly uninventoried.

If you want to refresh the inventories anyway, it is one command and it is
safe:

```bash
make sbom:generate
```

It is **idempotent**: an inventory whose contents have not changed keeps
its committed bytes rather than being restamped with a new timestamp, so a
bump to one ecosystem produces a one-file diff instead of dirtying all of
them. The run prints `preserved` or `written` per inventory, which is how
you see which one actually moved.

### Version literals

`make version:check` (CI job `versions`, no Docker, seconds) asserts that
every place naming a shojiku release coordinate — a cargo path-dep pin, a
maven dependency on `jp.kengos`, a `PackageReference Include="Shojiku"`,
the npm version, each SDK's version constant, a `shojiku-<semver>` archive
name in an install snippet — equals `[workspace.package]` in
`engine/Cargo.toml`. Only a release bump normally moves these, so most
changes never meet this gate.

Two ways an ordinary change can:

- `VERSION DRIFT` — you added an install snippet or a dependency pinning
  some other version. Use the workspace version.
- `VERSION UNDERCOUNT <rule>` — you REMOVED one of the places a rule
  counts (deleting an example, dropping a snippet). Each rule declares the
  number of hits it is known to produce, so that a rule which silently
  stops matching fails instead of reporting a clean tree. Lower that
  rule's floor in `scripts/check-versions.sh` in the same change.

A line that names a version for a reason that is genuinely historical
takes `version-check-exempt: <reason>`, the same shape as
`line-budget-exempt`.

## Before you open a pull request

1. `make verify` is green. That is the merge bar.
2. Docs that describe what you changed are updated in the same change —
   the code map under [docs/code-map/](docs/code-map/README.md) whenever
   crates, modules, or boundaries move, and the relevant reference page
   under [docs/engine/](docs/engine/README.md) for authorable syntax.
3. Bundled example outputs are refreshed (`make examples:render`) if your
   change alters what they render. The SBOMs are not your job — they are
   refreshed at release — but a lockfile you ADDED needs a row in the map
   in `scripts/generate-sbom.sh`.

> **CI runs the same `make` targets you just ran**, in the same pinned
> containers — engine, gui, wasm, docker, and every SDK across each of
> its supported language versions, as parallel jobs. A gate is defined
> once, in the Makefile, so a green local run means what it says.
>
> **One gate at a time per working tree.** Two gates in one tree corrupt
> each other — they share one cargo target, and the failure blames a test
> rather than your code. `scripts/gate-lock.sh` enforces this and names
> the holder; separate git worktrees still run gates in parallel. If you
> work two branches at once, also set `WORK_TAG=<something>` so the
> locally built image tags, the designer e2e container name and its port
> do not collide — those belong to the docker daemon, not to your tree.
>
> **The cargo build lives in two volumes per gate, not in `engine/target`.**
> A full build is about 5 GB (debug, coverage, release and wasm32 — the
> cross builds of the dist targets add more), and one per worktree
> filled a disk. Every gate that runs an engine container instead makes
> two Docker volumes for the length of the gate and removes them when it
> ends: `shojiku-gate-<id>-build` at `/build` (cargo's build directory) and
> `shojiku-gate-<id>-target` over `/repo/engine/target` (so nothing inside
> the container changes). Separate worktrees run gates in parallel, each with
> its own pair, so one tree never runs another tree's build. The `/build`
> volume starts from the **deps image**
> (`ghcr.io/kengos/shojiku-deps:<key>`, the compiled registry dependencies;
> the key is a hash of `Cargo.lock`, every `Cargo.toml` of the engine
> workspace, `engine/.cargo/config.toml` when present, the toolchain and the
> build scripts): the gate uses the local copy, or pulls it from GHCR and
> checks its attestation (`gh` must be installed and logged in), and prints
> one line saying which. A key GHCR does not have yet, a failed pull or no
> `gh` is not an error: the gate builds without it (a cold build), slower and
> with the same result.
> `<id>` names one hold of the gate lock and is recorded under
> `~/.cache/shojiku/gates/`; the gate has ended when its lock no longer
> carries that id. The next gate removes the volumes an ended gate left (one
> stopped while a container was still building, say) once no container mounts
> them. A gate that was killed outright (`SIGKILL`, a reboot) leaves its lock,
> so its volumes stay until you remove the lock with the `rm -rf` command the
> next gate in that tree prints. Only the holds recorded by your user on this
> host are removed. `make investigate:gates`
> shows the lock, the deps image and every gate volume; `make
> docker:clean:volumes` removes the volumes of ended gates, the
> `shojiku-target-1` to `-3` volumes of the earlier target pool (a slot that a
> gate of an older checkout still leases is kept; `SLOT=<k>` is gone), and the
> cargo/pnpm caches, which take minutes to refill. The small state directory of
> that pool, `~/.cache/shojiku/target-pool`, is not removed: the command prints
> the `rm -rf` for it, to run once no older checkout runs a gate. `make
> clean:target` removes a pre-pool `engine/target` a tree may still carry. `GATE_VOLUMES=0` turns the volumes off; CI runs with them off
> (`engine/target` on the bind mount, restored from the Actions cache). On
> macOS, Docker Desktop's disk image (Settings → Resources) must hold the
> volumes of the gates that run at once (about 8 GB each when a gate runs the
> package step), the deps image (about 4 GB) and the caches, so give it 64 GB
> or more.

> **The engine gates run in a pinned toolchain image.** The first engine
> gate pulls `ghcr.io/kengos/shojiku-toolchain` (pinned by digest in the
> `Makefile`; no login needed), which already holds Rust, rustfmt, clippy,
> the wasm32 target, `cargo-llvm-cov`, `cargo-deny`, `wasm-bindgen` and
> `wasm-opt`, and downloads the crates into the Docker volume
> `shojiku-cargo-cache`. Only the on-demand targets add to that:
> `cargo-fuzz` is compiled into the volume on first use and again when its
> pinned version changes, and nightly and the dist cross targets are
> downloaded by each run that needs them. So `make docker:clean:all` is safe
> at any time: the next `engine:verify` pulls and downloads again and builds
> no tool. A pull request that moves the
> `cargo-deny`, `wasm-bindgen` or `wasm-opt` pin ahead of the image has its
> gates fetch that release into the volume until the image catches up. If you
> ran the gates before the toolchain image, the same command removes the
> volumes that layout left behind (`shojiku-cargo`, `shojiku-rustup`);
> `rust:<version>-slim-bookworm` is only listed, since the runtime and
> designer images still build from it.

> **You need GNU Make 4 or newer.** make is the one tool that does not
> run in a container, and macOS still ships 3.81 (2006), which parses
> recipe quoting differently enough to hide a real failure. The Makefile
> REFUSES to run anything but `help` under 3.x (it used to warn, and the
> warning was skimmed past); on macOS, `brew install make` and put its
> `libexec/gnubin` ahead of `/usr/bin` in `PATH`.

## Where the rules live

- [docs/architecture.md](docs/architecture.md) — system overview,
  component boundaries, cross-cutting principles. Read before moving
  code between components.
- [docs/guidelines.md](docs/guidelines.md) — formatting, the 100%
  coverage rule and its exclusions.
- [docs/agents/](docs/README.md#agent-policies) — the policy for the
  area you are touching.
- [CLAUDE.md](CLAUDE.md) — the repo map AI agents read first; useful to
  humans as a dense index of where everything is.
- [.claude/hooks/](.claude/hooks/) — hooks Claude Code runs against its own
  tool calls in this checkout: they refuse a gate piped into `tail` (a
  pipeline reports the last command's status, so it exits 0 over a failure),
  a `cargo` run on a host with no toolchain, a push at the protected
  `main`, and a commit that skips the secret-scanning commit hook, and they
  ask before a merge. The hooks affect an AI session only;
  nothing here changes what a human contributor may run. `make hooks:verify`
  is the gate over them, and it also runs `make hooks:codes` — the same rule
  from the other end. The hooks stop a work-item code being WRITTEN and fire
  only for an edit made through Claude Code; `hooks:codes` sweeps the tracked
  tree for ones already there, which is how two dozen came to sit in test
  comments and example YAML with every gate green. Those codes name entries in
  a local-only queue whose entries are deleted when the work ships, so a code
  in a tracked file points at nothing — describe the substance instead. **Review a change to them as code**: they execute on
  every tool call in the checkout they sit in, so they will run on your machine
  once you check the branch out.
- [.githooks/](.githooks/) — a git pre-commit hook that runs gitleaks (in
  Docker, with no network) over the staged content of each commit and refuses
  the commit when it finds a secret or cannot scan. Turn the hook on once per clone
  with `make secrets:install`, which copies `.githooks/` as committed in HEAD
  (or in origin/main when HEAD has no `.githooks/`) into the clone's shared
  hooks directory (`.git/hooks` of the main checkout)
  and pulls the pinned image; the hook then scans every `git commit` and
  every merge commit in the clone, a person's and a Claude Code session's alike, in every worktree and on every
  branch. Run `make secrets:install` again after a commit that changes
  `.githooks/`. `git commit --no-verify`
  records a commit without the scan. A test fixture that looks like a key is
  built at run time (two string literals) rather than added to the
  `.gitleaks.toml` allowlists. `make secrets:scan` runs gitleaks over the whole
  history; no CI job runs it, so run it by hand. **Review a change to
  `.githooks/` as code**: `make secrets:install` installs the copy in the
  branch you have checked out, and git then runs it with your privileges and
  your Docker daemon on every commit and merge, so do not run the install on a
  branch you have not reviewed (an outside pull request, for example).
