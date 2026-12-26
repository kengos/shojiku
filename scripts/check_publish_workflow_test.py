#!/usr/bin/env python3
"""Tests of check-publish-workflow.py, run by `make release:check` before it
reads the real workflows, so a checker that stopped finding things fails here.

`Script` runs the script on a folder and compares all it prints and its exit
code. The other classes give the function `problems` one broken workflow at a
time and compare the whole list. Every expected value is written out here.
"""

import importlib.util
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).with_name("check-publish-workflow.py")

_SPEC = importlib.util.spec_from_file_location("check_publish_workflow", SCRIPT)
checker = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(checker)

GOOD = """\
name: Publish packages
on:
  workflow_dispatch:
    inputs: {}
jobs:
  assemble:
    if: contains(inputs.registries, 'ruby')
    permissions:
      contents: read
      actions: read
    steps:
      - uses: actions/checkout@v7
      - run: scripts/release/assemble.sh
  publish:
    needs: assemble
    environment: release
    env:
      DRY_RUN: ${{ inputs.dry_run }}
    permissions:
      contents: write
      id-token: write
    steps:
      - uses: actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef350131 # v7.0.0
        with:
          path: dist
      - if: github.repository_owner == 'kengos'
        env:
          HAS_KEY: ${{ secrets.CENTRAL_API_TOKEN != '' }}
          GPG_PRIVATE_KEY: ${{ secrets.GPG_PRIVATE_KEY }}
          GPG_PASSPHRASE: ${{ secrets.GPG_PASSPHRASE }}
        run: echo "the word secrets.SPLIT_REPO_TOKEN in a script is only text"
  crates-verify:
    permissions:
      contents: read
    steps:
      - run: cargo publish --workspace --dry-run --locked
  crates:
    needs: [crates-verify]
    if: github.ref == 'refs/heads/main'
    environment: release
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - run: |
          # NOT `cargo publish --workspace`: it cannot resume.
          names=$(cargo metadata | jq '.packages[] | select(.publish != [])')
          out=$(cargo publish -p "$c" --locked --no-verify 2>&1) && echo "$out"
  php:
    environment: release
    permissions:
      contents: read
    steps:
      - env:
          KEY: ${{ secrets.SPLIT_REPO_TOKEN }}
        run: git push
"""

IMAGE = """\
on: push
jobs:
  image:
    environment: docker-hub
    steps:
      - uses: docker/login-action@v4
        with:
          password: ${{ secrets.GITHUB_TOKEN }}
      - run: login
        env:
          TOKEN: ${{ secrets.DOCKERHUB_TOKEN }}
"""


def edited(text, old, new):
    """`text` with `old`, which has to occur exactly once, replaced."""
    assert text.count(old) == 1, f"{text.count(old)} times: {old!r}"
    return text.replace(old, new)


def without_job(name):
    """GOOD without one job."""
    head, rest = GOOD.split(f"  {name}:\n")
    lines = rest.splitlines(keepends=True)
    end = next(
        (i for i, line in enumerate(lines) if not line.startswith("    ")), len(lines)
    )
    return head + "".join(lines[end:])


