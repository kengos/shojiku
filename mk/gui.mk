# gui/ — the Designer packages (pnpm workspace) and its dev surfaces
#
# Every target defined here is named `gui:<job>` (public) or `_gui-<job>`
# (private, carrying the recipe). `make make:check` enforces exactly that.

gui\:lock: ## Re-resolve gui/pnpm-lock.yaml after a package.json change
	@echo "== gui:lock =="
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --lockfile-only'

gui\:update: ## Bump gui/ deps within their package.json ranges
	@echo "== gui:update =="
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm update -r'

## ---- job: gui ----------------------------------------------------------

# The pnpm version is declared ONCE, by `packageManager` in each workspace's
# package.json, and read back out here. corepack used to be what acted on that
# declaration; Node stopped bundling corepack at 25, so pnpm is installed
# directly instead — the declaration stays the single source of truth, only the
# mechanism that honours it changed.
PNPM_VERSION     := $(shell sed -n 's/.*"packageManager": *"pnpm@\([^"]*\)".*/\1/p' gui/package.json)
PNPM_VERSION_SDK := $(shell sed -n 's/.*"packageManager": *"pnpm@\([^"]*\)".*/\1/p' sdk/js/package.json)

# Run a pnpm command over the gui/ workspace in the pinned Node image. A named
# volume persists the pnpm store across runs (like the cargo volume).
# pnpm is installed at the version gui/package.json pins (see PNPM_VERSION).
#
# Iterating on a few gui test files is much faster than the whole `make gui:verify`,
# but run it under THIS image and THIS store volume — copy the flags below
# rather than improvising a pair. `node_modules` lives on the repo mount, so an
# install under a different base image leaves another platform's native
# bindings there and the next run dies with `Cannot find module
# './rolldown-binding.<platform>.node'`, which reads exactly like a broken
# dependency tree rather than an image mismatch. Do not improvise the scoped
# run: `make gui:test F=<pattern>` is it, and it already carries this recipe
# (COREPACK_ENABLE_DOWNLOAD_PROMPT=0 included — without it corepack blocks on a
# download prompt no one is there to answer). Re-run `make gui:verify` before committing.
PNPM_IN_DOCKER = $(GATE_LOCK) docker run --rm \
	-v "$(CURDIR):/repo" -w /repo/gui \
	-v "$(PNPM_VOLUME):/pnpm-store" \
	-e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
	$(NODE_IMAGE) sh -euc

gui\:verify: ## gui/ workspace gates: line budget + typecheck + lint (0 warnings) + test/coverage
	@$(call gate,_gui-verify,gui:verify)

_gui-verify: _gui-budget
	@echo "== gui (typecheck + lint + coverage) =="
	@test -d engine/wasm/pkg || $(MAKE) _engine-wasm
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		pnpm -r typecheck; \
		pnpm lint; \
		pnpm -r test $(if $(JOBS),-- $(VITEST_JOBS))'

gui\:lint: ## gui/ typecheck + lint only
	@$(call gate,_gui-lint,gui:lint)

_gui-lint:
	@echo "== gui lint =="
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		pnpm -r typecheck; \
		pnpm lint'

# F=<pattern> narrows the run to test files whose path matches, for the
# edit-run-edit loop (`make gui:test F=documentMetaModel`). It deliberately
# drops --coverage: one file cannot meet a 100% workspace threshold, so a
# scoped run that kept it would always fail and teach you to ignore the gate.
# `--passWithNoTests` is what lets it sweep every workspace package when only
# one of them holds a match. The plain form (no F) is the real gate and is what
# `make verify` runs; a narrowed run proves nothing about the others, so finish
# with `make gui:test` before saying tests pass.
gui\:test: ## gui/ vitest only, no budget/typecheck/lint (F=<pattern> narrows, no coverage)
	@$(call gate,_gui-test,gui:test)

_gui-test:
	@echo "== gui test$(if $(F), (F=$(F))) =="
	@test -d engine/wasm/pkg || $(MAKE) _engine-wasm
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		$(if $(F),pnpm -r exec vitest run --passWithNoTests "$(F)",pnpm -r test $(if $(JOBS),-- $(VITEST_JOBS)))'

gui\:mutants: ## @mizchi/mutator over the gui/ changes since the merge base with origin/main (local only, not in verify; MUTANTS_BASE=<ref>)
	@$(call gate,_gui-mutants,gui:mutants)

