#!/usr/bin/env python3
"""Tests of check-ci-summary.py, run by `make ci:check` before it reads the
real ci.yml, so a checker that stopped finding things fails here.

Each test runs the script on one workflow and compares all it prints and its
exit code. Every expected value is written out here.
"""

import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).with_name("check-ci-summary.py")

GOOD = """\
name: CI
on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
jobs:
  lint:
    name: lint
    steps:
      - run: ./lint.sh
        continue-on-error: true
  wasm:
    steps:
      - run: ./wasm.sh
  gui:
    name: gui ${{ matrix.version }}
    needs: wasm
    steps:
      - run: ./gui.sh
  all-gates:
    name: All gates
    needs: [lint, wasm, gui]
    if: always()
    steps:
      - run: exit 1
"""


def edited(text, old, new):
    """`text` with `old`, which has to occur exactly once, replaced."""
    assert text.count(old) == 1, f"{text.count(old)} times: {old!r}"
    return text.replace(old, new)


def run_on(content, **environment):
    """The exit code, the output and the error output for a ci.yml."""
    with tempfile.TemporaryDirectory() as folder:
        file = pathlib.Path(folder, "ci.yml")
        file.write_bytes(content)
        done = subprocess.run(
            [sys.executable, str(SCRIPT), str(file)],
            capture_output=True,
            encoding="utf-8",
            env=os.environ | environment,
            check=False,
        )
    return done.returncode, done.stdout, done.stderr


class Case(unittest.TestCase):
    maxDiff = None

    def passes(self, *edits):
        """GOOD after `edits` has no problem."""
        self.prints(0, "check-ci-summary: 3 jobs, 0 problems\n", *edits)

    def fails(self, output, *edits):
        self.prints(1, output, *edits)

    def prints(self, code, output, *edits):
        text = GOOD
        for old, new in edits:
            text = edited(text, old, new)
        self.assertEqual(run_on(text.encode("utf-8")), (code, output, ""))


class Reading(Case):
    def test_a_workflow_that_keeps_every_rule(self):
        self.passes()

    def test_problems_of_every_rule_at_once(self):
        self.fails(
            "ci.yml: `pull_request` has `paths-ignore`; a pull request it leaves "
            "out could never merge\n"
            "ci.yml: job wasm has `continue-on-error`; remove it, a failure would "
            "count as success in `All gates`\n"
            "ci.yml: job all-gates does not wait for gui; add it to `needs`\n"
            "ci.yml: job all-gates needs `if: always()`; without it a failed job "
            "makes it skipped, and GitHub counts skipped as passed\n"
            "check-ci-summary: 3 jobs, 4 problems\n",
            ("  pull_request:\n", "  pull_request:\n    paths-ignore: ['**/*.md']\n"),
            ("  wasm:\n", "  wasm:\n    continue-on-error: true\n"),
            ("[lint, wasm, gui]", "[lint, wasm]"),
            ("    if: always()\n", ""),
        )

    def test_a_file_that_is_not_yaml(self):
        for content in (b"jobs: [", b"name: \xff"):
            with self.subTest(content):
                self.assertEqual(
                    run_on(content),
                    (
                        1,
                        (
                            "ci.yml: not readable as YAML\n"
                            "check-ci-summary: 0 jobs, 1 problem\n"
                        ),
                        "",
                    ),
                )

    def test_a_file_that_is_no_workflow(self):
        for content in (b"", b"- a\n", b"on: push\njobs: [lint]\n"):
            with self.subTest(content):
                self.assertEqual(
                    run_on(content),
                    (
                        1,
                        (
                            "ci.yml: does not start on `pull_request`\n"
                            "ci.yml: `jobs` is not a mapping of job names to jobs\n"
                            "check-ci-summary: 0 jobs, 2 problems\n"
                        ),
                        "",
                    ),
                )

    def test_a_job_that_is_not_a_mapping(self):
        self.fails(
            "ci.yml: job extra is not a mapping\n"
            "ci.yml: job all-gates does not wait for extra; add it to `needs`\n"
            "check-ci-summary: 4 jobs, 2 problems\n",
            ("  wasm:\n", "  extra: [continue-on-error]\n  wasm:\n"),
        )

    def test_a_python_without_pyyaml(self):
        with tempfile.TemporaryDirectory() as folder:
            pathlib.Path(folder, "yaml.py").write_text("raise ImportError\n")
            self.assertEqual(
                run_on(GOOD.encode("utf-8"), PYTHONPATH=folder),
                (
                    1,
                    "",
                    (
                        "check-ci-summary: PyYAML is required (workflows are YAML).\n"
                        "Fix: python3 -m pip install --user pyyaml\n"
                    ),
                ),
            )