class Script(unittest.TestCase):
    """The script itself, on a folder."""

    maxDiff = None

    def run_on(self, files, **environment):
        with tempfile.TemporaryDirectory() as folder:
            for name, content in files.items():
                pathlib.Path(folder, name).write_bytes(content.encode("utf-8"))
            done = subprocess.run(
                [sys.executable, str(SCRIPT), folder],
                capture_output=True,
                encoding="utf-8",
                env=os.environ | environment,
                check=False,
            )
        return done.returncode, done.stdout, done.stderr

    def test_workflows_that_keep_every_rule(self):
        self.assertEqual(
            self.run_on({"publish-packages.yml": GOOD, "image.yaml": IMAGE}),
            (0, "check-publish-workflow: 2 workflows, 0 problems\n", ""),
        )

    def test_only_workflow_files_are_read(self):
        self.assertEqual(
            self.run_on({"publish-packages.yml": GOOD, "notes.md": "{"}),
            (0, "check-publish-workflow: 1 workflows, 0 problems\n", ""),
        )

    def test_one_broken_rule(self):
        broken = edited(GOOD, "  php:\n    environment: release\n", "  php:\n")
        self.assertEqual(
            self.run_on({"publish-packages.yml": broken}),
            (
                1,
                (
                    "publish-packages.yml: job php does not run in `environment: release`\n"
                    "check-publish-workflow: 1 workflows, 1 problems\n"
                ),
                "",
            ),
        )

    def test_problems_of_several_files(self):
        broken = without_job("crates")
        broken = edited(broken, "  php:\n    environment: release\n", "  php:\n")
        broken = edited(
            broken, "secrets.SPLIT_REPO_TOKEN }}", "secrets.GPG_PASSPHRASE }}"
        )
        self.assertEqual(
            self.run_on({"publish-packages.yml": broken, "image.yml": "a: ["}),
            (
                1,
                (
                    "image.yml: not readable as YAML\n"
                    "publish-packages.yml: job crates is missing\n"
                    "publish-packages.yml: job php does not run in `environment: release`\n"
                    "publish-packages.yml: job php reads secrets.GPG_PASSPHRASE\n"
                    "check-publish-workflow: 2 workflows, 4 problems\n"
                ),
                "",
            ),
        )

    def test_the_publish_workflow_is_not_there(self):
        self.assertEqual(
            self.run_on({"publish.yml": IMAGE}),
            (
                1,
                (
                    "publish-packages.yml: not found; the registries know the workflow "
                    "by this name\n"
                    "check-publish-workflow: 1 workflows, 1 problems\n"
                ),
                "",
            ),
        )

    def test_a_folder_without_workflows(self):
        self.assertEqual(
            self.run_on({}),
            (
                1,
                (
                    "publish-packages.yml: not found; the registries know the workflow "
                    "by this name\n"
                    "check-publish-workflow: 0 workflows, 1 problems\n"
                ),
                "",
            ),
        )

    def test_the_publish_workflow_is_not_yaml(self):
        self.assertEqual(
            self.run_on({"publish-packages.yml": "jobs: [", "image.yml": IMAGE}),
            (
                1,
                (
                    "publish-packages.yml: not readable as YAML\n"
                    "check-publish-workflow: 2 workflows, 1 problems\n"
                ),
                "",
            ),
        )

    def test_each_job_missing(self):
        for name in ("assemble", "publish", "crates-verify", "crates", "php"):
            with self.subTest(name):
                self.assertEqual(
                    self.run_on({"publish-packages.yml": without_job(name)}),
                    (
                        1,
                        (
                            f"publish-packages.yml: job {name} is missing\n"
                            "check-publish-workflow: 1 workflows, 1 problems\n"
                        ),
                        "",
                    ),
                )

    def test_a_python_without_pyyaml(self):
        with tempfile.TemporaryDirectory() as folder:
            pathlib.Path(folder, "yaml.py").write_text("raise ImportError\n")
            self.assertEqual(
                self.run_on({"publish-packages.yml": GOOD}, PYTHONPATH=folder),
                (
                    1,
                    "",
                    (
                        "check-publish-workflow: PyYAML is required (workflows are YAML).\n"
                        "Fix: python3 -m pip install --user pyyaml\n"
                    ),
                ),
            )

    def test_jobs_of_the_wrong_shape(self):
        self.assertEqual(
            self.run_on(
                {
                    "publish-packages.yml": "on: workflow_dispatch\njobs: [publish]\n",
                    "image.yml": "on: push\njobs: image\n",
                }
            ),
            (
                1,
                (
                    "image.yml: `jobs` is not a mapping of job names to jobs\n"
                    "publish-packages.yml: `jobs` is not a mapping of job names to jobs\n"
                    "check-publish-workflow: 2 workflows, 2 problems\n"
                ),
                "",
            ),
        )


class Rules(unittest.TestCase):
    """What the two kinds of rule tests share: one edit, the whole list."""

    maxDiff = None

    def publish(self, *edits):
        """The problems of the publish workflow after `edits`, each checked to
        name its file, without that name."""
        text = GOOD
        for old, new in edits:
            text = edited(text, old, new)
        return self.found({"publish-packages.yml": text}, "publish-packages.yml: ")

    def image(self, *edits):
        """The same for another workflow beside a good publish workflow."""
        text = IMAGE
        for old, new in edits:
            text = edited(text, old, new)
        files = {"publish-packages.yml": GOOD, "image.yml": text}
        return self.found(files, "image.yml: ")

    def found(self, files, prefix):
        problems = checker.problems(files)
        for problem in problems:
            self.assertTrue(problem.startswith(prefix), problem)
        return [problem.removeprefix(prefix) for problem in problems]