# Reports the rewrites of changed lines that no test detects. @mizchi/mutator
# (pinned in gui/package.json) rewrites one piece of a changed line at a time
# (an operator replaced, a condition replaced by true or false, a statement
# removed) and runs the Vitest tests that cover it against each rewrite,
# called a mutant. A mutant on which every test still passes SURVIVED, and a
# mutant on a line no test runs has NO COVERAGE: no test detects either one.
#
# PASS means that the mutation score of the changed lines is 100%: every
# mutant mutator generated from them and ran made a test fail or time out.
# (engine:mutants counts a timeout as a FAIL; mutator counts it as detected.)
# A PASS does not mean the code is correct. A changed line mutator has no
# rewrite for is not checked; a mutant that does not type-check (CompileError)
# and a mutant mutator proves equivalent or ignores (logging-only code) are
# not run and not counted; and a diff with no changed source line under a
# package's src/ selects no mutant and passes. `--fail-on-survived` alone
# would let a NoCoverage mutant pass, so the recipe also passes
# `--threshold-break 100`, whose score counts NoCoverage as undetected. When
# every test that killed a mutant in an earlier run (recorded in the package's
# .mutator/ cache) is deleted or renamed, mutator runs that mutant again, even
# on an unchanged line: a rerun mutant that survives fails the run, and a
# rerun mutant that no remaining test runs (NoCoverage) does not. A survivor
# you judge equivalent stays a FAIL; write the judgement in the PR
# description. Do not run `mutator accept`: it writes
# gui/<package>/mutator.accepted.json, and every later run then treats the
# accepted mutant as ignored.
#
# Each of the three packages runs on its own, with its own vitest.config.ts,
# so a designer-core line that only a Designer test checks is reported as
# undetected. A package with no change under its src/ is skipped: on a run
# with no usable cache (the first run, or after a change to the lockfile, a
# tsconfig, the Vitest config or setup files, or mutator's options) mutator
# runs the whole suite of a package before any mutant to find which test
# covers which line, and for the Designer that run takes minutes. A change to
# test files alone still runs the package. Test files (`*.test.*`, mutator's
# default exclude) and the Designer's src/testkit/ are not mutated.
#
# Local only, not in CI and not in `verify`, for the reason engine:mutants
# gives: the answer is about the tests you just wrote, before the commit.
#
# mutator inserts each mutant through a Vite transform hook, in memory: it
# never writes a mutant to a source file, so a run stopped half-way leaves the
# working tree as it was. It keeps its cache under each package's .mutator/
# (gitignored).
#
# `--since` makes mutator run git itself (merge-base, diff, ls-files), so the
# diff covers commits, uncommitted edits and files git does not track yet. The
# merge base is only as new as the local copy of $(MUTANTS_BASE): fetch it
# first, or the diff also holds the commits $(MUTANTS_BASE) received after its
# local copy was last fetched. The recipe computes the merge base on the host
# first, so that a missing $(MUTANTS_BASE) fails with the message
# engine:mutants prints. The git common directory is mounted at its host path
# because a linked worktree's .git file names that path, and in the main
# checkout (where the git directory is the common directory) also over
# /repo/.git. Both mounts are read-only: the working-tree files' stat data
# differs between the host and the container, so every `git diff` mutator runs
# would otherwise write the container's stat data into the host's .git/index.
# With the mount read-only, git cannot take the index lock and skips that
# write without an error; it still compares the content of each file whose
# stat differs, so the diff holds only real changes. Turning off
# diff.autoRefreshIndex instead also turns off that comparison, and every file
# then counts as changed. The container's git does not read the host's global
# gitignore, so a file ignored only there counts as an untracked, wholly
# changed file inside the container.
#
# JOBS is passed as `--max-workers`, the total number of Vitest workers across
# mutator's sessions, not the number of mutants run in parallel.
#
# The JSON reports stay in .make-logs/gui-mutants/<package>/, removed at the
# start of every run. The exit code is the verdict: 0 PASS, any other code
# FAIL, among them 1 (invalid options or an error mutator did not handle), 2
# (the score is below 100%) and 4 (the tests fail before any rewrite). The
# recipe runs every changed package and exits with the first non-zero code.
#
# The full Node image, not the slim NODE_IMAGE the other gui gates use,
# because mutator needs git and the slim image has none. Keep
# GUI_MUTANTS_IMAGE and NODE_IMAGE on the same Node major and Debian release:
# the node_modules they share holds native bindings built for that platform.
GUI_MUTANTS_IMAGE := node:26-bookworm
GUI_MUTANTS_PACKAGES := designer-core designer designer-app

# mutator holds the coverage of a package's tests in memory. For the Designer
# that exceeds Node's default limit of about 4 GB when a change touches files
# most tests load, and the run ends without testing a mutant. The limit is for
# each Node process, and sets nothing aside.
GUI_MUTANTS_HEAP_MIB := 8192

