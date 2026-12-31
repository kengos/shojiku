# engine/ — the Rust workspace: gates, artifacts, lockfile
#
# Every target defined here is named `engine:<job>` (public) or `_engine-<job>`
# (private, carrying the recipe). `make make:check` enforces exactly that.

## ---- lock:<scope> / update:<scope> — the four lockfiles -----------------
#
# These WRITE files. They belong to the "Apply fixes" half of the surface, not
# the gate grid, and deliberately do NOT go through `quiet`:
# you want to read what moved, and a PASS line would invite reading them as
# gates. They prove nothing — run the scope's `verify:` afterwards.
#
# Two verbs, because these are not the same request:
#
#   lock:<scope>    re-resolve after a MANIFEST edit. A dependency that
#                   already satisfies its range does not move.
#   update:<scope>  bump to the newest release each range still allows — the
#                   advisory-clearing verb. It moves things you did not name,
#                   so read the lockfile diff before committing it.
#
# The scopes are the four lockfiles: engine/Cargo.lock and the three pnpm
# projects (gui/ is a 3-member workspace, site/ and sdk/js/ are standalone).
#
# minimumReleaseAge (7 days, in each pnpm-workspace.yaml) applies at
# RESOLUTION here, so `update:` will decline a fix published this week and
# leave the older version in place. That is the supply-chain guard working;
# the escape hatch is a per-package minimumReleaseAgeExclude entry, never
# lowering the window.
#
# engine/.cargo/config.toml sets cargo's global-min-publish-age (7 days) and
# states the rule. Unlike pnpm, whose install re-checks every lockfile entry
# (gui/pnpm-workspace.yaml), cargo does not check a version that the lockfile
# already records; `cargo update` discards the records of the packages it
# updates first.
#
#   engine:lock    (cargo metadata) keeps every recorded version that still
#                  satisfies its requirements. A version it has to add is at
#                  least 7 days old; when no such version exists it stops
#                  with "failed to select a version".
#   engine:update  (cargo update) without PKG= discards every record, so it
#                  replaces a recorded version younger than 7 days with an
#                  older one ("Downgrading" in its output), or stops with
#                  "failed to select a version" when no version at least 7
#                  days old satisfies the requirement. The recorded versions
#                  it replaces include one that a Dependabot security update
#                  recorded. Before committing, look for "Downgrading" in the
#                  output: each such line replaces a version that is younger
#                  than 7 days or yanked, which can be a fix that a security
#                  update brought in.
#                  With PKG=, it discards only the records of the packages
#                  named.
#
# To take a version younger than 7 days:
#   direct dependency      raise the requirement in Cargo.toml, then
#                            make engine:lock ALLOW_YOUNG=1
#   transitive dependency  make engine:update PKG=<crate> PRECISE=<version>
#                            ALLOW_YOUNG=1
# ALLOW_YOUNG=1 turns the age check off for the whole run, so every version
# the run adds or raises is chosen without it; read the Cargo.lock diff.
# engine/.cargo/config.toml states the rule.

engine\:update: ## Bump engine/ deps within their Cargo.toml ranges (PKG=<crate>[@<version>] narrows it, PRECISE=<version> with PKG pins it; ALLOW_YOUNG=1 skips the 7-day age check)
	@echo "== engine:update =="
	$(CARGO_IN_DOCKER) 'cargo update $(foreach p,$(PKG),-p $(p)) $(if $(PRECISE),--precise $(PRECISE))'
	@echo "engine/Cargo.lock updated — stage it with: git add -f engine/Cargo.lock"

## ---- engine -----------------------------------------------------------

# The scope's WHOLE bar, which is why it is the slow one; engine:budget /
# engine:fmt / engine:clippy / engine:test are the fast slices to iterate on.
# Same member set the old `verify:engine` ran, in the same order.
engine\:verify: ## Verify engine/ — budget + lint + tests at 100% coverage, deny, package, examples, wasm
	@$(call gate,_engine-verify,engine:verify)

_engine-verify: _engine-lint _engine-coverage _engine-deny _engine-package _reference-check _examples-check _engine-wasm


engine\:lint: ## engine/ line budget + //! headers + toolchain pins + fmt --check + clippy -D warnings
	@$(call gate,_engine-lint,engine:lint)

_engine-lint: _engine-budget _engine-toolchain _engine-map-check _engine-fmt _engine-clippy

engine\:budget: ## .rs line budget + //! header check + toolchain pins (no Docker)
	@$(call gate,_engine-budget,engine:budget)

# The toolchain pins ride here, with no Docker, so a bump that changed only the
# Makefile or only docker/toolchain.Dockerfile fails in the pull request rather
# than in the publishing workflow after the merge.
_engine-budget:
	@echo "== line budget =="
	@scripts/check-line-budget.sh
	@echo "== toolchain pins =="
	@scripts/check-toolchain-pins.sh

# The pinned digest holds the versions TOOLCHAIN_TAG names. A digest copied
# from the wrong run, or a tag left behind when the digest moved, fails here
# rather than passing every gate on a toolchain the Makefile does not name.
# In engine:lint, not only engine:verify, because CI runs the lint job. A
# plain `docker run`: reading two versions needs neither the gate volumes nor
# the cargo volume.
_engine-toolchain:
	@echo "== toolchain image =="
	$(GATE_LOCK) docker run --rm $(RUST_IMAGE) sh -euc 'have="$$(rustc --version | cut -d" " -f2)-llvmcov$$(cargo llvm-cov --version | cut -d" " -f2)"; \
		[ "$$have" = "$(TOOLCHAIN_TAG)" ] \
			|| { echo "toolchain: the pinned image holds $$have, but TOOLCHAIN_TAG says $(TOOLCHAIN_TAG)" >&2; exit 1; }'

# The GENERATED structure map (docs/code-map/engine-structure.md): crate
# layers, the per-file dispatch/walk index over the item-tree enums, and the
# module tree with each //! header's first sentence. Derived, so it can
# only be current or wrong — the check rides `engine:lint`, which CI runs on
# every pull request, so a hand edit of the map alone fails too. A merge
# conflict in the file is resolved by `engine:map`, never by hand.
#
# Node in $(NODE_IMAGE) rather than a host pipeline: host grep/awk differ
# between macOS and Linux (BSD grep has no `\b`), and the map must come out
# byte-identical on both. The script needs no npm packages.
ENGINE_MAP_IN_DOCKER = $(GATE_LOCK) docker run --rm \
	-u "$$(id -u):$$(id -g)" \
	-v "$(CURDIR):/repo" -w /repo \
	$(NODE_IMAGE) node scripts/gen-engine-map.mjs

engine\:map: ## Regenerate docs/code-map/engine-structure.md (the generated engine structure map)
	@echo "== engine structure map =="
	@$(ENGINE_MAP_IN_DOCKER)

engine\:map-check: ## Fail if docs/code-map/engine-structure.md drifts from the engine tree
	@$(call gate,_engine-map-check,engine:map-check)

_engine-map-check:
	@echo "== engine structure map =="
	@$(ENGINE_MAP_IN_DOCKER) --check

engine\:fmt: ## cargo fmt --check
	@$(call gate,_engine-fmt,engine:fmt)