class Reading(Rules):
    """Files and jobs that do not have the shape of a workflow."""

    def test_bytes_that_are_not_utf_8(self):
        self.assertEqual(
            self.found(
                {"publish-packages.yml": b"name: \xff"}, "publish-packages.yml: "
            ),
            ["not readable as YAML"],
        )

    def test_a_date_that_does_not_exist_is_only_text(self):
        self.assertEqual(self.publish(("Publish packages", "2026-99-99")), [])

    def test_a_workflow_that_is_empty_or_a_list(self):
        for text in ("", "- a\n"):
            with self.subTest(text):
                self.assertEqual(
                    self.found(
                        {"publish-packages.yml": text}, "publish-packages.yml: "
                    ),
                    [
                        "starts on nothing, not on workflow_dispatch alone",
                        "`jobs` is not a mapping of job names to jobs",
                    ],
                )

    def test_a_job_that_is_not_a_mapping(self):
        added = "  extra: [a]\n  php:\n"
        self.assertEqual(
            self.publish(("  php:\n", added)), ["job extra is not a mapping"]
        )
        self.assertEqual(
            self.image(("  image:\n", "  extra:\n  image:\n")),
            ["job extra is not a mapping"],
        )

    def test_steps_that_are_not_a_list(self):
        self.assertEqual(
            self.publish(
                ("  crates-verify:\n", "  crates-verify:\n    x: y\n"),
                (
                    "    steps:\n      - run: cargo publish --workspace --dry-run --locked\n",
                    "    steps: cargo\n",
                ),
            ),
            [
                "job crates-verify has no list of `steps`; a job here runs its own steps, not a called workflow"
            ],
        )

    def test_a_step_that_is_not_a_mapping(self):
        self.assertEqual(
            self.publish(
                ("      - run: scripts/release/assemble.sh\n", "      - build\n")
            ),
            ["job assemble step 2 is not a mapping"],
        )
        head, rest = GOOD.split("      - run: |\n")
        text = head + "      - build\n" + rest[rest.index("  php:\n") :]
        self.assertEqual(
            self.found({"publish-packages.yml": text}, "publish-packages.yml: "),
            [
                "job crates step 2 is not a mapping",
                "job crates has no `cargo publish`, so its `--no-verify` cannot be checked",
            ],
        )

    def test_keys_of_a_step_with_the_wrong_type(self):
        self.assertEqual(
            self.publish(
                (
                    "        run: git push\n",
                    "        run: [git, push]\n      - uses: {a: b}\n        with: x\n        env: [x]\n        if: [always()]\n",
                )
            ),
            [
                "job php step 1: `run` is not text",
                "job php step 2: `if` is not text",
                "job php step 2: `uses` is not text",
                "job php step 2: `env` is not a mapping",
                "job php step 2: `with` is not a mapping",
            ],
        )

    def test_keys_of_a_job_with_the_wrong_type(self):
        self.assertEqual(
            self.publish(
                (
                    "  php:\n",
                    "  php:\n    if: [always()]\n    env: A=1\n    needs: {assemble: x}\n",
                )
            ),
            [
                "job php: `if` is not text",
                "job php: `env` is not a mapping",
                "job php: `needs` is not a name or a list of names",
            ],
        )

    def test_a_condition_with_the_wrong_type_in_a_job_that_waits(self):
        for name, before in (
            ("publish", "    needs: assemble\n"),
            ("crates", "    if: github.ref == 'refs/heads/main'\n"),
        ):
            with self.subTest(name):
                after = "    needs: assemble\n" if name == "publish" else ""
                self.assertEqual(
                    self.publish((before, after + "    if: [always()]\n")),
                    [f"job {name}: `if` is not text"],
                )

    def test_the_shared_env_with_the_wrong_type(self):
        self.assertEqual(
            self.publish(("jobs:\n", "env: [a]\njobs:\n")),
            ["the top level: `env` is not a mapping"],
        )


class Trigger(Rules):
    DISPATCH = "on:\n  workflow_dispatch:\n    inputs: {}\n"

    def test_every_way_to_write_it(self):
        for form in (
            "on: workflow_dispatch\n",
            "on: [workflow_dispatch]\n",
            "'on': {workflow_dispatch: }\n",
        ):
            with self.subTest(form):
                self.assertEqual(self.publish((self.DISPATCH, form)), [])

    def test_other_triggers(self):
        for form, names in (
            ("on: push\n", "push"),
            ("on: [workflow_dispatch, push]\n", "workflow_dispatch, push"),
            ("on: {push: {}, workflow_dispatch: {}}\n", "push, workflow_dispatch"),
            ("on: {workflow_call: {}}\n", "workflow_call"),
            ("on:\n", "nothing"),
            ("", "nothing"),
        ):
            with self.subTest(form):
                self.assertEqual(
                    self.publish((self.DISPATCH, form)),
                    [f"starts on {names}, not on workflow_dispatch alone"],
                )


