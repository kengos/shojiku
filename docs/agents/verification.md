# Verification — how correctness is established here

**Read this before claiming anything works.** It is the rulebook behind
one user rule: *a correctness claim comes from a `make` target, and you
do not invent an equivalent.*

The allowlist of commands is the top of the [Makefile](../../Makefile) —
`head -30 Makefile` prints it, and `make help` lists every target in
full. This file says why that list is the whole permitted surface, where
its edge is, and what to do when the command you want is missing.

## The rule

**Only the operations in that list establish correctness.** Concretely:

- "the tests pass", "lint is clean", "coverage holds", "this is ready" —
  each must name the make target that said so, and its `PASS` line.
- No hand-built equivalent, however tempting the speed. Not
  `docker run … cargo test -p <crate>`, not
  `pnpm exec vitest run <file>`. The targets carry the repo-root mount,
  the pinned image, the gate lock, the log path and the exit-code
  discipline; an incantation re-derives four of those from memory each
  time, and mount drift is the single biggest documented time-sink in
  this repo.
- **Never wrap a gate.** Not in a pipe (`make gui:verify | tail -40` reports
  *tail's* status, so it exits 0 over a failed gate), not in a redirect
  plus `; echo $?` (same trap, suffix form — the exit code you read is
  `echo`'s), not in `make -n` (make EXECUTES recipe lines containing
  `$(MAKE)`, so a "dry run" takes the gate lock and can kill a gate
  already running in the tree). Each of these has reported a RED gate as
  green here; the second and third did so within one hour of each other.
- The targets already give you what wrapping was for: one PASS/FAIL
  line, the full log at `.make-logs/<target>.log`, and every failure at
  the fixed path `.make-logs/last-error.log`.

## The edge: reading is not checking

Inspection is unrestricted and needs no target — grep the tree, read a
vendored dependency's source out of the cargo volume, decode the bytes
of a rendered PDF, drive the running app in a browser. This is not a
loophole to be minimised: probing `krilla` and `xmp-writer` that way is
what found an XMP injection hole that no gate would ever have flagged,
because the code was *correct* and the third-party contract was the
surprise.

What separates the two is the CLAIM. Inspection produces a hypothesis;
a make target produces a verdict. **Convert what you learn into a test,
then run the target, then say it works.**

## When the command you need does not exist

**Ask, then add a target — do not type a one-off.** A missing scope is a
gap in the grid, and filling it is cheap:

- it stays honest, because CI runs the same targets;
- everyone after you gets the same command;
- and the alternative — a private incantation that lives in one
  session's memory — is exactly what this rule exists to stop.

Both narrowing flags came from this route, after a cycle in which the
gap got filled with hand-typed `docker run`s instead:

- `make gui:test F=<file pattern>` — coverage dropped, since one file
  cannot meet a workspace threshold;
- `make engine:test P=<crate> F=<name filter>` — ~30 s against a crate
  where the workspace run is ~4 min. It prints
  `capi cdylib link SKIPPED (narrowed run)` so the narrowed result can
  never be mistaken for the full one.

Both say the same thing about their own limits: a narrowed run proves
nothing about what it skipped, so the plain target is what you run
before claiming the tests pass.

## CI is the merge bar; `make verify` is the offline fallback

**User decision: the routine pre-PR step is no longer a local full run.**
CI is a strict SUPERSET of `make verify` — every prerequisite of that
target has a CI job running the same `make` target in the same pinned
container, and CI additionally runs `site:build`, the SDK version matrix
(local runs one version per language) and the `proof:<lang>` install
checks. A green CI therefore says everything a green local mirror would
and more, in parallel minutes instead of ~20 serial ones.

What stays local is the `<scope>:<job>` grid, **coverage included**:
`engine:budget` / `engine:lint` / `engine:test` while iterating,
`engine:verify` / `gui:verify` / `engine:coverage` before pushing. Coverage earns its
place because it is the one gate whose failure demands NEW TESTS rather
than a fix — discovering that through a push-and-wait loop is the
expensive way to learn it.

`engine:mutants` is local-only and is not part of `verify` or CI. It runs
cargo-mutants over the `engine/` changes since the merge base with
`origin/main`, uncommitted edits included (`MUTANTS_BASE=<ref>` changes the
comparison). Its PASS means that every
mutant cargo-mutants generated from the changed lines and could compile made
a test fail. It is NOT evidence that the code is correct, and it has gaps: a
changed line cargo-mutants has no rewrite for is not checked, a mutant that
does not compile is not checked, an empty diff passes, and each mutant is
tested with the tests of its own crate only, so a line that only another
crate's tests check is reported as missed. CI does not run it, so a green CI
says nothing about it. Run it before committing a change to engine code. On
a FAIL, `.make-logs/mutants.out/missed.txt` lists the mutants no test
detected and `timeout.txt` the mutants whose tests timed out; when the tests
fail before any rewrite, both files are empty.

`gui:mutants` is the gui/ counterpart, also local-only and outside `verify`
and CI. It runs @mizchi/mutator with `--since` over the changes under each
Designer package's `src/` since the same merge base (`MUTANTS_BASE=<ref>`),
uncommitted edits and untracked files included, and skips a package with no
such change. Its PASS means that the mutation score of the changed lines is
100%: every mutant mutator ran made a test fail or time out, and no mutant
of a changed line is left without a test that runs it. gui:mutants has the
same kind of gaps as engine:mutants, and differs from it in how it counts a
timeout; the comment above `GUI_MUTANTS_IMAGE` in `mk/gui.mk` lists both.
Run it before committing a change to gui/ code. On a FAIL the log lists
every undetected mutant with its file, line and rewrite, and
`.make-logs/gui-mutants/<package>/mutation.json` holds the full report. A
survivor you judge equivalent stays a FAIL, and the judgement goes in the PR
description. Do not run `mutator accept`: it writes
`gui/<package>/mutator.accepted.json`, and every later run then treats the
accepted mutant as ignored.

Reach for the full `make verify` only when CI is not available to you:
working offline, or changing a gate's own recipe and wanting the answer
before it reaches CI. It is still correct, just no longer routine.

Note the trigger: CI fires on `pull_request`, so opening the PR is what
starts it — pushing a feature branch alone runs nothing. Every pull request
runs every job, a documentation-only one included.

`All gates` is the last job of `ci.yml` and the one check for the branch rule
of `main` to require: it fails unless every other job succeeded, and a skipped
or cancelled job did not. `make ci:check` (CI job `versions`) reads `ci.yml` and
fails when that job does not wait for every other one, does not always run or
loses its name, when `pull_request` has a filter, and when a job has
`continue-on-error`. `make verify` does not run it, because it needs host
python3 with PyYAML, and jq. Its PASS says nothing about the rule itself, which is in
the settings on GitHub.

## A green workspace build is not a publishable crate

Every engine gate except one compiles each crate where it sits in the
checkout. A path that climbs out of a crate's root — an `include_str!`
reaching the repo-root `examples/` — resolves there, so every one of
those gates stays green over a crate that crates.io cannot build: the
tarball `cargo package` makes holds only what is under the package root.
`engine/mcp` is `publish = false` for exactly that reason (its manifest
says why).

`make engine:package` is the gate for it (CI job `package`). It runs
`cargo publish --workspace --dry-run`, which packages every published
member and builds each one from its extracted tarball, resolving the
sibling crates to their own fresh tarballs rather than to whatever is on
crates.io. The release workflow runs the same command before it publishes
the crates (`publish-packages.yml`, job `crates-verify`); the gate runs on
every pull request, so the break shows up in the change that causes it.
Two differences: the gate runs on the pinned toolchain rather than the
runner's stable Rust, and it passes `--allow-dirty`, because a gate is
normally run before committing.

A `cargo package -p` loop is NOT a substitute: one crate at a time, a
sibling dependency resolves to the version already published, so the
loop goes red on a symbol the unreleased sibling just gained and says
nothing true about the release.

The siblings are rebuilt from a local registry at the unchanged workspace
version, and cargo reuses both a registry crate's extracted source and its
earlier build without comparing them with the tarball's files. Either
reuse makes the gate compile a crate that uses a new sibling API against
the sibling's earlier source, and the gate fails. So the gate runs with its
own CARGO_HOME inside engine/target (locally a target volume leased to one
gate run; on CI the directory actions/cache saves), deletes the local
registry's extracted source, index and cache from that CARGO_HOME, and
cleans every workspace crate's build output before the dry run (the comment above `engine:package` in `mk/engine.mk` says why both
the extraction reset and the build clean are needed).