_engine-fmt:
	@echo "== fmt =="
	$(CARGO_IN_DOCKER) 'cargo fmt --all -- --check'

engine\:format: ## cargo fmt (apply formatting)
	$(CARGO_IN_DOCKER) 'cargo fmt --all'

# Every gate passes `--locked` (the committed lockfile is authoritative), so
# the first gate after a dependency is added or removed dies with "cannot
# update the lock file ... because --locked was passed". This target
# re-resolves engine/Cargo.lock without `--locked`. Without it the only way
# forward is a hand-built `docker run` reproducing CARGO_IN_DOCKER's mount and
# both cache volumes by hand — which is exactly the mount discipline
# CARGO_IN_DOCKER above exists to encode, and getting it wrong is the single
# biggest time-sink in this repository.
#
# `cargo metadata` resolves and writes the lockfile without compiling
# anything, so this is seconds rather than a build. It updates only what the
# manifest change requires; it is NOT `cargo update`, which would bump
# unrelated dependencies.
engine\:lock: ## Re-resolve engine/Cargo.lock after a Cargo.toml edit (ALLOW_YOUNG=1 skips the 7-day age check)
	@echo "== engine:lock =="
	$(CARGO_IN_DOCKER) 'cargo metadata --format-version 1 >/dev/null'
	@echo "engine/Cargo.lock refreshed — stage it with: git add -f engine/Cargo.lock"

engine\:clippy: ## cargo clippy -D warnings (matches CI flags; JOBS=N caps parallelism)
	@$(call gate,_engine-clippy,engine:clippy)

_engine-clippy:
	@echo "== clippy =="
	$(CARGO_IN_DOCKER) 'cargo clippy --workspace --all-targets --all-features --locked $(CARGO_JOBS) -- -D warnings'

# Judging a run by eye: count `test result: FAILED` rather than parsing the
# result lines by field position (`FAILED. 553 passed; 1 failed` has been
# mis-read as green). Cargo STOPS at the first failing binary, so FEWER
# `test result:` lines than usual is itself the tell that something failed
# early — the PASS/FAIL line from `make engine:test` is the reliable answer.
#
# P=<crate> and F=<name filter> narrow the run for the edit-run-edit loop
# (`make engine:test P=shojiku-layout`, `… F=document_meta`, or both) — the
# whole workspace is ~4 min and a crate is ~30 s, which is the gap that used
# to get filled with a hand-typed `docker run … cargo test -p …`. A narrowed
# run SKIPS the capi cdylib link below and proves nothing about the crates it
# did not build, so finish with a plain `make engine:test` before saying the
# tests pass. P takes several crates: P="shojiku-core shojiku-layout".
engine\:test: ## cargo test --workspace --locked + link the capi cdylib (P=<crate> F=<filter> narrow it)
	@$(call gate,_engine-test,engine:test)

_engine-test:
	@echo "== test$(if $(P), P=$(P))$(if $(F), F=$(F)) =="
	$(CARGO_IN_DOCKER) 'cargo test $(if $(P),$(foreach p,$(P),-p $(p)),--workspace) --locked $(CARGO_JOBS) $(F)'
	@$(if $(or $(P),$(F)),echo "== capi cdylib link SKIPPED (narrowed run) ==",:)
ifeq ($(strip $(P)$(F)),)
	@echo "== capi cdylib link =="
	@# `cargo test` builds only the rlib the test harness links; nothing in
	@# the gate grid would otherwise LINK the shared library that is the
	@# capi crate's actual deliverable, so a cdylib-only link failure could
	@# reach main green. One dev-profile link (deps are already compiled by
	@# the test step) closes that; the release cross matrix stays on-demand
	@# in capi-dist.
	$(CARGO_IN_DOCKER) 'cargo build -p shojiku-capi --locked $(CARGO_JOBS) \
		&& ls target/debug/*shojiku_capi.* >/dev/null'
endif

## ---- job: coverage -----------------------------------------------------

# $(COVERAGE_BUILD_DIR) puts the intermediate units of the instrumented build in
# /build/llvm-cov-target on the gate's build volume, where the deps image holds
# them compiled (scripts/deps-warm.sh), apart from the units of the other
# gates; it is empty under CI, which has no /build volume.
#
# The `rm -f lcov.info coverage.json` is load-bearing, not tidiness. When the
# gate fails because a TEST DOES NOT COMPILE, cargo llvm-cov never writes a
# report — and coverage-why.sh would then read the PREVIOUS run's file and
# confidently reprint uncovered lines that a compile error means nothing ever
# reached. Deleting them first makes that case say so instead of lying with
# precision.
#
# coverage.json is written only when the gate fails AND lcov.info exists
# (`report` re-reads the profdata the failed run just collected; no test
# re-runs). A compile failure leaves no lcov.info, so it leaves no JSON either.
# lcov's DA: records are the union over the copies of a crate, but llvm-cov
# merges the copies of a function by taking the largest line count and the
# largest covered-line count, so a file can come up a line short with no DA:0
# and no FNDA:0 anywhere. Only the per-region JSON can name that function. It
# is large (the regions of every function), so the gate does not write it when
# it passes. `report` is called without --workspace, so the JSON also holds
# the files under tests/ and the sources of registry crates. coverage-why.sh
# keeps only the files that have an SF: record in lcov.info, so those extra
# files are never named. `|| true`: a missing JSON only degrades the answer of
# coverage-why.sh.
engine\:coverage: ## cargo llvm-cov, blocking at 100% lines (names the offending lines on failure)
	@$(call gate,_engine-coverage,engine:coverage)

_engine-coverage:
	@echo "== coverage (100% lines) =="
	@$(CARGO_IN_DOCKER) 'rm -f lcov.info coverage.json; \
		$(COVERAGE_BUILD_DIR)cargo llvm-cov --workspace --locked --fail-under-lines 100 $(CARGO_JOBS) \
			--lcov --output-path lcov.info' \
	|| { code=$$?; \
	     $(CARGO_IN_DOCKER) '[ ! -f lcov.info ] || $(COVERAGE_BUILD_DIR)cargo llvm-cov report --json --output-path coverage.json' || true; \
	     echo; echo "-- which lines? (scripts/coverage-why.sh) --"; \
	     $(MAKE) --no-print-directory engine:coverage-why || true; \
	     exit $$code; }

engine\:coverage-why: ## Name the lines that failed the coverage gate (reads engine/lcov.info + coverage.json; no re-run)
	@scripts/coverage-why.sh

## ---- job: deny ---------------------------------------------------------

# `--all-features` is load-bearing, not thoroughness: without it cargo-deny
# does NOT traverse an optional dependency that no enabled feature turns on,
# so a rejected licence rides in unseen. Proven by negative control —
# webpki-roots (CDLA-Permissive-2.0, which the allowlist rejects) added as an
# OPTIONAL dep passes this gate and fails it the moment it is made
# non-optional. Two feature-gated trees depend on the flag: engine/napi's
# `shim` (which the npm package ships) and engine/core's `schema`.
engine\:deny: ## cargo deny check advisories licenses bans sources (ALL features — see above)
	@$(call gate,_engine-deny,engine:deny)