class Approval(Rules):
    def test_each_publishing_job_without_the_environment(self):
        for name, before in (
            ("publish", "  publish:\n    needs: assemble\n"),
            (
                "crates",
                "    needs: [crates-verify]\n    if: github.ref == 'refs/heads/main'\n",
            ),
            ("php", "  php:\n"),
        ):
            with self.subTest(name):
                self.assertEqual(
                    self.publish((before + "    environment: release\n", before)),
                    [f"job {name} does not run in `environment: release`"],
                )

    def test_only_the_plain_name_is_accepted(self):
        for value in (
            "staging",
            "Release",
            "{name: release}",
            "${{ inputs.environment }}",
            "[release]",
            "",
        ):
            with self.subTest(value):
                self.assertEqual(
                    self.publish(
                        (
                            "  php:\n    environment: release\n",
                            f"  php:\n    environment: {value}\n",
                        )
                    ),
                    ["job php does not run in `environment: release`"],
                )

    def test_the_two_jobs_without_approval_stay_out_of_the_environment(self):
        for name in ("assemble", "crates-verify"):
            with self.subTest(name):
                self.assertEqual(
                    self.publish(
                        (f"  {name}:\n", f"  {name}:\n    environment: release\n")
                    ),
                    [
                        (
                            f"job {name} runs in `environment: release`, which only the "
                            "publishing jobs of publish-packages.yml may use"
                        )
                    ],
                )

    def test_a_job_the_check_does_not_know(self):
        self.assertEqual(
            self.publish(
                (
                    "  php:\n",
                    "  extra:\n    steps:\n      - run: echo ${{ secrets.GPG_PASSPHRASE }}\n  php:\n",
                )
            ),
            [
                "job extra does not run in `environment: release`",
                (
                    "job extra must have exactly `permissions: {}`; a job this check "
                    "does not know gets no permission and no secret"
                ),
                "job extra reads secrets.GPG_PASSPHRASE",
            ],
        )

    def test_a_job_the_check_does_not_know_that_asks_for_nothing(self):
        self.assertEqual(
            self.publish(
                (
                    "  php:\n",
                    (
                        "  extra:\n    environment: release\n    permissions: {}\n"
                        "    steps:\n      - run: echo\n  php:\n"
                    ),
                )
            ),
            [],
        )

    def test_a_job_that_calls_another_workflow(self):
        self.assertEqual(
            self.publish(
                (
                    "  php:\n",
                    (
                        "  extra:\n    uses: ./.github/workflows/image.yml\n    secrets: inherit\n"
                        "    permissions: {}\n  php:\n"
                    ),
                )
            ),
            [
                "job extra does not run in `environment: release`",
                (
                    "job extra has no list of `steps`; a job here runs its own steps, "
                    "not a called workflow"
                ),
                "job extra reads secrets without naming them; write `secrets.NAME`",
            ],
        )


class Permissions(Rules):
    PHP = "  php:\n    environment: release\n    permissions:\n      contents: read\n"

    def test_the_table_of_each_job(self):
        for name, old, new, table in (
            (
                "assemble",
                "      actions: read\n",
                "      actions: write\n",
                "{contents: read, actions: read}",
            ),
            (
                "publish",
                "      contents: write\n",
                "      actions: read\n      contents: write\n",
                "{contents: write, id-token: write}",
            ),
            (
                "crates-verify",
                "  crates-verify:\n    permissions:\n      contents: read\n",
                "  crates-verify:\n    permissions:\n      contents: write\n",
                "{contents: read}",
            ),
            (
                "crates",
                "      contents: read\n      id-token: write\n",
                "      id-token: write\n",
                "{contents: read, id-token: write}",
            ),
        ):
            with self.subTest(name):
                self.assertEqual(
                    self.publish((old, new)),
                    [f"job {name} must have exactly `permissions: {table}`"],
                )

    def test_every_other_way_to_write_them(self):
        php = "  php:\n    environment: release\n"
        for form in (
            "",
            "    permissions:\n",
            "    permissions: write-all\n",
            "    permissions: read-all\n",
            "    permissions: {}\n",
            "    permissions: [contents]\n",
            "    permissions: {contents: read, id-token: write}\n",
        ):
            with self.subTest(form):
                self.assertEqual(
                    self.publish((self.PHP, php + form)),
                    ["job php must have exactly `permissions: {contents: read}`"],
                )


