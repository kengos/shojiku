#!/usr/bin/env python3
"""Tests of the shell in the job `all-gates` of ci.yml, taken out of the file
and run the way GitHub runs it. `make ci:check` runs them after the check of
the file, so the job is there. Needs bash and jq.
"""

import json
import os
import pathlib
import subprocess
import tempfile
import unittest

from workflow_yaml import parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
CI = parse((ROOT / ".github/workflows/ci.yml").read_bytes())
JOB = CI["jobs"]["all-gates"]
STEPS = JOB["steps"]
# More steps than one fails `test_the_job_and_its_step_have_no_other_keys`.
STEP = STEPS[0]


def run_on(**results):
    """The exit code, the output and the error output for these job results."""
    return run_with(
        json.dumps(
            {
                name.replace("_", "-"): {"result": result, "outputs": {}}
                for name, result in results.items()
            },
            indent=2,
        )
    )


def run_with(needs, path=None):
    done = subprocess.run(
        ["bash", "-e", "-c", STEP["run"]],
        capture_output=True,
        encoding="utf-8",
        env=os.environ | {"NEEDS": needs} | ({"PATH": path} if path else {}),
        check=False,
    )
    return done.returncode, done.stdout, done.stderr


class Shell(unittest.TestCase):
    def test_the_job_and_its_step_have_no_other_keys(self):
        self.assertEqual(len(STEPS), 1, "All gates must have exactly one step")
        self.assertEqual(set(STEP), {"env", "run"})
        self.assertEqual(set(JOB), {"name", "if", "needs", "runs-on", "steps"})

    def test_the_results_come_from_the_environment(self):
        self.assertEqual(STEP["env"], {"NEEDS": "${{ toJSON(needs) }}"})
        self.assertNotIn("${{", STEP["run"])

    def test_every_job_succeeded(self):
        self.assertEqual(
            run_on(wasm="success", gui_e2e="success"),
            (0, "All gates: all 2 jobs succeeded\n", ""),
        )

    def test_a_failure_and_the_jobs_skipped_after_it(self):
        self.assertEqual(
            run_on(lint="success", wasm="failure", gui_e2e="skipped", site="skipped"),
            (
                1,
                (
                    "wasm: failure\n"
                    "gui-e2e: skipped\n"
                    "site: skipped\n"
                    "All gates: 3 of 4 jobs did not succeed\n"
                ),
                "",
            ),
        )

    def test_each_other_result_alone(self):
        for result in ("failure", "cancelled", "skipped"):
            with self.subTest(result):
                self.assertEqual(
                    run_on(lint="success", wasm=result),
                    (
                        1,
                        f"wasm: {result}\nAll gates: 1 of 2 jobs did not succeed\n",
                        "",
                    ),
                )

    def test_the_count_does_not_depend_on_wc(self):
        # The `wc` of macOS pads its number with spaces.
        with tempfile.TemporaryDirectory() as directory:
            fake = pathlib.Path(directory, "wc")
            fake.write_text("#!/bin/sh\necho '       9'\n")
            fake.chmod(0o755)
            code, output, _ = run_with(
                json.dumps({"wasm": {"result": "failure"}}),
                path=f"{directory}{os.pathsep}{os.environ['PATH']}",
            )
        self.assertEqual(
            (code, output),
            (1, "wasm: failure\nAll gates: 1 of 1 jobs did not succeed\n"),
        )

    def test_results_that_are_not_json(self):
        code, output, _ = run_with("not json")
        self.assertNotEqual(code, 0)
        self.assertEqual(output, "")

    def test_no_results_at_all(self):
        code, output, _ = run_with("")
        self.assertNotEqual(code, 0)
        self.assertEqual(output, "")


if __name__ == "__main__":
    unittest.main()