_gui-mutants:
	@echo "== diff =="
	@rm -rf .make-logs/gui-mutants
	@base=$$(git merge-base $(MUTANTS_BASE) HEAD) || { \
		echo "gui:mutants: no merge base between $(MUTANTS_BASE) and HEAD (fetch $(MUTANTS_BASE), or pass MUTANTS_BASE=<ref>)" >&2; \
		exit 1; }; \
	common=$$(git rev-parse --path-format=absolute --git-common-dir); \
	gitmounts="-v $$common:$$common:ro"; \
	if [ "$$(git rev-parse --path-format=absolute --git-dir)" = "$$common" ]; then \
		gitmounts="$$gitmounts -v $$common:/repo/.git:ro"; \
	fi; \
	changed=; \
	for p in $(GUI_MUTANTS_PACKAGES); do \
		if ! git diff --quiet "$$base" -- "gui/$$p/src" \
			|| [ -n "$$(git ls-files --others --exclude-standard -- "gui/$$p/src")" ]; then \
			changed="$$changed $$p"; \
		fi; \
	done; \
	if [ -z "$$changed" ]; then \
		echo "gui:mutants: no change under gui/<package>/src since $$base, no mutant to run"; \
		exit 0; \
	fi; \
	test -d engine/wasm/pkg || $(MAKE) _engine-wasm; \
	echo "== mutants ($$changed ) =="; \
	$(GATE_LOCK) docker run --rm \
		-v "$(CURDIR):/repo" -w /repo/gui \
		$$gitmounts \
		-v "$(PNPM_VOLUME):/pnpm-store" \
		-e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
		-e NODE_OPTIONS=--max-old-space-size=$(GUI_MUTANTS_HEAP_MIB) \
		$(GUI_MUTANTS_IMAGE) sh -euc 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		git config --global --add safe.directory "*"; \
		status=0; \
		for p in '"$$changed"'; do \
			echo "== $$p =="; \
			code=0; \
			(cd "$$p" && pnpm exec mutator --since '"$$base"' --runner vitest \
				--exclude "src/testkit/**" --fail-on-survived --threshold-break 100 \
				--reporter text --reporter json \
				--report-dir "/repo/.make-logs/gui-mutants/$$p" \
				$(if $(JOBS),--max-workers $(JOBS))) || code=$$?; \
			[ "$$status" -ne 0 ] || status=$$code; \
		done; \
		exit $$status'

gui\:budget: ## gui/ per-file executable-line budget (scripts/check-gui-line-budget.sh)
	@$(call gate,_gui-budget,gui:budget)

_gui-budget:
	@echo "== gui line budget =="
	@scripts/check-gui-line-budget.sh

gui\:format: ## Apply Biome formatting/lint fixes across gui/ (writes files)
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		pnpm format'

gui\:entry-table: ## Regenerate the table of what each number field writes (gui/designer/src/testkit/entryTable/expected/)
	@echo "== gui entry table =="
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		pnpm --filter @shojiku/designer exec vitest run src/entryTable -u'

gui\:normalize-examples: ## Rewrite examples/*/*/templates.yml at the Designer's canonical CST fixed point (writes files)
	@echo "== normalize examples =="
	@$(PNPM_IN_DOCKER) 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		pnpm --filter @shojiku/designer-core normalize:examples'

gui\:e2e: ## Designer-app browser golden path (Playwright in Docker) — in CI, not in local verify
	@$(call gate,_gui-e2e,gui:e2e)

_gui-e2e:
	@echo "== designer-app e2e (browser golden path) =="
	@sh gui/designer-app/e2e/run-e2e.sh

gui\:shot: ## Screenshot the running `make gui:dev` into .shots/ — LOOK at a chrome change
	@echo "== designer screenshots (Playwright in Docker, against gui-dev) =="
	@sh gui/designer-app/e2e/run-shot.sh

# The self-contained Designer-app image (wasm + Vite build + assembled data +
# nginx) — the same image the gui-e2e golden path tests.
GUI_APP_IMAGE := shojiku-designer-app:$(WORK_TAG)
GUI_SERVE_PORT ?= 8788
GUI_DEV_PORT   ?= 5173

gui\:serve: ## Build the Designer-app image and serve it (http://localhost:8788, Ctrl-C stops)
	@echo "== designer-app image (wasm + build + assemble + nginx) =="
	scripts/docker-build.sh --build-arg PNPM_VERSION=$(PNPM_VERSION) -f gui/designer-app/Dockerfile -t $(GUI_APP_IMAGE) .
	@echo "serving the Designer at http://localhost:$(GUI_SERVE_PORT)/ — Ctrl-C to stop"
	docker run --rm -p $(GUI_SERVE_PORT):80 $(GUI_APP_IMAGE)

gui\:dev: ## Vite dev server (HMR) in Docker for gui/ work (http://localhost:5173, Ctrl-C stops)
	@echo "== designer-app dev server (Vite, HMR) =="
	@test -d engine/wasm/pkg || $(MAKE) _engine-wasm
	docker run --rm -it -p $(GUI_DEV_PORT):5173 \
		-v "$(CURDIR):/repo" -w /repo/gui \
		-v "$(PNPM_VOLUME):/pnpm-store" \
		-e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
		$(NODE_IMAGE) sh -euc 'npm install -g pnpm@$(PNPM_VERSION) >/dev/null 2>&1; \
		pnpm config set store-dir /pnpm-store; \
		pnpm install --frozen-lockfile; \
		pnpm --filter @shojiku/designer-app assemble; \
		pnpm --filter @shojiku/designer-app dev'