class Secrets(Rules):
    READ = "${{ secrets.SPLIT_REPO_TOKEN }}"

    def test_a_secret_the_job_does_not_have(self):
        for old, new, problem in (
            (
                self.READ,
                "${{ secrets.GPG_PASSPHRASE }}",
                "job php reads secrets.GPG_PASSPHRASE",
            ),
            (
                self.READ,
                "${{ secrets.GITHUB_TOKEN }}",
                "job php reads secrets.GITHUB_TOKEN",
            ),
            (
                "secrets.GPG_PASSPHRASE }}",
                "secrets.SPLIT_REPO_TOKEN }}",
                "job publish reads secrets.SPLIT_REPO_TOKEN",
            ),
            (
                "      - uses: actions/checkout@v7\n",
                "      - uses: actions/checkout@v7\n        env: {A: '${{ secrets.GPG_PASSPHRASE }}'}\n",
                "job assemble reads secrets.GPG_PASSPHRASE",
            ),
            (
                "--dry-run --locked\n",
                "--dry-run --locked ${{ secrets.SPLIT_REPO_TOKEN }}\n",
                "job crates-verify reads secrets.SPLIT_REPO_TOKEN",
            ),
            (
                "github.ref == 'refs/heads/main'",
                "secrets.CENTRAL_API_TOKEN != ''",
                "job crates reads secrets.CENTRAL_API_TOKEN",
            ),
        ):
            with self.subTest(problem):
                self.assertEqual(self.publish((old, new)), [problem])

    def test_every_secret_of_a_job_is_reported_once(self):
        self.assertEqual(
            self.publish(
                (
                    self.READ,
                    "${{ secrets.B }}${{ secrets.A }}${{ secrets.b }}${{ secrets.E }}${{ secrets.D }}${{ secrets.C }}${{ secrets }}",
                )
            ),
            [
                "job php reads secrets without naming them; write `secrets.NAME`",
                "job php reads secrets.A",
                "job php reads secrets.B",
                "job php reads secrets.C",
                "job php reads secrets.D",
                "job php reads secrets.E",
            ],
        )

    def test_other_spellings_of_a_name(self):
        for expression in (
            "Secrets.gpg_passphrase",
            "secrets . GPG_PASSPHRASE",
            "secrets\n            .GPG_PASSPHRASE",
            "format('}}', secrets.GPG_PASSPHRASE)",
            "format('it''s }}', secrets.GPG_PASSPHRASE)",
            "github.token || secrets.GPG_PASSPHRASE",
        ):
            with self.subTest(expression):
                block = f"|\n            ${{{{ {expression} }}}}"
                self.assertEqual(
                    self.publish((self.READ, block)),
                    ["job php reads secrets.GPG_PASSPHRASE"],
                )

    def test_reads_that_name_no_secret(self):
        for expression in (
            "secrets",
            "secrets.*",
            "secrets['SPLIT_REPO_TOKEN']",
            "secrets[inputs.name]",
            "toJSON(secrets)",
            "fromJSON(toJSON(SECRETS)).SPLIT_REPO_TOKEN",
        ):
            with self.subTest(expression):
                self.assertEqual(
                    self.publish((self.READ, f"${{{{ {expression} }}}}")),
                    ["job php reads secrets without naming them; write `secrets.NAME`"],
                )

    def test_the_word_that_is_not_the_context(self):
        for expression in (
            "inputs.secrets",
            "needs.my-secrets.result",
            "needs.mysecrets.result",
            "format('secrets.GPG_PASSPHRASE')",
        ):
            with self.subTest(expression):
                self.assertEqual(
                    self.publish((self.READ, f"${{{{ {expression} }}}}")), []
                )

    def test_conditions_with_and_without_braces(self):
        for condition, problems in (
            ("secrets.GPG_PASSPHRASE != ''", ["job php reads secrets.GPG_PASSPHRASE"]),
            (
                "don't ${{ secrets.GPG_PASSPHRASE }} isn't",
                ["job php reads secrets.GPG_PASSPHRASE"],
            ),
            ("inputs.a == 'secrets.GPG_PASSPHRASE'", []),
        ):
            with self.subTest(condition):
                self.assertEqual(
                    self.publish(
                        ("        run: git push\n", f"        if: {condition}\n")
                    ),
                    problems,
                )

    def test_a_read_in_the_name_of_a_key(self):
        self.assertEqual(
            self.publish(("          KEY: ", "          ${{ secrets.X }}: ")),
            ["job php reads secrets.X"],
        )

    def test_secrets_outside_the_jobs(self):
        self.assertEqual(
            self.publish(
                (
                    "jobs:\n",
                    "env: {A: '${{ secrets.SPLIT_REPO_TOKEN }}', B: '${{ toJSON(secrets) }}'}\njobs:\n",
                )
            ),
            [
                "the top level reads secrets without naming them; write `secrets.NAME`",
                "the top level reads secrets.SPLIT_REPO_TOKEN",
            ],
        )


