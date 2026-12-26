#!/usr/bin/env python3
"""Checks who can start a publish and what each publishing job can reach.

    scripts/check-publish-workflow.py [<folder of workflows>]

The publishing jobs of publish-packages.yml run only when someone starts them
by hand, and what they upload cannot be taken back. So what has to stay true
of the workflow is checked on every change:

- it starts by hand only;
- every job waits for the approval of the `release` environment, except the
  two that build and check;
- each job has the permissions and the secrets of JOBS below and no others;
- a job with the approval uses only actions pinned by commit SHA, checks out
  without keeping the token, passes `--no-verify` to `cargo publish`, and has
  no `container` and no `services`;
- `publish` and `crates` wait for the job that builds for them, with no status
  function (`always()`, `success()`, …) in their `if`, and no step of a job
  with the approval has one;
- no job and no step has `continue-on-error`.

No other workflow may use the secrets or the environment.

It reads files only, so it cannot see the settings on GitHub: that `release`
requires a reviewer, and that the secrets are stored in it alone.
"""

import dataclasses
import pathlib
import re
import sys

try:
    import yaml
except ImportError:
    sys.exit(
        "check-publish-workflow: PyYAML is required (workflows are YAML).\n"
        "Fix: python3 -m pip install --user pyyaml"
    )

PUBLISH = "publish-packages.yml"


@dataclasses.dataclass(frozen=True)
class Job:
    """What one job of PUBLISH has to have, and all it may have."""

    permissions: dict = dataclasses.field(default_factory=dict)
    secrets: frozenset = frozenset()
    approval: bool = True
    waits_for: str = ""


# secrets.GITHUB_TOKEN is refused like any secret not listed here; a job that
# needs its own token reads github.token.
JOBS = {
    "assemble": Job({"contents": "read", "actions": "read"}, approval=False),
    "publish": Job(
        {"contents": "write", "id-token": "write"},
        frozenset({"CENTRAL_API_TOKEN", "GPG_PRIVATE_KEY", "GPG_PASSPHRASE"}),
        waits_for="assemble",
    ),
    "crates-verify": Job({"contents": "read"}, approval=False),
    "crates": Job({"contents": "read", "id-token": "write"}, waits_for="crates-verify"),
    "php": Job({"contents": "read"}, frozenset({"SPLIT_REPO_TOKEN"})),
}
# A job that is not in the table: approval, no permission, no secret.
UNKNOWN = Job()

PUBLISH_SECRETS = frozenset().union(*(job.secrets for job in JOBS.values()))


# ---- reading a workflow ----------------------------------------------------


def parse(content):
    """The mapping in `content` ({} when it holds something else), or None when
    it is not YAML.

    BaseLoader keeps every scalar as the text in the file, so an empty value is
    "". The default loader turns the key `on` into True and raises a ValueError
    for a date that does not exist.
    """
    try:
        workflow = yaml.load(content, Loader=yaml.BaseLoader)
    except yaml.YAMLError:
        return None
    return workflow if isinstance(workflow, dict) else {}


# ${{ … }}; a `}}` inside a quoted string does not end it.
EXPRESSION = re.compile(r"\$\{\{((?:'[^']*'|(?!\}\})[^'])*)")
QUOTED = re.compile(r"'[^']*'")
# The context `secrets`, with the name when it is read as `secrets.NAME`. Not
# a property (`inputs.secrets`) or the end of a name (`my-secrets`).
SECRETS = re.compile(r"(?<![\w.-])secrets(?:\s*\.\s*([a-z_][\w-]*))?", re.IGNORECASE)
# Any of them in an `if` turns off the success() GitHub adds by itself.
STATUS_FUNCTION = re.compile(r"(always|success|failure|cancelled)\s*\(", re.IGNORECASE)


def expressions(text, is_condition=False):
    """The GitHub expressions in `text`, their quoted strings emptied. An `if:`
    without `${{ }}` is one as a whole."""
    found = EXPRESSION.findall(text)
    if is_condition and not found:
        found = [text]
    return [QUOTED.sub("''", expression) for expression in found]


def expressions_under(node, key=None):
    """Every expression in `node`, at any depth, in keys and in values."""
    if isinstance(node, dict):
        for name, value in node.items():
            yield from expressions(name)
            yield from expressions_under(value, name)
    elif isinstance(node, list):
        for value in node:
            yield from expressions_under(value)
    elif key == "secrets" and node.lower() == "inherit":
        yield "secrets"
    else:
        yield from expressions(node, is_condition=key == "if")