_engine-deny:
	@echo "== cargo deny =="
	$(CARGO_IN_DOCKER) '$(PINNED_TOOLS) pinned_tool cargo-deny; \
		cargo deny --all-features check advisories licenses bans sources'

## ---- job: package ------------------------------------------------------

# Does every published crate still build from its OWN tarball? A workspace
# build cannot say: it compiles each crate in place, where a path that climbs
# out of the package root (`include_str!("../../../examples/…")`) still
# resolves. `cargo package` copies only what sits under the package root, so
# such a crate builds in every gate here and fails on crates.io. This packages
# each member and builds the extracted tarball.
#
# `--workspace`, not a `cargo package -p` loop: per crate, the path
# dependencies resolve to the versions ALREADY on crates.io, so a crate using
# a symbol its unreleased sibling just gained fails for no real reason. With
# `--workspace` cargo resolves the siblings to their own fresh tarballs
# (cargo 1.90+), whether or not that version has been published. Members with
# `publish = false` (engine/mcp) are skipped. A version already on the index
# is a warning on a dry run, not an error.
#
# The siblings come from a local registry (`target/package/tmp-registry`) at
# the UNCHANGED workspace version. Cargo treats a registry crate as unchanging
# in two places, and either one makes a crate that uses an API its sibling
# just gained compile against the sibling's EARLIER source and fail — a gate
# failure that says nothing about the release:
#   * the extracted source. Cargo unpacks a registry crate into
#     `$CARGO_HOME/registry/src/<registry>/` once and never unpacks it again.
#     The cargo volume is shared by every worktree, so it keeps an earlier
#     run's extraction. This gate therefore runs with its own CARGO_HOME,
#     PACKAGE_CARGO_HOME, inside /repo/engine/target. Locally that directory
#     is the target volume scripts/gate-volume.sh mounts there for the length
#     of one gate; under CI the gate volumes are off and it is the
#     engine/target directory that actions/cache saves. Before the dry run the
#     recipe deletes the local registry's `src/`, `index/` and `cache/`
#     entries in PACKAGE_CARGO_HOME (local-registry directory names start
#     with `-`; crates.io's start with `index.`). The deletion runs at the
#     START, so an interrupted run leaves no extraction for the next run to
#     read. The recipe keeps the crates.io downloads: the first run on a
#     gate downloads them (a local gate's target volume is new, so every local
#     run does; under CI the actions/cache restore keeps them).
#   * the build. Cargo's fingerprint for a registry crate compares its name,
#     version, source and features, not its source files, so a build of
#     `shojiku-formatter 0.3.0` left in engine/target is reused even after
#     the tarball's files changed. The recipe therefore runs `cargo clean -p`
#     for every workspace member first (names from `cargo metadata`, where
#     only a package object has `version` right after `name`); cleaning by
#     name removes the path builds and the local-registry builds alike, and
#     keeps the build output of third-party crates. Under CI, where
#     engine/target survives between runs, a later gate then recompiles the
#     workspace crates.
#
# `--allow-dirty` is the one flag the release workflow's dry run does not
# pass. The checkout is mounted with its `.git`, so in a plain clone cargo
# would refuse uncommitted edits — the normal state when you run a gate
# before committing. CI's checkout is clean, so the flag skips nothing there.
engine\:package: ## cargo publish --workspace --dry-run: every published crate builds from its own tarball
	@$(call gate,_engine-package,engine:package)

# The package gate's own CARGO_HOME (see the comment above engine:package).
PACKAGE_CARGO_HOME := /repo/engine/target/package-cargo-home

_engine-package: CARGO_DOCKER_ARGS = -e CARGO_HOME=$(PACKAGE_CARGO_HOME)
_engine-package:
	@echo "== cargo publish --dry-run =="
	$(CARGO_IN_DOCKER) '\
		[ "$$CARGO_HOME" = $(PACKAGE_CARGO_HOME) ] \
			|| { echo "CARGO_HOME is $$CARGO_HOME, expected $(PACKAGE_CARGO_HOME)" >&2; exit 1; }; \
		cargo --version; \
		rm -rf $(PACKAGE_CARGO_HOME)/registry/src/-* \
			$(PACKAGE_CARGO_HOME)/registry/index/-* \
			$(PACKAGE_CARGO_HOME)/registry/cache/-*; \
		members=$$(cargo metadata --no-deps --format-version 1 --locked \
			| grep -o "\"name\":\"[^\"]*\",\"version\"" \
			| sed "s/^\"name\":\"\([^\"]*\)\".*/-p \1/"); \
		[ -n "$$members" ] || { echo "no workspace members found in cargo metadata" >&2; exit 1; }; \
		cargo clean --locked $$members; \
		cargo publish --workspace --dry-run --locked --allow-dirty'

## ---- wasm --------------------------------------------------------------

# NOT byte-reproducible across host architectures: the pinned container emits a
# different shojiku_wasm_bg.wasm on an arm64 host than on CI's x86_64 runners
# (the .js/.d.ts outputs match — only the binary differs), while CI runs
# reproduce each other exactly. Nothing in `make verify` compares those bytes,
# so this only matters at the release-time re-pin — see site-wasm-release.
#
# `engine/wasm/pkg` is gitignored, so it holds whatever the last local build
# left. Two consumers read it as "a build of HEAD" and will quietly disagree
# with you otherwise: the gui integration suites dynamic-import it (a stale pkg
# reds the whole wasm suite with parse errors that look like GUI regressions),
# and the designer-app dev server serves an assembled COPY taken at startup.
# Re-run this after every engine edit batch, and re-assemble (or restart the
# dev server) before judging a capability-gated feature in the browser.
engine\:wasm: ## Build the browser WASM bindings (engine/wasm/pkg) + assert size budget
	@$(call gate,_engine-wasm,engine:wasm)

_engine-wasm:
	@echo "== wasm build (size-budgeted) =="
	@$(GATE_LOCK) $(TARGET_DOCKER) run --rm \
		$(ENGINE_MOUNTS) -w /repo/engine \
		$(RUST_IMAGE) sh -euc '\
		$(PINNED_TOOLS) pinned_tool wasm-bindgen; pinned_tool wasm-opt; \
		cargo build -p shojiku-wasm --profile wasm-release \
			--target wasm32-unknown-unknown --locked; \
		wasm-bindgen --target web --out-dir /repo/engine/wasm/pkg \
			target/wasm32-unknown-unknown/wasm-release/shojiku_wasm.wasm; \
		wasm-opt -Oz /repo/engine/wasm/pkg/shojiku_wasm_bg.wasm \
			-o /repo/engine/wasm/pkg/shojiku_wasm_bg.wasm; \
		raw=$$(stat -c %s /repo/engine/wasm/pkg/shojiku_wasm_bg.wasm); \
		gz=$$(gzip -9 -c /repo/engine/wasm/pkg/shojiku_wasm_bg.wasm | wc -c); \
		echo "wasm size: raw=$${raw} bytes gzip=$${gz} bytes (budget raw<=$(WASM_MAX_RAW) gzip<=$(WASM_MAX_GZIP))"; \
		[ "$$raw" -le $(WASM_MAX_RAW) ] || { echo "raw over budget"; exit 1; }; \
		[ "$$gz" -le $(WASM_MAX_GZIP) ] || { echo "gzip over budget"; exit 1; }'