class Actions(Rules):
    CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"

    def test_an_action_without_its_commit(self):
        for action in (
            "actions/download-artifact@v7",
            "actions/download-artifact",
            "actions/download-artifact@37930b1",
            "actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef3501310",
            "./.github/actions/engine-cache",
            "docker://alpine:3",
        ):
            with self.subTest(action):
                self.assertEqual(
                    self.publish(
                        (
                            "actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef350131",
                            action,
                        )
                    ),
                    [
                        f"job publish step 1 uses {action}; pin the action by its full commit SHA"
                    ],
                )

    def test_an_action_in_a_folder_of_its_repository(self):
        self.assertEqual(
            self.publish(
                (
                    "actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef350131",
                    "github/codeql-action/init@536ab0cf61cdc964bbc218ac93b5274e7c297b2c",
                )
            ),
            [],
        )

    def test_a_checkout_that_keeps_its_token(self):
        problem = "job crates step 1 checks out without `persist-credentials: false`"
        block = "        with:\n          persist-credentials: false\n"
        for new in (
            "",
            "        with: {}\n",
            "        with: {persist-credentials: true}\n",
            "        with: {persist-credentials: '${{ inputs.dry_run }}'}\n",
        ):
            with self.subTest(new):
                self.assertEqual(self.publish((block, new)), [problem])
        self.assertEqual(
            self.publish((block, ""), (self.CHECKOUT, "A" + self.CHECKOUT[1:])),
            [problem],
        )

    def test_a_checkout_with_the_wrong_type_of_inputs(self):
        self.assertEqual(
            self.publish(
                (
                    "        with:\n          persist-credentials: false\n",
                    "        with: x\n",
                )
            ),
            [
                "job crates step 1: `with` is not a mapping",
                "job crates step 1 checks out without `persist-credentials: false`",
            ],
        )


class CargoPublish(Rules):
    COMMAND = 'out=$(cargo publish -p "$c" --locked --no-verify 2>&1) && echo "$out"'
    BUILDS = "job crates step 2 runs `cargo publish` without `--no-verify`"

    def crates(self, script):
        indented = script.replace("\n", "\n          ")
        return self.publish((self.COMMAND, indented))

    def test_scripts_that_build_nothing(self):
        for script in (
            "cargo publish --no-verify",
            "cargo publish \\\n  --locked \\\n  --no-verify",
            "  # cargo publish\ncargo publish --no-verify",
            "cargo publish -p a --no-verify; cargo publish -p b --no-verify",
            "cargo publish -p a 2>&1 --no-verify",
            "cargo publish --no-verify\ncargo package | tee publish",
            "cargo publish --no-verify\ncargo run --bin pre-publish",
            "cargo publish --no-verify\ncargo run --bin publish-check",
            "cargo publish -p ${name#x} --no-verify",
            "cargo publish --no-verify\ncargo --version # the cargo publish loop needs 1.90",
            "cargo publish --no-verify\necho a\t# it isn't a cargo publish\necho 'b'",
            'cargo publish --no-verify\necho \\" # cargo publish "',
            "cargo publish --no-verify\necho 'a\\' # cargo publish '",
            "cargo publish --no-verify # it's\n# it's\n# cargo publish",
        ):
            with self.subTest(script):
                self.assertEqual(self.crates(script), [])

    def test_scripts_that_build(self):
        for script in (
            "cargo publish",
            "cargo publish --dry-run",
            "cargo  +stable  --locked publish",
            "cargo \\\n  publish",
            "cargo publish --no-verify-too",
            "cargo publish # --no-verify",
            "cargo publish \\\n  # --no-verify",
            "cargo publish; echo --no-verify",
            "cargo publish && echo --no-verify",
            "cargo publish || echo --no-verify",
            "cargo publish & echo --no-verify",
            "(cargo publish) --no-verify",
            "echo `cargo publish` --no-verify",
            "echo --no-verify $(cargo publish)",
            "cargo pub\\\nlish",
            "cargo publish\necho --no-verify",
            "# a comment \\\ncargo publish",
            "cargo publish --no-verify; cargo publish",
            "echo a # a comment \\\ncargo publish",
            "echo a # it's\ncargo publish # it's",
            "echo 'a # b'; cargo publish",
            'echo "a # b"; cargo publish',
            'echo "\\" # b"; cargo publish',
            "echo 'a\nb # c'; cargo publish",
            'echo "a\nb # c"; cargo publish',
            "cargo publish \\\\ # a\necho --no-verify",
            "echo a#b; cargo publish",
            "echo \\ #b; cargo publish",
            "echo a\\\n#b; cargo publish",
            'out="$(cargo publish # --no-verify\n)"',
        ):
            with self.subTest(script):
                self.assertEqual(self.crates(script), [self.BUILDS])

    def test_every_job_that_runs_in_the_environment(self):
        self.assertEqual(
            self.publish(("run: git push", "run: cargo publish --locked")),
            ["job php step 1 runs `cargo publish` without `--no-verify`"],
        )

    def test_crates_does_not_run_it(self):
        for script in (
            "make crates",
            "# cargo publish --no-verify",
            '../x.sh "$c" # cargo publish --no-verify',
        ):
            with self.subTest(script):
                self.assertEqual(
                    self.crates(script),
                    [
                        "job crates has no `cargo publish`, so its `--no-verify` cannot be checked"
                    ],
                )


