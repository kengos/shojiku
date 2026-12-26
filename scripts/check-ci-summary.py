#!/usr/bin/env python3
"""Checks that the job `All gates` of ci.yml covers every other job.

    scripts/check-ci-summary.py [<workflow file>]

The branch rule of `main` can require one check for the whole CI only while
that check appears on every pull request and fails when any job did not
succeed. So:

- the workflow starts on `pull_request`, with no filter and with every
  default type;
- exactly one job is named `All gates`, it waits for every other job, and it
  runs with `if: always()`;
- no job has `continue-on-error`.

It reads the file only, so it cannot see the rule itself, which is in the
settings on GitHub, or a check of the same name in another workflow.
"""

import pathlib
import sys

from workflow_yaml import parse

SUMMARY = "All gates"
# What `pull_request` starts on without `types`.
DEFAULT_TYPES = ("opened", "synchronize", "reopened")
LEFT_OUT = "a pull request it leaves out could never merge"


# ---- the rules -------------------------------------------------------------
# Each yields its problems without the name of the file.


def as_list(value):
    """A key that takes one name or a list of names, as a list ([] for anything
    else)."""
    if isinstance(value, str):
        return [value]
    return value if isinstance(value, list) else []


def trigger_problems(triggers):
    if isinstance(triggers, dict):
        options = triggers.get("pull_request")
    else:
        options = "" if "pull_request" in as_list(triggers) else None
    if options is None:
        yield "does not start on `pull_request`"
    options = options or {}
    if not isinstance(options, dict):
        yield "`pull_request` is not a mapping"
        return
    for key in options:
        if key != "types":
            yield f"`pull_request` has `{key}`; {LEFT_OUT}"
    types = as_list(options.get("types", list(DEFAULT_TYPES)))
    missing = [name for name in DEFAULT_TYPES if name not in types]
    if missing:
        yield f"`pull_request` has `types` without {', '.join(missing)}; {LEFT_OUT}"


def job_problems(name, job):
    if not isinstance(job, dict):
        yield f"job {name} is not a mapping"
    elif "continue-on-error" in job:
        yield (
            f"job {name} has `continue-on-error`; remove it, a failure would count "
            f"as success in `{SUMMARY}`"
        )


def is_always(condition):
    """Whether it is always() alone, with or without `${{ }}`."""
    return "".join(str(condition).split()) in ("always()", "${{always()}}")


def summary_problems(name, job, others):
    awaited = as_list(job.get("needs"))
    for other in others:
        if other not in awaited:
            yield f"job {name} does not wait for {other}; add it to `needs`"
    if not is_always(job.get("if")):
        yield (
            f"job {name} needs `if: always()`; without it a failed job makes it "
            "skipped, and GitHub counts skipped as passed"
        )


def jobs_problems(jobs, summaries, others):
    for name, job in jobs.items():
        yield from job_problems(name, job)
    if not summaries:
        yield f"no job is named `{SUMMARY}`; the rule of main requires that name"
    elif len(summaries) > 1:
        yield (
            f"jobs {', '.join(summaries)} are all named `{SUMMARY}`; only one may "
            "have that name"
        )
    else:
        yield from summary_problems(summaries[0], jobs[summaries[0]], others)


def check(content):
    """How many jobs `All gates` has to wait for, and every broken rule."""
    workflow = parse(content)
    if workflow is None:
        return 0, ["not readable as YAML"]
    found = list(trigger_problems(workflow.get("on")))
    jobs = workflow.get("jobs")
    if not isinstance(jobs, dict):
        return 0, [*found, "`jobs` is not a mapping of job names to jobs"]
    summaries = [
        name
        for name, job in jobs.items()
        if isinstance(job, dict) and job.get("name") == SUMMARY
    ]
    others = [name for name in jobs if name not in summaries]
    return len(others), [*found, *jobs_problems(jobs, summaries, others)]


# ---- the file, output and exit code ----------------------------------------


def counted(number, noun):
    return f"{number} {noun}" if number == 1 else f"{number} {noun}s"


def main(arguments):
    root = pathlib.Path(__file__).resolve().parent.parent
    file = pathlib.Path(
        arguments[0] if arguments else root / ".github/workflows/ci.yml"
    )
    jobs, found = check(file.read_bytes())
    for problem in found:
        print(f"{file.name}: {problem}")
    print(f"check-ci-summary: {counted(jobs, 'job')}, {counted(len(found), 'problem')}")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