def secrets_read(node):
    """The names of the secrets `node` reads, "" for a read without a name."""
    return {
        name.upper()
        for expression in expressions_under(node)
        for name in SECRETS.findall(expression)
    }


# What is kept (an escaped character, a quoted string), or a comment after
# the white space that is kept.
COMMENT = re.compile(r"""(\\.|'[^']*'|"(?:\\.|[^"\\])*")|(^|\s)#[^\n]*""", re.DOTALL)
# A command ends at one of these. `2>&1` is not an end. A `#` that COMMENT left
# is in a string, where `$( … )` can still make it a comment.
COMMAND_END = re.compile(r"[;|()`\n]|(?<!>)&|\s#")
CARGO_PUBLISH = re.compile(r"cargo\s(?:.*\s)?publish(?![\w-])")
NO_VERIFY = re.compile(r"--no-verify(?![\w-])")


def cargo_publishes(script):
    """The `cargo publish` commands of a shell script. Text that only looks like
    one, as in `echo "cargo publish"`, counts too."""
    script = COMMENT.sub(r"\1\2", script).replace("\\\n", "")
    commands = COMMAND_END.split(script)
    return [command for command in commands if CARGO_PUBLISH.search(command)]


# ---- the rules -------------------------------------------------------------
# Each yields its problems without the name of the file.

MAPPING = (dict, "a mapping")
TEXT = (str, "text")
TOP_KEYS = {"env": MAPPING}
JOB_KEYS = {
    "if": TEXT,
    "env": MAPPING,
    "needs": ((str, list), "a name or a list of names"),
}
STEP_KEYS = {
    "if": TEXT,
    "run": TEXT,
    "uses": TEXT,
    "env": MAPPING,
    "with": MAPPING,
}


def type_problems(where, node, keys):
    for key, (kind, words) in keys.items():
        if key in node and not isinstance(node[key], kind):
            yield f"{where}: `{key}` is not {words}"


def secret_problems(where, node, refused, why=""):
    for name in sorted(secrets_read(node)):
        if not name:
            yield f"{where} reads secrets without naming them; write `secrets.NAME`"
        elif refused(name):
            yield f"{where} reads secrets.{name}{why}"


def trigger_problems(triggers):
    names = [triggers] if isinstance(triggers, str) else list(triggers)
    if names != ["workflow_dispatch"]:
        started_by = ", ".join(map(str, names)) or "nothing"
        yield f"starts on {started_by}, not on workflow_dispatch alone"


def outside_release_problems(where, job):
    """For a job that must not run in the `release` environment."""
    if "environment" not in job:
        return
    environment = job["environment"]
    if isinstance(environment, dict):
        environment = environment.get("name")
    if not isinstance(environment, str):
        yield f"{where} has an `environment` without a name"
    elif "${{" in environment:
        yield f"{where} names its environment by an expression; write the name itself"
    elif environment.strip().lower() == "release":
        yield (
            f"{where} runs in `environment: release`, which only the publishing "
            f"jobs of {PUBLISH} may use"
        )


def permission_problems(where, job, rule):
    if job.get("permissions") != rule.permissions:
        table = ", ".join(
            f"{scope}: {level}" for scope, level in rule.permissions.items()
        )
        why = (
            "; a job this check does not know gets no permission and no secret"
            if rule is UNKNOWN
            else ""
        )
        yield f"{where} must have exactly `permissions: {{{table}}}`{why}"


def status_function_problems(where, node, stopped_by):
    for expression in expressions(str(node.get("if", "")), is_condition=True):
        for name in STATUS_FUNCTION.findall(expression):
            yield (
                f"{where} has {name.lower()}() in its `if`; remove it, a status "
                f"function there replaces the default of stopping when {stopped_by} "
                "fails"
            )


def waiting_problems(where, job, awaited):
    needs = job.get("needs")
    if needs != awaited and not (isinstance(needs, list) and awaited in needs):
        yield f"{where} does not wait for {awaited}; write `needs: {awaited}`"
    yield from status_function_problems(where, job, awaited)


def continue_problems(where, node):
    """For a job or a step."""
    if "continue-on-error" in node:
        yield (
            f"{where} has `continue-on-error`; remove it, a failure has to fail the job"
        )


def image_problems(where, job):
    """For a job with the approval."""
    for key in ("container", "services"):
        if key in job:
            yield (
                f"{where} has `{key}`; remove it, a job with the approval runs on "
                "the runner alone"
            )


PINNED = re.compile(r"[\w.-]+/[\w./-]+@[0-9a-f]{40}")