class Waiting(Rules):
    def test_a_job_that_does_not_wait(self):
        for form in (
            "",
            "    needs: crates-verify\n",
            "    needs: [crates-verify, php]\n",
            "    needs: [assemble-more]\n",
            "    needs: assemble-more\n",
        ):
            with self.subTest(form):
                self.assertEqual(
                    self.publish(("    needs: assemble\n", form)),
                    ["job publish does not wait for assemble; write `needs: assemble`"],
                )
        self.assertEqual(
            self.publish(("    needs: [crates-verify]\n", "")),
            [
                "job crates does not wait for crates-verify; write `needs: crates-verify`"
            ],
        )

    def test_a_job_that_waits_for_more(self):
        self.assertEqual(
            self.publish(("needs: assemble\n", "needs: [php, assemble]\n")), []
        )

    def test_needs_of_the_wrong_type(self):
        self.assertEqual(
            self.publish(("needs: assemble\n", "needs: {assemble: x}\n")),
            [
                "job publish: `needs` is not a name or a list of names",
                "job publish does not wait for assemble; write `needs: assemble`",
            ],
        )

    def test_a_status_function_in_a_job_that_waits(self):
        for condition, name in (
            ("always()", "always"),
            ("${{ !cancelled() }}", "cancelled"),
            ("inputs.force || FAILURE ()", "failure"),
            ("success()", "success"),
            ("(success() || inputs.force)", "success"),
            ("!success()", "success"),
        ):
            with self.subTest(condition):
                form = f'    needs: assemble\n    if: "{condition}"\n'
                self.assertEqual(
                    self.publish(("    needs: assemble\n", form)),
                    [
                        f"job publish has {name}() in its `if`; remove it, a status function there replaces the default of stopping when assemble fails"
                    ],
                )
        self.assertEqual(
            self.publish(
                ("if: github.ref == 'refs/heads/main'", "if: always() && !failure()")
            ),
            [
                "job crates has always() in its `if`; remove it, a status function there replaces the default of stopping when crates-verify fails",
                "job crates has failure() in its `if`; remove it, a status function there replaces the default of stopping when crates-verify fails",
            ],
        )

    def test_conditions_that_are_no_problem(self):
        for condition in ("inputs.a == 'always()'", "inputs.always"):
            with self.subTest(condition):
                self.assertEqual(
                    self.publish(("github.ref == 'refs/heads/main'", condition)), []
                )
        # `php` waits for no job.
        self.assertEqual(self.publish(("  php:\n", "  php:\n    if: always()\n")), [])

    def test_a_failure_that_would_not_count(self):
        for name in ("assemble", "publish", "crates-verify", "crates", "php"):
            for value in ("true", "false", "${{ inputs.dry_run }}"):
                with self.subTest(name, value=value):
                    line = f"    continue-on-error: {value}\n"
                    self.assertEqual(
                        self.publish((f"  {name}:\n", f"  {name}:\n{line}")),
                        [
                            f"job {name} has `continue-on-error`; remove it, a failure has to fail the job"
                        ],
                    )
        for before, where in (
            ("assemble.sh\n", "job assemble step 2"),
            ('is only text"\n', "job publish step 2"),
            ("--dry-run --locked\n", "job crates-verify step 1"),
            ("run: git push\n", "job php step 1"),
        ):
            with self.subTest(where):
                self.assertEqual(
                    self.publish(
                        (before, before + "        continue-on-error: true\n")
                    ),
                    [
                        f"{where} has `continue-on-error`; remove it, a failure has to fail the job"
                    ],
                )


