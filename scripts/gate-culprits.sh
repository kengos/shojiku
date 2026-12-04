#!/usr/bin/env bash
# Pull the file-identifying lines out of a failed gate's log.
#
# A blind `tail -40` shows the END of a run, which is a summary count ("1 failed")
# and a stack of make errors — the lines that NAME the file scroll past above it.
# This extracts the locating lines per tool, so a failure answers "which file?"
# without opening the log.
#
# The log is normalised first: gate output arrives wrapped in ANSI colour and,
# under `pnpm -r`, prefixed with "<package> <script>: ". Matching the raw text
# silently finds nothing (it did, on the first cut of this script) and the caller
# then falls back to the tail — so normalise before matching.
#
# Prints nothing when it recognises nothing; the caller falls back to the tail,
# so an unrecognised tool degrades to the old behaviour rather than hiding output.
set -euo pipefail

LOG="${1:?usage: gate-culprits.sh <logfile>}"
[ -f "$LOG" ] || exit 0

norm=$(sed -E $'s/\x1b\\[[0-9;]*[A-Za-z]//g' "$LOG" | sed -E 's/^[a-z@/._-]+ [a-z:-]+: //')

pick() { printf '%s\n' "$norm" | grep -E "$1" 2>/dev/null | head -"${2:-25}" || true; }

emit() { # <heading> <lines>
	[ -n "$2" ] || return 0
	printf '%s\n' "$1"
	printf '%s\n' "$2" | sed 's/^/  /'
}

# rustc / clippy: "error[E0308]: msg" + the "--> path.rs:12:5" that locates it
emit "rustc/clippy:" "$(pick '^(error|warning)(\[[A-Z0-9]+\])?: |^ *--> ' 30)"

# cargo test: the failures: roster and panic sites
emit "cargo test:" "$(pick '^ *[a-z0-9_:]+ FAILED|panicked at |^---- .* stdout ----')"

# cargo-mutants (engine:mutants): one line per mutant that no test detected or
# whose tests timed out, "MISSED   path.rs:12:5: replace > with >= in f", and
# the line cargo-mutants prints when the tests fail before any rewrite
emit "cargo-mutants:" "$(pick '^(MISSED|TIMEOUT) |^FAILED +Unmutated baseline' 30)"

# vitest: the FAIL banner (file > test name) and the ❯ file:line:col frames
emit "vitest:" "$(pick '(^| )FAIL +[^ ]+\.(test|spec)\.[tj]sx?|^ *❯ [^ ]+:[0-9]+:[0-9]+')"

# biome: "path/file.ts:12:3 lint/rule ━━━"
emit "biome:" "$(pick '^[^ ]+\.(ts|tsx|js|jsx|json|css):[0-9]+:[0-9]+ ')"

# tsc: "src/x.ts(12,3): error TS2345: ..."
emit "tsc:" "$(pick '^[^ ]+\([0-9]+,[0-9]+\): error TS[0-9]+')"

# the line-budget gates print one `line-budget: <file> is …` line per violation
# (`line-budget(gui): …` on the gui side), and the same prefix on their OK line,
# which is excluded. Anchored on the prefix rather than on a word in the message:
# an earlier `exceeds` alternative matched none of the real violation lines and
# instead quoted rustfmt's config warning ("… cannot have a value that exceeds
# `max_width`"), which every fmt run prints, as the failure.
emit "line budget:" "$(pick '^line-budget(\([a-z]+\))?: ([^O]|O[^K])')"

# cargo fmt --check: one `Diff in /repo/<file>:<line>:` header per hunk (the
# path is the container mount).
emit "rustfmt:" "$(pick '^Diff in /')"

# coverage: cargo-llvm-cov prints NO message at all when it trips the
# --fail-under-lines threshold — it just exits non-zero — so there is nothing to
# match on. The `engine:coverage` target appends scripts/coverage-why.sh output to
# log for exactly this reason; lift that block out.
emit "coverage:" "$(pick '^(UNCOVERED|COVERED IN ONE COPY ONLY|NEVER CALLED|NO SINGLE COPY RUNS EVERY LINE|LINE TOTAL SHORT) |^  [a-z].*\.rs(:[0-9]| \()' 30)"

# examples:check: render-examples.sh prints one MISMATCH line per drifted file.
# Without this the failure falls back to the tail, which shows the comparison's
# exit rather than WHICH example drifted.
emit "examples:" "$(pick '^MISMATCH examples/')"

# examples:check, second step: the block-scalar indent check prints one
# `path:line: ...` per offending line. Same reason as above — the tail shows
# only the count, not which template and which line.
emit "text indent:" "$(pick '^(examples|skills)/.*: block scalar ')"

# skills:verify: one `R<nn>  <path>` line per malformed case or grader, with the
# reason on the line under it. The tail shows the total and the make errors; the
# rule id and the path are what say WHICH case and WHICH rule. A `selftest
# FAILED` line matters more than any of them: it means the DETECTOR broke, so
# the case tree is not what the gate is telling you about.
emit "skill evals:" "$(pick '^ *R[0-9]{2} +[^ ]|^skill-eval selftest FAILED' 30)"