engine\:wasm-e2e: ## Browser golden path (Playwright in Docker) — on-demand, not in verify
	@$(call gate,_engine-wasm-e2e,engine:wasm-e2e)

_engine-wasm-e2e:
	@echo "== wasm e2e (browser golden path) =="
	@sh engine/wasm/e2e/run-e2e.sh

## ---- capi (the C ABI cdylib the FFI SDKs load) -------------------------

# The platform matrix the python/ruby/c#/java SDKs ship a binary from.
#
# darwin is deliberately absent: an Apple target cannot be linked from a Linux
# container, and this repository has no local toolchain to fall back on, so
# macOS artifacts are produced on a macOS runner at release time. What IS here
# builds anywhere Docker runs, cross-compilers and all, which is what makes it
# a gate you can run rather than a pipeline you can only read.
#
# Windows is the mingw (`-gnu`) target rather than MSVC: the SDKs load this
# through P/Invoke, JNA, ctypes and fiddle, none of which cares which toolchain
# produced a plain C ABI, and `-gnu` is the one a Linux container can link.
#
# On-demand, like wasm-e2e: three release builds of the whole engine is not
# something `make verify` should pay for on every run.
#
# The cross libc packages are named explicitly rather than left to apt's
# recommends: `ring` compiles C, so a cross gcc without its target headers
# fails deep inside a build script (`bits/libc-header-start.h: No such file`)
# rather than at install time. Which pair is needed depends on the BUILDER's
# architecture — an Apple Silicon machine cross-compiles x86_64, an x86 one
# cross-compiles arm64 — so the recipe picks by `dpkg --print-architecture`
# instead of assuming.
CAPI_TARGETS := x86_64-unknown-linux-gnu aarch64-unknown-linux-gnu x86_64-pc-windows-gnu
CAPI_DIST := dist/capi

engine\:capi-dist: ## Build the C ABI cdylib for the platform matrix + checksums (on-demand)
	@$(call gate,_engine-capi-dist,engine:capi-dist)

_engine-capi-dist:
	@echo "== capi dist ($(CAPI_TARGETS)) =="
	@mkdir -p $(CAPI_DIST)
	@$(GATE_LOCK) $(TARGET_DOCKER) run --rm \
		$(ENGINE_MOUNTS) -w /repo/engine \
		$(RUST_IMAGE) sh -euc '\
		apt-get update -qq >/dev/null; \
		case $$(dpkg --print-architecture) in \
			arm64) cross="gcc-x86-64-linux-gnu libc6-dev-amd64-cross" ;; \
			amd64) cross="gcc-aarch64-linux-gnu libc6-dev-arm64-cross" ;; \
			*) echo "no cross toolchain mapping for this builder"; exit 1 ;; \
		esac; \
		echo "== capi toolchains ($$cross mingw) =="; \
		apt-get install -y -qq $$cross gcc-mingw-w64-x86-64 >/dev/null; \
		for target in $(CAPI_TARGETS); do \
			echo "== capi build $$target =="; \
			rustup target add $$target >/dev/null; \
			CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER=x86_64-linux-gnu-gcc \
			CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc \
			CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc \
			CC_x86_64_unknown_linux_gnu=x86_64-linux-gnu-gcc \
			CC_aarch64_unknown_linux_gnu=aarch64-linux-gnu-gcc \
			CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc \
			cargo build -p shojiku-capi --release --locked --target $$target $(CARGO_JOBS); \
			out=/repo/$(CAPI_DIST)/$$target; mkdir -p $$out; \
			for ext in so dylib dll; do \
				for lib in target/$$target/release/*shojiku_capi.$$ext; do \
					[ -f "$$lib" ] && cp "$$lib" $$out/; \
				done; \
			done; \
			count=$$(ls $$out | wc -l); \
			[ "$$count" -eq 1 ] || { \
				echo "expected one loadable library for $$target, found $$count"; \
				ls $$out; exit 1; }; \
		done; \
		cp /repo/engine/capi/include/shojiku.h /repo/$(CAPI_DIST)/; \
		echo "== capi checksums =="; \
		cd /repo/$(CAPI_DIST) && find . -type f ! -name SHA256SUMS \
			-exec sha256sum {} + | sort -k2 > SHA256SUMS; \
		echo "artifacts:"; cat SHA256SUMS'
	@echo "capi artifacts in $(CAPI_DIST)/ (uncommitted; SHA256SUMS beside them)"

# The prebuilt CLI binaries the SUBPROCESS SDKs (php, go) tell users to
# install. Same shape and same reasoning as `capi-dist` above — including
# the builder-architecture cross-libc pick, since the CLI reaches `ring`
# through the signing crates and so compiles C exactly as the cdylib does.
# On-demand: this is release plumbing, not something `make verify` pays for.
#
# Neither subprocess SDK ever downloads one of these. Installing the binary
# is the user's explicit act; these artifacts are what a GitHub Release
# offers them, and the checksums are how they check what they got.
#
# The two macOS targets are missing here for the same reason as capi's:
# they cannot be linked from a container, so a release runner produces them.
CLI_TARGETS := x86_64-unknown-linux-gnu aarch64-unknown-linux-gnu x86_64-pc-windows-gnu
CLI_DIST := dist/cli

engine\:cli-dist: ## Build the `shojiku` CLI for the platform matrix + checksums (on-demand)
	@$(call gate,_engine-cli-dist,engine:cli-dist)

_engine-cli-dist:
	@echo "== cli dist ($(CLI_TARGETS)) =="
	@mkdir -p $(CLI_DIST)
	@$(GATE_LOCK) $(TARGET_DOCKER) run --rm \
		$(ENGINE_MOUNTS) -w /repo/engine \
		$(RUST_IMAGE) sh -euc '\
		apt-get update -qq >/dev/null; \
		case $$(dpkg --print-architecture) in \
			arm64) cross="gcc-x86-64-linux-gnu libc6-dev-amd64-cross" ;; \
			amd64) cross="gcc-aarch64-linux-gnu libc6-dev-arm64-cross" ;; \
			*) echo "no cross toolchain mapping for this builder"; exit 1 ;; \
		esac; \
		echo "== cli toolchains ($$cross mingw) =="; \
		apt-get install -y -qq $$cross gcc-mingw-w64-x86-64 >/dev/null; \
		for target in $(CLI_TARGETS); do \
			echo "== cli build $$target =="; \
			rustup target add $$target >/dev/null; \
			CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER=x86_64-linux-gnu-gcc \
			CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc \
			CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc \
			CC_x86_64_unknown_linux_gnu=x86_64-linux-gnu-gcc \
			CC_aarch64_unknown_linux_gnu=aarch64-linux-gnu-gcc \
			CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc \
			cargo build -p shojiku-cli --bin shojiku --release --locked --target $$target $(CARGO_JOBS); \
			out=/repo/$(CLI_DIST)/$$target; mkdir -p $$out; \
			found=0; \
			for bin in target/$$target/release/shojiku target/$$target/release/shojiku.exe; do \
				[ -f "$$bin" ] && { cp "$$bin" $$out/; found=1; }; \
			done; \
			[ "$$found" -eq 1 ] || { echo "no shojiku binary for $$target"; exit 1; }; \
		done; \
		echo "== cli checksums =="; \
		cd /repo/$(CLI_DIST) && find . -type f ! -name SHA256SUMS \
			-exec sha256sum {} + | sort -k2 > SHA256SUMS; \
		echo "artifacts:"; cat SHA256SUMS'
	@echo "cli artifacts in $(CLI_DIST)/ (uncommitted; SHA256SUMS beside them)"