class PublishingJobs(Rules):
    """What a job with the approval may not have."""

    def test_an_image(self):
        for name in ("publish", "crates", "php"):
            for key, value in (
                ("container", "alpine:3"),
                ("container", "{image: 'alpine:3'}"),
                ("container", ""),
                ("services", "{db: {image: 'postgres:18'}}"),
                ("services", ""),
            ):
                with self.subTest(name, key=key, value=value):
                    self.assertEqual(
                        self.publish(
                            (f"  {name}:\n", f"  {name}:\n    {key}: {value}\n")
                        ),
                        [
                            f"job {name} has `{key}`; remove it, a job with the approval runs on the runner alone"
                        ],
                    )

    def test_an_image_in_a_job_without_the_approval(self):
        line = "    container: alpine:3\n    services: {}\n"
        self.assertEqual(self.publish(("  assemble:\n", "  assemble:\n" + line)), [])

    def test_a_status_function_in_a_step(self):
        for condition, name in (
            ("always()", "always"),
            ("${{ !Cancelled () }}", "cancelled"),
            ("failure()", "failure"),
            ("success() || inputs.force", "success"),
        ):
            with self.subTest(condition):
                self.assertEqual(
                    self.publish(
                        (
                            "run: git push\n",
                            f'run: git push\n        if: "{condition}"\n',
                        )
                    ),
                    [
                        f"job php step 1 has {name}() in its `if`; remove it, a status function there replaces the default of stopping when an earlier step fails"
                    ],
                )
        self.assertEqual(
            self.publish(
                ("if: github.repository_owner == 'kengos'", "if: always()"),
            ),
            [
                "job publish step 2 has always() in its `if`; remove it, a status function there replaces the default of stopping when an earlier step fails"
            ],
        )

    def test_step_conditions_that_are_no_problem(self):
        self.assertEqual(
            self.publish(
                (
                    "run: git push\n",
                    "run: git push\n        if: inputs.a == 'always()'\n",
                )
            ),
            [],
        )
        # `assemble` publishes nothing.
        self.assertEqual(
            self.publish(("assemble.sh\n", "assemble.sh\n        if: always()\n")),
            [],
        )


class OtherWorkflows(Rules):
    def test_each_publishing_secret(self):
        for written, name in (
            ("CENTRAL_API_TOKEN", "CENTRAL_API_TOKEN"),
            ("GPG_PRIVATE_KEY", "GPG_PRIVATE_KEY"),
            ("gpg_passphrase", "GPG_PASSPHRASE"),
            ("Split_Repo_Token", "SPLIT_REPO_TOKEN"),
        ):
            with self.subTest(written):
                self.assertEqual(
                    self.image(("DOCKERHUB_TOKEN", written)),
                    [
                        f"job image reads secrets.{name}, which only publish-packages.yml may read"
                    ],
                )

    def test_a_publishing_secret_outside_the_jobs(self):
        self.assertEqual(
            self.image(
                ("jobs:\n", "env: {A: '${{ secrets.GPG_PASSPHRASE }}'}\njobs:\n")
            ),
            [
                "the top level reads secrets.GPG_PASSPHRASE, which only publish-packages.yml may read"
            ],
        )

    def test_secrets_handed_on_together(self):
        problem = "job image reads secrets without naming them; write `secrets.NAME`"
        self.assertEqual(
            self.image(("secrets.DOCKERHUB_TOKEN", "toJSON(secrets)")), [problem]
        )
        self.assertEqual(
            self.image(("    steps:\n", "    secrets: Inherit\n    steps:\n")),
            [problem],
        )

    def test_secrets_a_called_workflow_declares(self):
        self.assertEqual(
            self.image(
                (
                    "on: push\n",
                    "on: {workflow_call: {secrets: {DOCKERHUB_TOKEN: {required: true}}}}\n",
                )
            ),
            [],
        )

    def test_the_words_secrets_and_inherit_elsewhere(self):
        self.assertEqual(
            self.image(
                ("run: login", "run: inherit"),
                ("          password:", "          secrets: none\n          password:"),
            ),
            [],
        )

    def test_the_release_environment(self):
        for value in ("release", "RELEASE", "{name: Release}", "' release '"):
            with self.subTest(value):
                self.assertEqual(
                    self.image(("environment: docker-hub", f"environment: {value}")),
                    [
                        (
                            "job image runs in `environment: release`, which only the "
                            "publishing jobs of publish-packages.yml may use"
                        )
                    ],
                )

    def test_an_environment_chosen_by_an_expression(self):
        for value in ("${{ inputs.where }}", "{name: 'x${{ inputs.where }}'}"):
            with self.subTest(value):
                self.assertEqual(
                    self.image(("environment: docker-hub", f"environment: {value}")),
                    [
                        "job image names its environment by an expression; write the name itself"
                    ],
                )

    def test_an_environment_of_the_wrong_type(self):
        for value in ("[release]", "{url: x}", "{name: [release]}"):
            with self.subTest(value):
                self.assertEqual(
                    self.image(("environment: docker-hub", f"environment: {value}")),
                    ["job image has an `environment` without a name"],
                )

    def test_environments_that_are_no_problem(self):
        for line in ("    environment: {name: staging}\n", ""):
            with self.subTest(line):
                self.assertEqual(
                    self.image(("    environment: docker-hub\n", line)), []
                )


if __name__ == "__main__":
    unittest.main()
