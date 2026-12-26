# scripts/check-publish-workflow.py — the gate over publish-packages.yml, the
# workflow that uploads the packages to their registries.
#
# Its publishing jobs run only when someone starts them by hand, and what they
# upload cannot be taken back, so what has to stay true of them is checked on
# every change: who can start it, which jobs wait for the approval of the
# `release` environment, and which permissions and secrets each job has. The
# rules are in the script.
#
# It reads the workflow files and nothing else: no Docker, no network, but
# host python3 with PyYAML, which is why `make verify` does not run it.
#
# Every target defined here is named `release:<job>` (public) or
# `_release-<job>` (private, carrying the recipe). `make make:check` enforces
# exactly that.

.PHONY: release\:check _release-check

release\:check: ## Fail if the publish workflow lost an approval, or a job has a permission or secret it should not (no Docker)
	@$(call gate,_release-check,release:check)

# The tests first: a checker that finds nothing has to fail here rather than
# pass the workflows.
_release-check:
	@echo "== tests of check-publish-workflow.py =="
	@python3 ./scripts/check_publish_workflow_test.py
	@echo "== the workflows =="
	@./scripts/check-publish-workflow.py