# sbom:check: one line per offending path — DRIFT for an inventory that no
# longer describes its lockfile, UNMAPPED/MISSING for a lockfile the map does
# not agree with. Without this the failure falls back to the tail, which shows
# the count and the "run make sbom:generate" hint but never which inventory moved. The
# self-test line matters even more: it means the DETECTOR broke, not the tree.
# (These start uppercase, so the pnpm-prefix stripper in the normalisation
# above — which matches a lowercase `<package> <script>: ` — cannot eat them.)
emit "sbom:" "$(pick '^SBOM (DRIFT|UNMAPPED|MISSING|ORPHAN) |^FAIL sbom self-test|^FAIL: (found no committed lockfile|compared no inventory)')"

# version-check: one DRIFT line per disagreeing coordinate (naming the rule,
# the file and both versions) and one UNDERCOUNT line per rule that has stopped
# matching. The self-test's own FAIL lines matter too — they mean the detector
# broke, which is a different problem from a stale literal.
emit "versions:" "$(pick '^VERSION (DRIFT|UNDERCOUNT) |^FAIL versions|^ *(check-versions:|Bump it,)')"

# wasm: the budget assertion prints the measured sizes and then which of the
# two budgets was crossed. Both lines matter — the sizes are the delta you act
# on, "over budget" alone does not say by how much. NOTE the size line is
# matched WITHOUT its "wasm size: " prefix: the pnpm-prefix stripper in the
# normalisation above reads "wasm size: " as "<package> <script>: " and eats
# it (found by running this against the real log, which is why matchers are
# validated that way and never by reading the regex).
#
# GATED on an actual crossing. `make engine:wasm` prints its size line on every run,
# including a PASSING one, so matching the size alone made any failure ELSEWHERE
# in a compound gate report two numbers comfortably inside their budgets as
# "where it broke" — a reader who trusts the excerpt debugs a size budget that
# is fine (make_issue_quiet_last_step_lags_the_failure; reproduced against the
# committed real log, not against the regex). No crossing, no wasm section.
if printf '%s\n' "$norm" | grep -qE '^(raw|gzip) over budget$'; then
	emit "wasm budget:" "$(pick '^raw=[0-9]+ bytes gzip=|^(raw|gzip) over budget$')"
fi

# trivy (docker:scan): the failing rows are a box-drawing TABLE, and the summary
# line above it carries only a count. The tail cannot show either — trivy first
# prints one progress line per DB download chunk, which fills the last 40 lines
# on its own. Match the rows by their ADVISORY ID rather than by the box
# characters, because the "Report Summary" table a few lines up is drawn with
# the same characters and would otherwise be reported as the culprit; the id
# column is what only a finding row has, and the summary table carries no
# `Total:` line either. Note the delimiter is U+2502, not an ASCII pipe: the
# first cut of this matcher used `|` and found the count and no rows at all.
# Validated against a real failing docker_scan.log, induced by expiring an entry
# in .trivyignore.yaml, and against a PASSING one, which prints no section.
emit "trivy:" "$(pick '^Total: [0-9]+ \(|│ *(CVE|DLA|DSA|DTSA|GHSA|ELSA|ALAS|RHSA|RUSTSEC)-[0-9A-Za-z.-]+ *│' 30)"

# cargo deny: line-level grep cannot work here — warning blocks (duplicate
# crates under multiple-versions="warn") carry the SAME "┌─"/"├ crate vX" line
# shapes as error blocks, and this workspace has dozens of them, so any line
# pattern floods the culprit list with warnings before the one real error.
# Instead, take every line of every error BLOCK: from an "error[" header until
# the next "warning["/"error[" header. That keeps the advisory/ban ID, the
# deny.toml locator, and the dependency tree naming who pulls the crate in.
emit "cargo deny:" "$(printf '%s\n' "$norm" | awk '
	/^(warning|error)\[/ { inerr = ($0 ~ /^error\[/) }
	inerr { print }
' | head -30)"

# scripts/docker-build.sh, in quiet mode, writes the heading "docker build
# failed at step #<N>; its last <L> lines:" after a failed build, then the last
# L lines of step N, each starting with "#<N> ". This block prints the heading
# and the lines directly after it that start with "#<N> " for the same N, and
# stops at the first line that does not, so the lines of other build steps
# after them are not printed. head -31 is the heading plus the 30 lines that
# docker-build.sh writes.
emit "docker build:" "$(printf '%s\n' "$norm" | awk '
	/^docker build failed at step #[0-9]+; its last [0-9]+ lines:$/ {
		n = $0; sub(/^docker build failed at step #/, "", n); sub(/;.*/, "", n)
		on = 1; print; next
	}
	on && index($0, "#" n " ") == 1 { print; next }
	{ on = 0 }
' | head -31)"