## ---- job: sdk-ruby -----------------------------------------------------

# Where `make engine:capi-lib` parks the HOST-architecture cdylib the SDK images
# load. Under the same gitignored tree as the release matrix, in its own
# subdirectory so a `capi-dist` run and a gate run never overwrite each other.
CAPI_LOCAL := $(CAPI_DIST)/local
# Floor from docs/agents/sdk.md. CI also runs the newest supported line;
# the tag carries the version so the two do not overwrite each other.
RUBY_VER ?= 3.3
RUBY_IMAGE := shojiku-sdk-ruby:$(RUBY_VER)$(SDK_SUFFIX)

# CAPI_PREBUILT=1 accepts a library that is already in place instead of
# building one. The seven SDK gates each depend on this target, so in a
# pipeline that runs them as parallel jobs the engine would otherwise be
# built seven times over; CI builds it once, passes it between jobs as an
# artifact, and sets this. It is deliberately opt-IN — a stale library
# silently satisfying a local gate is exactly the failure this repository
# spent a cycle on, so nothing infers "prebuilt" from the file's presence.
engine\:capi-lib: ## Build the host-arch C ABI cdylib into dist/capi/local (SDK gates load it)
	@$(call gate,_engine-capi-lib,engine:capi-lib)

_engine-capi-lib:
	@echo "== capi lib (host arch) =="
	@mkdir -p $(CAPI_LOCAL)
	@if [ "$(CAPI_PREBUILT)" = "1" ]; then \
		ls $(CAPI_LOCAL)/*shojiku_capi.* >/dev/null 2>&1 || { \
			echo "CAPI_PREBUILT=1 but $(CAPI_LOCAL)/ carries no library"; exit 1; }; \
		echo "using the prebuilt library in $(CAPI_LOCAL)/"; \
		exit 0; \
	fi; \
	$(CARGO_IN_DOCKER) 'cargo build -p shojiku-capi --release --locked $(CARGO_JOBS); \
		for ext in so dylib dll; do \
			for lib in target/release/*shojiku_capi.$$ext; do \
				[ -f "$$lib" ] && cp "$$lib" /repo/$(CAPI_LOCAL)/; \
			done; \
		done; \
		count=$$(ls /repo/$(CAPI_LOCAL) | wc -l); \
		[ "$$count" -eq 1 ] || { \
			echo "expected one loadable library, found $$count"; \
			ls /repo/$(CAPI_LOCAL); exit 1; }'
	@echo "engine library: $(CAPI_LOCAL)/"

## ---- job: napi ---------------------------------------------------------

# Where the host-architecture Node addon lands, beside the cdylib and
# gitignored the same way. A `.node` file is an ordinary dynamic library under
# a name node's loader recognises, so this is a rename rather than a repack.
NAPI_LOCAL := dist/napi/local

# The addon is the node SDK's deliverable and the ONE build that turns the
# `shim` feature on. Everything else in the grid builds this crate WITHOUT it
# — which is the point: `cargo test`/`llvm-cov` never compile the N-API
# marshalling glue, so it stays out of the 100% coverage surface exactly as
# engine/wasm's wasm-bindgen shim does.
#
# `clippy` (which passes --all-features) DOES lint the shim, so this target
# does not repeat it; what only this target can prove is that the shim LINKS
# and that node can load what comes out.
# NAPI_PREBUILT=1 is the addon's half of the CAPI_PREBUILT switch above, with
# the same reasoning and the same opt-IN discipline. Only the BUILD is
# skipped: the node load check below still runs, which is exactly what you
# want over an addon that traveled as a pipeline artifact.
engine\:napi: ## Build the Node addon (engine/napi with the shim feature) into dist/napi/local
	@$(call gate,_engine-napi,engine:napi)

_engine-napi:
	@echo "== napi addon (host arch) =="
	@mkdir -p $(NAPI_LOCAL)
	@if [ "$(NAPI_PREBUILT)" = "1" ]; then \
		[ -f "$(NAPI_LOCAL)/shojiku.node" ] || { \
			echo "NAPI_PREBUILT=1 but $(NAPI_LOCAL)/shojiku.node is missing"; exit 1; }; \
		echo "using the prebuilt addon in $(NAPI_LOCAL)/"; \
		exit 0; \
	fi; \
	$(CARGO_IN_DOCKER) 'cargo build -p shojiku-napi --release --locked \
		--features shim $(CARGO_JOBS); \
		found=0; \
		for ext in so dylib dll; do \
			for lib in target/release/*shojiku_napi.$$ext; do \
				[ -f "$$lib" ] && cp "$$lib" /repo/$(NAPI_LOCAL)/shojiku.node && found=1; \
			done; \
		done; \
		[ "$$found" -eq 1 ] || { echo "no loadable addon was produced"; exit 1; }'
	@echo "== napi load check (node $(NODE_FLOOR_IMAGE)) =="
	@# ONE LINE, deliberately. A backslash-newline inside these single quotes
	@# is not a shell continuation, so what follows reaches the interpreter
	@# verbatim — fine for the recipes whose quoted body IS shell (the shell
	@# joins the lines itself), fatal here because JavaScript has no such
	@# continuation and node dies on the stray backslash. GNU Make 3.81, which
	@# macOS still ships, strips the pair before the shell sees it and hides
	@# the whole problem; Make 4.x on a Linux runner does not, so this failed
	@# only in CI.
	@docker run --rm -v "$(CURDIR)/$(NAPI_LOCAL):/addon:ro" $(NODE_FLOOR_IMAGE) \
		node -e 'const a=require("/addon/shojiku.node"); if (a.abiVersion() !== 1) { throw new Error("unexpected ABI revision"); } console.log("addon loads; abi", a.abiVersion());'
	@echo "engine addon: $(NAPI_LOCAL)/shojiku.node"

## ---- job: cli-bin ------------------------------------------------------

# Where the host-architecture `shojiku` BINARY lands for the SUBPROCESS SDKs'
# gate images, under the same gitignored tree as the release matrix and in its
# own subdirectory so a `cli-dist` run and a gate run never overwrite each
# other. `capi-lib` for the four FFI SDKs, `napi` for node, this for php/go:
# the same rule three times over — the engine is built ONCE through the pinned
# Rust image and injected already compiled, and no language image compiles
# Rust.
CLI_LOCAL := $(CLI_DIST)/local

# CLI_PREBUILT=1 is the subprocess SDKs' half of the CAPI_PREBUILT switch
# above, with the same reasoning and the same opt-IN discipline.
#
# What is built is also run, as the addon is loaded: the CLI works on its main
# thread, whose stack the operating system sets (1 MiB on Windows), so
# scripts/check-cli-stack.sh gives it definitions of the largest
# `maxSchemaDepth` with a stack of that size. This is the build of the Docker
# host, not the Windows binary. A prebuilt binary was checked where it was
# built.
engine\:cli-bin: ## Build the host-arch `shojiku` CLI into dist/cli/local (subprocess SDK gates run it) and run it on a 1 MiB stack
	@$(call gate,_engine-cli-bin,engine:cli-bin)

_engine-cli-bin:
	@echo "== cli bin (host arch) =="
	@mkdir -p $(CLI_LOCAL)
	@if [ "$(CLI_PREBUILT)" = "1" ]; then \
		[ -x "$(CLI_LOCAL)/shojiku" ] || { \
			echo "CLI_PREBUILT=1 but $(CLI_LOCAL)/shojiku is missing or not executable"; \
			exit 1; }; \
		echo "using the prebuilt binary in $(CLI_LOCAL)/"; \
		exit 0; \
	fi; \
	$(CARGO_IN_DOCKER) 'cargo build -p shojiku-cli --bin shojiku --release --locked \
		$(CARGO_JOBS); \
		cp target/release/shojiku /repo/$(CLI_LOCAL)/; \
		/repo/scripts/check-cli-stack.sh /repo/$(CLI_LOCAL)/shojiku'
	@echo "engine binary: $(CLI_LOCAL)/shojiku"

## ---- fuzzing (on-demand, NOT in verify) --------------------------------
#
# Coverage-guided fuzzing of the parsers that read attacker-chosen bytes: the
# shared PDF reader, the whole verifier, and the two DER-side parsers a
# mutating fuzzer would otherwise never reach. Deliberately out of `verify`:
# fuzzing has no natural end, so a gate would either be useless (a few
# seconds) or unbearable. What CI runs instead is the corpus REPLAY in
# the `fuzz_corpus` suites of engine/core, engine/formatter, engine/fetch,
# engine/layout, engine/image, engine/authoring, engine/layout-box,
# engine/mcp and engine/capi, and engine/verify's tests — every committed
# seed through the same entry points.
#
# engine/fuzz is outside the workspace (nightly + libFuzzer + a sanitizer
# runtime), so this target owns its whole toolchain: nightly, a C++ compiler
# (libfuzzer-sys builds libFuzzer from source), and cargo-fuzz. All three
# persist in the named volumes except g++, which is a per-run apt install.
#
#   make engine:fuzz                           every target, 60s each
#   make engine:fuzz FUZZ_GROUP=wire           the authored-input doors only
#   make engine:fuzz FUZZ_GROUP=sign           the PDF/CMS parsers only
#   make engine:fuzz FUZZ_GROUP=scalar         the URL/path checks, date patterns and number layouts
#   make engine:fuzz FUZZ_GROUP=text           text wrapping, shaping and overflow
#   make engine:fuzz FUZZ_GROUP=image          raster decoding, SVG parsing and asset sources
#   make engine:fuzz FUZZ_GROUP=box            the flex distribution, length resolution and grid tracks
#   make engine:fuzz FUZZ_GROUP=host           MCP frames and URIs, the format catalog, the C ABI
#   make engine:fuzz FUZZ_TARGET=cms_container one target
#   make engine:fuzz FUZZ_SECS=600             longer runs
#
# Each target is ALSO wrapped in a wall-clock `timeout`, because libFuzzer's
# own `-max_total_time` has been seen to overshoot enormously: `trust_anchors`
# twice ran past ten minutes on a fifteen-second budget while its own exec/s
# figure implied only ~10 seconds had passed, then behaved normally on the
# next run. Whatever the cause, an on-demand target that might run for ten
# minutes reads as a hang, so the wall clock is the real bound. SIGINT lets
# libFuzzer save its corpus on the way out, and 124/130 mean "budget reached"
# rather than failure — a real crash exits with libFuzzer's own non-zero
# status and stops the loop.
#
# A crash lands in engine/fuzz/artifacts/<target>/ (on the repo mount, where
# you can read it); turn it into a committed corpus file — the replay tests
# then guard it — rather than committing the artifact.
#
# Two things to know before hand-rolling a `cargo fuzz run` outside this
# target: the FIRST corpus argument is the WRITABLE one (pass the volume path
# first and the committed seeds after, or libFuzzer writes its finds into the
# repo mount), and the pinned rust image has `gcc` but no `g++`/`clang` — a
# fuzz dependency needing a C++ compiler fails at build time, not at run time.
#
# The WORKING corpus lives in a named volume, not on the repo mount, and that
# is a performance decision rather than tidiness: libFuzzer writes a file per
# NEW/REDUCE, which is thousands of small writes a minute, and on a bind mount
# that turned a 20-second budget into a six-minute run that looked exactly
# like a hang. It persists across runs like the cargo volume does;
# `docker volume rm shojiku-fuzz-corpus` starts over.
# Targets come in GROUPS, because the set has outgrown one run: at the
# default 60s each, all of them is over ten minutes, which is a long time to
# wait to fuzz the one door you just changed. `FUZZ_GROUP` names a group,
# `FUZZ_TARGET` still names a single target and wins over both.
FUZZ_SIGN_TARGETS := pdf_document verify_document contents_window cms_container trust_anchors
FUZZ_WIRE_TARGETS := core_template core_params core_definitions core_ruby \
                     formatter_langpack formatter_fontpack
FUZZ_SCALAR_TARGETS := fetch_redirects link_url formatter_pattern formatter_amounts \
                     formatter_pack_paths
FUZZ_TEXT_TARGETS := layout_wrap layout_shape layout_overflow
FUZZ_IMAGE_TARGETS := image_raster image_svg image_source
FUZZ_BOX_TARGETS  := box_flex box_resolve
FUZZ_HOST_TARGETS := mcp_frames mcp_uri authoring_format_catalog authoring_limits \
                     capi_request
FUZZ_TARGETS      := $(FUZZ_SIGN_TARGETS) $(FUZZ_WIRE_TARGETS) $(FUZZ_SCALAR_TARGETS) \
                     $(FUZZ_TEXT_TARGETS) $(FUZZ_IMAGE_TARGETS) $(FUZZ_BOX_TARGETS) \
                     $(FUZZ_HOST_TARGETS)
FUZZ_GROUP   ?=
FUZZ_TARGET  ?=
FUZZ_SECS    ?= 60

# cargo-fuzz, installed by engine:fuzz from crates.io at this version. This
# pins the version number only, not a hash of the .crate file. Nothing bumps
# it automatically.
CARGO_FUZZ_VERSION := 0.13.2

# cargo-mutants, installed by engine:mutants from crates.io at this version.
# Like CARGO_FUZZ_VERSION this pins the version number only, not a hash of the
# .crate file. It is installed with `cargo install` rather than the
# checksum-pinned release tarball (scripts/pinned-tools.sh) because upstream
# publishes a Linux binary for x86_64 only and the gate containers also run on
# arm64. It is not baked into the toolchain image because it is an on-demand
# tool, like cargo-fuzz.
CARGO_MUTANTS_VERSION := 27.1.0

# The ref engine:mutants compares the working tree against (through the merge
# base with HEAD): `make engine:mutants MUTANTS_BASE=<ref>`. Not named BASE:
# make reads every environment variable as a make variable, and a BASE that a
# shell happens to export would change the comparison without any sign of it.
MUTANTS_BASE ?= origin/main

# sign = the parsers that read a PDF nobody vetted; wire = the authored-input
# doors (template/params/definitions/ruby + the two pack manifests); scalar =
# the single-value checks (a fetch URL and its redirect hops, a link URL, a
# date pattern, a number's currency, unit and percentage layouts, the
# font-pack file paths and the pack/locale ids); text =
# the measurement of params text (line wrapping, shaping, and the shrink and
# ellipsis overflow policies) over a fixed font chain; image = raster
# decoding, SVG parsing and asset sources; box = the box-model math (flex
# distribution, length resolution, grid tracks); host = the input a host
# passes to the engine (MCP frames and resource URIs, the format catalog,
# the C ABI request envelope). An unknown group name is a typo, and
# silently fuzzing NOTHING is the worst possible answer to one, so it is
# refused.
ifeq ($(FUZZ_GROUP),sign)
FUZZ_SELECTED := $(FUZZ_SIGN_TARGETS)
else ifeq ($(FUZZ_GROUP),wire)
FUZZ_SELECTED := $(FUZZ_WIRE_TARGETS)
else ifeq ($(FUZZ_GROUP),scalar)
FUZZ_SELECTED := $(FUZZ_SCALAR_TARGETS)
else ifeq ($(FUZZ_GROUP),text)
FUZZ_SELECTED := $(FUZZ_TEXT_TARGETS)
else ifeq ($(FUZZ_GROUP),image)
FUZZ_SELECTED := $(FUZZ_IMAGE_TARGETS)
else ifeq ($(FUZZ_GROUP),box)
FUZZ_SELECTED := $(FUZZ_BOX_TARGETS)
else ifeq ($(FUZZ_GROUP),host)
FUZZ_SELECTED := $(FUZZ_HOST_TARGETS)
else ifeq ($(FUZZ_GROUP),)
FUZZ_SELECTED := $(FUZZ_TARGETS)
else
$(error unknown FUZZ_GROUP `$(FUZZ_GROUP)`: expected `sign`, `wire`, `scalar`, `text`, `image`, `box` or `host`)
endif

engine\:fuzz: ## Fuzz the untrusted-input parsers (nightly+libFuzzer; FUZZ_GROUP=sign|wire|scalar|text|image|box|host FUZZ_TARGET=<name>)
	@$(call gate,_engine-fuzz,engine:fuzz)

# `rustup toolchain install` runs with the image's own CARGO_HOME: it refuses
# ("rustup is not installed at '/cargo-cache'") under the cache volume's,
# where rustup itself does not live. `rustup target add` elsewhere does not
# check, and cargo-fuzz still installs onto the volume. cargo-fuzz is
# installed at CARGO_FUZZ_VERSION because `cargo install` is outside the age
# check in engine/.cargo/config.toml.
#
# Plain `docker run`, not $(TARGET_DOCKER): the fuzz crate is outside the
# workspace and builds into its OWN engine/fuzz/target, which the gate's
# target volume (mounted over engine/target) does not cover. On-demand and nightly-only,
# so it stays on the bind mount — `rm -rf engine/fuzz/target` reclaims it.
_engine-fuzz:
	@echo "== fuzz ($(FUZZ_SECS)s per target) =="
	@$(GATE_LOCK) docker run --rm \
		$(ENGINE_MOUNTS) -w /repo/engine/fuzz \
		-v shojiku-fuzz-corpus:/fuzz-corpus \
		$(RUST_IMAGE) sh -euc '\
		export PATH="$$PATH:$$CARGO_HOME/bin"; \
		command -v g++ >/dev/null 2>&1 || { \
			apt-get update -qq >/dev/null && \
			apt-get install -y -qq g++ >/dev/null; }; \
		CARGO_HOME=/usr/local/cargo rustup toolchain install nightly --profile minimal >/dev/null; \
		[ "$$(cargo fuzz --version 2>/dev/null)" = "cargo-fuzz $(CARGO_FUZZ_VERSION)" ] \
			|| cargo install cargo-fuzz --version $(CARGO_FUZZ_VERSION) --locked; \
		cargo +nightly run --example seed; \
		for target in $(if $(FUZZ_TARGET),$(FUZZ_TARGET),$(FUZZ_SELECTED)); do \
			echo "== fuzz $$target =="; \
			mkdir -p /fuzz-corpus/$$target; \
			status=0; \
			timeout -s INT $$(( $(FUZZ_SECS) * 4 + 60 )) \
				cargo +nightly fuzz run --fuzz-dir /repo/engine/fuzz "$$target" \
				/fuzz-corpus/$$target corpus/$$target \
				-- -max_total_time=$(FUZZ_SECS) || status=$$?; \
			[ $$status -eq 0 ] || [ $$status -eq 124 ] || [ $$status -eq 130 ] \
				|| exit $$status; \
		done'

engine\:mutants: ## cargo-mutants over the engine/ changes since the merge base with origin/main (local only, not in verify; MUTANTS_BASE=<ref>)
	@$(call gate,_engine-mutants,engine:mutants)

# Reports the rewrites of changed lines that no test detects. cargo-mutants
# rewrites one piece of a changed line at a time (a comparison operator
# replaced, a function body replaced by a fixed return value, a match arm
# removed) and runs the tests against each rewrite, called a mutant. A mutant
# on which every test still passes is MISSED: no test detects that rewrite.
#
# PASS means that every mutant cargo-mutants generated from the changed lines
# and could compile made a test fail. It does not mean the code is correct. A
# changed line cargo-mutants has no rewrite for is not checked, a mutant that
# does not compile (listed in unviable.txt) is not checked, and a diff with no
# changed engine/ source line selects no mutant and passes.
#
# Each mutant is tested with the tests of the crate the mutant is in, which is
# the cargo-mutants default (`--workspace` selects the crates to MUTATE, not
# the tests to run). A line that only another crate's tests check is therefore
# reported MISSED. `--test-workspace=true` would run every crate's tests for
# every mutant; it is not passed because every mutant would then cost a test
# run of the whole workspace.
#
# Local only, not in CI and not in `verify`: every mutant costs one build and
# one test run of the crate it is in, and the answer is about the tests you
# just wrote, which you want before the commit rather than after the push.
#
# The diff runs from the merge base of $(MUTANTS_BASE) and HEAD to the working
# tree, so commits and uncommitted edits are both covered. The merge base is
# only as new as the local copy of $(MUTANTS_BASE): fetch it first, or the
# diff also holds what main gained since. `git diff` omits a file git does not
# track yet: run `git add -N <new file>` first, or the lines of that file are
# not mutated. Paths are made relative to engine/ because engine/ is the
# workspace root cargo-mutants reads. The diff holds .rs files only, and its
# format is fixed by flags (no colour, no external diff tool, a/ and b/ path
# prefixes) so that a personal git setting such as diff.noprefix cannot change
# what cargo-mutants reads.
#
# Results stay in .make-logs/mutants.out/ (outcomes.json, caught.txt,
# missed.txt, unviable.txt, timeout.txt). The exit code of cargo-mutants is the
# verdict: 0 PASS, any other code FAIL, among them 2 (a mutant was missed),
# 3 (a test timed out), 4 (the tests fail before any rewrite), 5 (the diff
# does not match the source tree) and 6 (the diff cannot be parsed).
#
# The source the gate container mounts is never rewritten. The recipe copies
# every file git tracks or would track (`git ls-files -co --exclude-standard`,
# listed on the host because the container cannot read a worktree's .git) to
# /tmp/mutants-src inside the container and runs cargo-mutants --in-place on
# that copy, so a run stopped half-way leaves no mutant in the working tree.
# cargo-mutants' own copy mode is not used because it copies only the
# workspace directory, engine/, and the layout tests read the font packs from
# packs/ beside engine/: in that copy the layout tests fail before any rewrite.
#
# The copy builds with CARGO_TARGET_DIR=engine/target/mutants, apart from the
# gates' own artifacts. With the gate volumes on, the intermediate build units
# go to /build (CARGO_BUILD_BUILD_DIR, the gate's build volume, which the deps
# image initialised) and only the final artifacts go to engine/target/mutants,
# on the gate's target volume. With GATE_VOLUMES=0 (CI) there is no /build
# volume and everything goes to engine/target/mutants on the bind mount, which
# survives between runs. `tar -xm` matters in that case: it gives every copied
# file the time of the copy. Without it a copied file keeps the older time it
# has on the host, cargo reads the build of the previous run's last mutant in
# engine/target/mutants as newer than that file, and the next run tests the
# previous run's mutant instead of the source. (A local gate starts with new
# volumes, so it has no earlier mutant build to read.)
#
# JOBS is passed to cargo itself (`--cargo-arg`, which takes one argument, so
# the `--jobs=N` spelling rather than CARGO_JOBS' `--jobs N`), not to
# `cargo mutants --jobs`, which sets how many mutants are built in parallel.
_engine-mutants:
	@echo "== diff =="
	@mkdir -p .make-logs
	@base=$$(git merge-base $(MUTANTS_BASE) HEAD) || { \
		echo "engine:mutants: no merge base between $(MUTANTS_BASE) and HEAD (fetch $(MUTANTS_BASE), or pass MUTANTS_BASE=<ref>)" >&2; \
		exit 1; }; \
		git diff --no-color --no-ext-diff --src-prefix=a/ --dst-prefix=b/ \
			--relative=engine "$$base" -- "engine/*.rs" > .make-logs/mutants.diff
	@git ls-files -z -co --exclude-standard > .make-logs/mutants.ls
	@xargs -0 sh -c 'for f do if [ -e "$$f" ] || [ -L "$$f" ]; then printf "%s\0" "$$f"; fi; done' sh \
		< .make-logs/mutants.ls > .make-logs/mutants.files
	@echo "== mutants =="
	@$(CARGO_IN_DOCKER) '\
		rm -rf /repo/.make-logs/mutants.out /tmp/mutants-src /tmp/mutants-src.tar; \
		export PATH="$$PATH:$$CARGO_HOME/bin"; \
		[ "$$(cargo mutants --version 2>/dev/null)" = "cargo-mutants $(CARGO_MUTANTS_VERSION)" ] \
			|| cargo install cargo-mutants --version $(CARGO_MUTANTS_VERSION) --locked; \
		mkdir -p /tmp/mutants-src; \
		tar -C /repo --null -T /repo/.make-logs/mutants.files -cf /tmp/mutants-src.tar; \
		tar -C /tmp/mutants-src -xmf /tmp/mutants-src.tar; \
		rm /tmp/mutants-src.tar; \
		cd /tmp/mutants-src/engine; \
		CARGO_TARGET_DIR=/repo/engine/target/mutants \
		cargo mutants --in-place --in-diff /repo/.make-logs/mutants.diff \
			--output /repo/.make-logs --workspace \
			$(if $(JOBS),--cargo-arg=--jobs=$(JOBS))'

engine\:render: ## Render one template with the pack dirs already right: TPL=<file.yml> PARAMS=<file.json>
	@if [ -z "$(TPL)" ] || [ -z "$(PARAMS)" ]; then \
		echo 'usage: make engine:render TPL=examples/business/invoice-ja/templates.yml PARAMS=examples/business/invoice-ja/params.json' >&2; \
		echo '  Both are required: `shojiku render` takes --templates and --params.' >&2; \
		echo '  A hand-run CLI has NO default pack directory — only this target passes one,' >&2; \
		echo '  which is why an ad-hoc `cargo run -p shojiku-cli` dies with `font pack not found`.' >&2; \
		exit 2; \
	fi
	@$(GATE_LOCK) $(MAKE) --no-print-directory _engine-render

# One gate-lock hold over the build and the run, so both see the same gate volumes.
_engine-render:
	@$(CARGO_IN_DOCKER) 'cargo build --release -p shojiku-cli --locked'
	@$(GATE_LOCK) $(TARGET_DOCKER) run --rm \
		-v "$(CURDIR):/repo" -w /repo \
		-e SHOJIKU_FONT_DIR=/repo/packs/fonts \
		-e SHOJIKU_LOCALE_DIR=/repo/packs/locale \
		$(RUST_IMAGE) ./engine/target/release/shojiku render \
			--templates "$(TPL)" \
			--params "$(PARAMS)" \
			--output /repo/.make-logs/engine-render.pdf
	@printf 'wrote .make-logs/engine-render.pdf\n'

engine\:preview: ## Rasterize one template to PNG so a human can LOOK at it: TPL=<file.yml> PARAMS=<file.json>
	@if [ -z "$(TPL)" ] || [ -z "$(PARAMS)" ]; then \
		echo 'usage: make engine:preview TPL=examples/business/invoice-ja/templates.yml PARAMS=examples/business/invoice-ja/params.json' >&2; \
		echo '  The PNG sibling of engine:render, for looking at a template with no' >&2; \
		echo '  browser in the loop: examples:render only rasterizes the COMMITTED' >&2; \
		echo '  examples, and a PDF needs a viewer this repo does not ship.' >&2; \
		exit 2; \
	fi
	@$(GATE_LOCK) $(MAKE) --no-print-directory _engine-preview

_engine-preview:
	@$(CARGO_IN_DOCKER) 'cargo build --release -p shojiku-cli --locked'
	@rm -f $(CURDIR)/.make-logs/engine-preview-*.png
	@$(GATE_LOCK) $(TARGET_DOCKER) run --rm \
		-v "$(CURDIR):/repo" -w /repo \
		-e SHOJIKU_FONT_DIR=/repo/packs/fonts \
		-e SHOJIKU_LOCALE_DIR=/repo/packs/locale \
		$(RUST_IMAGE) ./engine/target/release/shojiku preview \
			--templates "$(TPL)" \
			--params "$(PARAMS)" \
			--output /repo/.make-logs/engine-preview-{page}.png
	@ls .make-logs/engine-preview-*.png