def action_problems(where, step):
    """For a step of a job with the approval."""
    action = step.get("uses")
    if not isinstance(action, str):
        return
    if not PINNED.fullmatch(action):
        yield f"{where} uses {action}; pin the action by its full commit SHA"
    if action.lower().startswith("actions/checkout@"):
        inputs = step.get("with")
        if not isinstance(inputs, dict) or inputs.get("persist-credentials") != "false":
            yield f"{where} checks out without `persist-credentials: false`"


def cargo_problems(where, step):
    """For a step of a job with the approval."""
    for command in cargo_publishes(str(step.get("run", ""))):
        if not NO_VERIFY.search(command):
            yield f"{where} runs `cargo publish` without `--no-verify`"


def step_problems(where, step, rule):
    yield from type_problems(where, step, STEP_KEYS)
    yield from continue_problems(where, step)
    if rule.approval:
        yield from status_function_problems(where, step, "an earlier step")
        yield from action_problems(where, step)
        yield from cargo_problems(where, step)


def publishing_job_problems(name, job):
    where = f"job {name}"
    rule = JOBS.get(name, UNKNOWN)
    yield from type_problems(where, job, JOB_KEYS)
    if not rule.approval:
        yield from outside_release_problems(where, job)
    elif job.get("environment") != "release":
        yield f"{where} does not run in `environment: release`"
    yield from permission_problems(where, job, rule)
    if rule.waits_for:
        yield from waiting_problems(where, job, rule.waits_for)
    yield from continue_problems(where, job)
    if rule.approval:
        yield from image_problems(where, job)
    steps = job.get("steps")
    if not isinstance(steps, list):
        yield (
            f"{where} has no list of `steps`; a job here runs its own steps, not "
            "a called workflow"
        )
        steps = []
    for number, step in enumerate(steps, 1):
        if isinstance(step, dict):
            yield from step_problems(f"{where} step {number}", step, rule)
        else:
            yield f"{where} step {number} is not a mapping"
    if name == "crates" and not any(
        cargo_publishes(str(step.get("run", "")))
        for step in steps
        if isinstance(step, dict)
    ):
        yield f"{where} has no `cargo publish`, so its `--no-verify` cannot be checked"
    yield from secret_problems(where, job, lambda secret: secret not in rule.secrets)


def publishing_top_problems(top):
    """For everything outside `jobs`."""
    yield from trigger_problems(top.get("on", ""))
    yield from type_problems("the top level", top, TOP_KEYS)
    yield from secret_problems("the top level", top, lambda secret: True)


def other_secret_problems(where, node):
    why = f", which only {PUBLISH} may read"
    yield from secret_problems(where, node, PUBLISH_SECRETS.__contains__, why)


def other_top_problems(top):
    yield from other_secret_problems("the top level", top)


def other_job_problems(name, job):
    where = f"job {name}"
    yield from outside_release_problems(where, job)
    yield from other_secret_problems(where, job)


def workflow_problems(workflow, required, top_problems, job_problems):
    yield from top_problems({k: v for k, v in workflow.items() if k != "jobs"})
    jobs = workflow.get("jobs")
    if not isinstance(jobs, dict):
        yield "`jobs` is not a mapping of job names to jobs"
        return
    for name in required:
        if name not in jobs:
            yield f"job {name} is missing"
    for name, job in jobs.items():
        if isinstance(job, dict):
            yield from job_problems(name, job)
        else:
            yield f"job {name} is not a mapping"


def problems(files):
    """Every broken rule in `files`, a mapping of file name to content."""
    found = []
    if PUBLISH not in files:
        found.append(
            f"{PUBLISH}: not found; the registries know the workflow by this name"
        )
    for file, content in sorted(files.items()):
        workflow = parse(content)
        if workflow is None:
            broken = ["not readable as YAML"]
        elif file == PUBLISH:
            broken = workflow_problems(
                workflow, JOBS, publishing_top_problems, publishing_job_problems
            )
        else:
            broken = workflow_problems(
                workflow, (), other_top_problems, other_job_problems
            )
        found += [f"{file}: {problem}" for problem in broken]
    return found


# ---- files, output and exit code -------------------------------------------


def main(arguments):
    root = pathlib.Path(__file__).resolve().parent.parent
    folder = pathlib.Path(arguments[0] if arguments else root / ".github/workflows")
    files = {
        path.name: path.read_bytes()
        for path in folder.iterdir()
        if path.suffix in (".yml", ".yaml")
    }
    found = problems(files)
    for problem in found:
        print(problem)
    print(f"check-publish-workflow: {len(files)} workflows, {len(found)} problems")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