class Trigger(Case):
    ON = "on:\n  workflow_dispatch:\n  push:\n    branches: [main]\n  pull_request:\n"

    def test_every_way_to_write_it_without_a_filter(self):
        for form in (
            "on: pull_request\n",
            "on: [push, pull_request]\n",
            "'on': {pull_request: {}}\n",
            "on: {pull_request: {types: [opened, synchronize, reopened]}}\n",
            "on: {pull_request: {types: [labeled, reopened, opened, synchronize]}}\n",
        ):
            with self.subTest(form):
                self.passes((self.ON, form))

    def test_no_pull_request(self):
        for form in (
            "",
            "on:\n",
            "on: push\n",
            "on: pull_request_target\n",
            "on: [push, merge_group]\n",
            "on: [{pull_request: {}}]\n",
            "on: {push: {branches: [main]}}\n",
        ):
            with self.subTest(form):
                self.fails(
                    "ci.yml: does not start on `pull_request`\n"
                    "check-ci-summary: 3 jobs, 1 problem\n",
                    (self.ON, form),
                )

    def test_each_filter(self):
        for name in ("paths", "paths-ignore", "branches", "branches-ignore"):
            with self.subTest(name):
                self.fails(
                    f"ci.yml: `pull_request` has `{name}`; a pull request it leaves "
                    "out could never merge\n"
                    "check-ci-summary: 3 jobs, 1 problem\n",
                    ("  pull_request:\n", f"  pull_request:\n    {name}: [a]\n"),
                )

    def test_types_that_leave_out_a_default(self):
        for types, left_out in (
            ("[synchronize, reopened]", "opened"),
            ("[opened, reopened]", "synchronize"),
            ("[opened, synchronize]", "reopened"),
            ("opened", "synchronize, reopened"),
            ("[]", "opened, synchronize, reopened"),
            ("", "opened, synchronize, reopened"),
            ("{opened: x}", "opened, synchronize, reopened"),
        ):
            with self.subTest(types):
                self.fails(
                    f"ci.yml: `pull_request` has `types` without {left_out}; a pull "
                    "request it leaves out could never merge\n"
                    "check-ci-summary: 3 jobs, 1 problem\n",
                    ("  pull_request:\n", f"  pull_request:\n    types: {types}\n"),
                )

    def test_a_pull_request_that_is_not_a_mapping(self):
        for value in ("[opened]", "opened"):
            with self.subTest(value):
                self.fails(
                    "ci.yml: `pull_request` is not a mapping\n"
                    "check-ci-summary: 3 jobs, 1 problem\n",
                    ("  pull_request:\n", f"  pull_request: {value}\n"),
                )


class Summary(Case):
    def test_no_job_has_the_name(self):
        for line in ("", "    name: all gates\n", "    name: [All gates]\n"):
            with self.subTest(line):
                self.fails(
                    "ci.yml: no job is named `All gates`; the rule of main requires "
                    "that name\n"
                    "check-ci-summary: 4 jobs, 1 problem\n",
                    ("    name: All gates\n", line),
                )

    def test_two_jobs_have_the_name(self):
        self.fails(
            "ci.yml: jobs lint, all-gates are all named `All gates`; only one may "
            "have that name\n"
            "check-ci-summary: 2 jobs, 1 problem\n",
            ("    name: lint\n", "    name: All gates\n"),
        )

    def test_jobs_it_does_not_wait_for(self):
        self.fails(
            "ci.yml: job all-gates does not wait for lint; add it to `needs`\n"
            "ci.yml: job all-gates does not wait for gui; add it to `needs`\n"
            "check-ci-summary: 3 jobs, 2 problems\n",
            ("needs: [lint, wasm, gui]", "needs: wasm"),
        )

    def test_needs_that_name_no_job(self):
        for line in (
            "",
            "    needs:\n",
            "    needs: {lint: x}\n",
            "    needs: [[a]]\n",
        ):
            with self.subTest(line):
                self.fails(
                    "ci.yml: job all-gates does not wait for lint; add it to `needs`\n"
                    "ci.yml: job all-gates does not wait for wasm; add it to `needs`\n"
                    "ci.yml: job all-gates does not wait for gui; add it to `needs`\n"
                    "check-ci-summary: 3 jobs, 3 problems\n",
                    ("    needs: [lint, wasm, gui]\n", line),
                )

    def test_a_name_that_is_only_part_of_another(self):
        self.fails(
            "ci.yml: job all-gates does not wait for gui; add it to `needs`\n"
            "check-ci-summary: 3 jobs, 1 problem\n",
            ("[lint, wasm, gui]", "[lint, wasm, gui-e2e]"),
        )

    def test_one_job_to_wait_for_written_as_text(self):
        workflow = (
            b"on: pull_request\n"
            b"jobs:\n"
            b"  lint: {}\n"
            b"  all-gates: {name: All gates, needs: lint, if: always()}\n"
        )
        self.assertEqual(
            run_on(workflow), (0, "check-ci-summary: 1 job, 0 problems\n", "")
        )

    def test_every_way_to_write_always(self):
        for condition in (
            "${{ always() }}",
            "${{always()}}",
            "' always() '",
        ):
            with self.subTest(condition):
                self.passes(("if: always()", f"if: {condition}"))

    def test_other_conditions(self):
        for line in (
            "",
            "    if:\n",
            "    if: success()\n",
            "    if: ${{ !cancelled() }}\n",
            "    if: always() && github.ref != 'refs/heads/main'\n",
            "    if: ${{ always() }} && false\n",
            "    if: [always()]\n",
        ):
            with self.subTest(line):
                self.fails(
                    "ci.yml: job all-gates needs `if: always()`; without it a failed "
                    "job makes it skipped, and GitHub counts skipped as passed\n"
                    "check-ci-summary: 3 jobs, 1 problem\n",
                    ("    if: always()\n", line),
                )


class ContinueOnError(Case):
    def test_on_any_job(self):
        for name in ("lint", "wasm", "gui", "all-gates"):
            for value in ("true", "false", "${{ matrix.version == 1 }}"):
                with self.subTest(name=name, value=value):
                    self.fails(
                        f"ci.yml: job {name} has `continue-on-error`; remove it, a "
                        "failure would count as success in `All gates`\n"
                        "check-ci-summary: 3 jobs, 1 problem\n",
                        (
                            f"  {name}:\n",
                            f"  {name}:\n    continue-on-error: {value}\n",
                        ),
                    )


if __name__ == "__main__":
    unittest.main()
