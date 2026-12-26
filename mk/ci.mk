# scripts/check-ci-summary.py — the gate over `All gates`, the job of ci.yml
# that the branch rule of `main` can require for the whole CI.
#
# A job missing from its `needs` could fail without stopping a merge, and a
# pull request ci.yml does not start on could never be merged. Nothing else
# fails when either happens, so every change checks the file. The rules are in
# the script.
#
# No Docker, no network, but host python3 with PyYAML, and jq for the shell of
# the job, which is why `make verify` does not run it.
#
# Every target defined here is named `ci:<job>` (public) or `_ci-<job>`
# (private, carrying the recipe). `make make:check` enforces exactly that.

.PHONY: ci\:check _ci-check

ci\:check: ## Fail if a job of ci.yml can fail, or a pull request can miss it, without `All gates` noticing (no Docker)
	@$(call gate,_ci-check,ci:check)

# The tests first: a checker that finds nothing has to fail here rather than
# pass the workflow.
_ci-check:
	@command -v jq >/dev/null 2>&1 || { echo "ci:check: jq is required (the shell of All gates uses it)" >&2; exit 1; }
	@echo "== tests of check-ci-summary.py =="
	@python3 ./scripts/check_ci_summary_test.py
	@echo "== ci.yml =="
	@./scripts/check-ci-summary.py
	@echo "== the shell of All gates =="
	@python3 ./scripts/ci_summary_shell_test.py