## A published artifact is proven from the registry

Every gate above checks something built from this tree. What a user
installs is the registry's copy, so the `proof:published:<x>` targets
(`mk/proof.mk`) fetch that copy, with nothing local staged, and render
through it. They need the network and a version that is already
published, so `make verify` does not run them, and neither does any
`ci.yml` job: a pull request that bumps the version would go red over a
release that has not happened yet. Each one asks about ONE version,
this tree's `[workspace.package]` unless `SHOJIKU_VERSION` names
another, never the registry's "latest".

`make proof:published:image` is the container image's arm. It resolves
the tag in ghcr and Docker Hub, requires the same index digest in both
(Docker Hub is mirrored from ghcr's digests, so the same bytes are the
contract) and both architectures in it, then runs that digest from each
registry: its user, its version, the default render, a sign-and-verify
round trip and an MCP handshake, all with no network. It is also the
one published proof with a CI home: `publish-image.yml`'s `proof` job
runs it right after the push, on both architectures, pinned to the
digest it just assembled, and checks Docker Hub only when the run
pushed there (its secret is set). The tags are public by then, so a red
proof reports a broken image rather than withholding it. The SDK
packages have no such job yet, so they are run by hand once the
registries hold the version.

## The publish workflow is checked as a file, not by running it

The publishing jobs of `publish-packages.yml` run only when someone starts
them by hand, and what they upload cannot be taken back. `make release:check`
(CI job `versions`) reads the workflow files on every change to them instead:

- the workflow starts by hand only, and which jobs wait for the approval of
  the `release` environment;
- the permissions and the secrets of each job;
- in the jobs with the approval: actions pinned by commit SHA, no checkout
  that keeps its token, `--no-verify` on `cargo publish`, no `container`, no
  `services`, and no status function (`always()`, `success()`, …) in the `if`
  of a step;
- `publish` and `crates` wait for the job that builds for them, with no status
  function in their `if`, and no job or step has `continue-on-error`;
- no other workflow uses the secrets or the environment.

The rules and the table of jobs are in `scripts/check-publish-workflow.py`.
`make verify` does not run it, because it needs host python3 with PyYAML.

Its PASS says that the files keep those rules. It does not say that a publish
works, and it cannot see:

- **the settings on GitHub**: that `release` requires a reviewer, and that the
  secrets are stored only there. GitHub creates a missing environment without
  any protection, so look at the settings page before a release;
- **which step of a job reads a secret**: it checks per job;
- **what a script or an action of a publishing job does**, beyond the rules
  above on pinning, on checkouts and on `cargo publish`;
- **the tools of the image workflows** (`publish-image.yml` and the others).

## Code scanning is the one check outside the make grid

`.github/workflows/codeql.yml` runs CodeQL over the workflows, and only
the workflows (language `actions`). It is the one CI analysis that is
not a `make` target, and cannot be: the analysis runs on GitHub, its
queries come from the action's bundle rather than from this tree, and
its result is an upload to code scanning rather than an exit code. So
there is no local command that reproduces it, and none should be
invented.

What it says is narrow. A finding is about a workflow file: an untrusted
`${{ }}` expression expanded into a `run:` script, a privileged trigger
checking out a pull request's code, cache or artifact poisoning, a job
left on the default token permissions (no `permissions:` on it or on its
workflow). It says nothing about the engine, the GUI or the SDKs, so it
is never the evidence for a correctness claim about them; those come
from the grid above. Analysing only the
workflows is a scoping decision, not a claim that those gates look for
what CodeQL's other languages would.

It runs on a pull request or a `main` push that touches
`.github/workflows/` or `.github/actions/`, and on no schedule: the
queries come from the bundle the SHA-pinned action ships with
(`tools: linked`, rather than the "recommended" bundle GitHub may move
ahead on its own), so they change only when Dependabot bumps that pin,
and that bump is itself a pull request touching the workflow. The workflow's own job fails only when
the analysis breaks; a new alert at the severity threshold set in the
repository settings fails the separate "CodeQL" check code scanning puts
on the pull request, and the alerts themselves are in the Security tab.
It uses advanced setup (the workflow file), so the repository's default
setup must stay off: GitHub refuses the upload while both are on.

## A green run does not expire on every edit

The same reasoning applies to whatever you last ran, `make verify`
included: it is a statement about the tree's **gate-relevant** state.
Re-running a mirror for a change that cannot reach a gate is waste, not
rigor — and it trains you to treat the gate as ceremony.

- Changes no gate reads: Makefile **comments**, `docs/agents/**`, this
  file. Nothing parses them; verify stays valid. One exception worth
  knowing: `make make:check` DOES read EVERY tracked file — Dockerfiles and
  doc comments included — for the make-target names they spell in code, so a
  doc edit that names a command is checkable in seconds. Prove it by grep if you
  are unsure — that is inspection, and it is free.
- Changes that reach exactly one scope: re-run **that** scope
  (`gui:verify`, `engine:test`), not the whole mirror.
- Changes to a gate's own recipe, or to code any gate compiles: the
  mirror is back on the table.

Saying "verify was green before these three comment edits, and no gate
reads comments" is a stronger claim than a second green run, because it
names *why*.

**The inverse has no such defence: a green earned WHILE you were editing
never stood at all.** Everything above is about edits made *after* a run;
a run overlapped by edits is a different animal, because it measured a
tree that no longer exists and never existed as a whole. The gate lock
does not save you — it serializes gates, not editors — so a long run
started before a fix and read after it reports PASS over a mixture of the
two trees, and nothing in the output says so. It is the most expensive
kind of green, because it arrives exactly when you are ready to believe
it. Treat the last edit, not the last command, as the thing a green run
is about: if a file changed after the run began, the run is void, and
saying "it passed" is a claim about no tree at all.

Two habits keep it cheap. Start a long gate only when you have nothing
further to change, and when you do change something mid-run, say so out
loud in the record rather than letting the PASS line stand for the new
tree.

## Where this is written down

| Home | Holds |
| --- | --- |
| top of [Makefile](../../Makefile) (`head -30`) | the allowlist itself — the commands |
| `make help` | the full target inventory |
| this file | the rule, its edge, and the missing-command protocol |
| [CLAUDE.md](../../CLAUDE.md) | § The other half of the map — routes here alongside the other rulebooks (architecture, guidelines) |
