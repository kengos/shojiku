#!/usr/bin/env python3
"""Property check of scripts/deps-prune.jq over generated package listings.

    scripts/check-deps-prune-props.py [--cases N] [--e2e N] [--seed S] [--dump DIR]

The hand-written cases of scripts/fixtures/deps-prune/ cover only the shapes
their author wrote, so this generates N random listings (seeds 1..N, so a run is
reproducible; --seed S runs only seed S, --dump DIR writes that case's input
files) and checks the decision against properties computed here by a plain
fixed-point reachability, written independently of the jq:

  P1  nothing reachable from a root that is not expired is deleted. A root is
      expired when all its tags are keys (16 hex characters), main_key is not
      among them, and it is more than 30 days old; a root is a version with at
      least one tag that is not a fallback tag (sha256-<64 hex>).
  P2  everything deleted is reachable from an expired root.
  P3  the deleted set is exactly: reachable from the expired roots, minus
      reachable from the roots that are not expired.
  P4  in the output order every root comes before every version that is not
      a root.
  P5  removing the manifest of any one version, or main_key from every tag,
      makes the decision fail and print nothing.

For the first --e2e N seeds (default 50) the listing is also served to
scripts/deps-prune.sh through the emulated gh and curl of
scripts/fixtures/deps-prune-stubs/ in delete mode, and the recorded DELETE calls
must be exactly the versions of P3, each once, roots before the other versions,
with a zero exit status. That covers the collect step (paging, --jq, manifests)
and the delete step on every generated shape, not only on the shapes of the
hand-written cases.

The edges are: a manifest list to each manifest it lists; the subject of an
attestation manifest to the attestation; sha256:<hex> to the version tagged
sha256-<hex>. The listings include indexes with 1 to 3 children, children
shared between indexes, attestations by subject and by fallback tag, untagged
orphans and fallback-tagged orphans, main_key at any position of a tag list,
fallback-form tags at any position of a list of other tags, hand-made tags
(including ones that only look like a key or a fallback tag: `sha256-<hex>.sig`,
a prefix before `sha256-<hex>`, uppercase hex, 15 hex characters), manifests
under the OCI or under the Docker media types (one of the two per listing),
and ages of 29.5 days, 30 days minus and plus one second, 30 days
(not older than 30 days), 30.5 days and far from the limit.

python3 standard library and jq only.
"""
import argparse
import copy
import datetime
import json
import os
import random
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
JQ_FILE = os.path.join(HERE, "deps-prune.jq")
PRUNE_SH = os.path.join(HERE, "deps-prune.sh")
STUBS = os.path.join(HERE, "fixtures", "deps-prune-stubs")
NOW = 1799971200
KEY = re.compile(r"^[0-9a-f]{16}$")
FALLBACK = re.compile(r"^sha256-([0-9a-f]{64})$")
OCI = ("application/vnd.oci.image.manifest.v1+json", "application/vnd.oci.image.index.v1+json")
DOCKER = ("application/vnd.docker.distribution.manifest.v2+json",
          "application/vnd.docker.distribution.manifest.list.v2+json")


def digest(n):
    return "sha256:" + format(n, "x").rjust(64, "0")


def iso(days):
    t = datetime.datetime.fromtimestamp(NOW - int(days * 86400), datetime.timezone.utc)
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def generate(seed):
    """Returns (versions, manifests, main_key) for one seed."""
    r = random.Random(seed)
    keys = ["%016x" % r.getrandbits(64) for _ in range(6)]
    main_key = keys[0]
    # The registry may hold the manifests under the OCI or the Docker media types.
    types = r.choice([OCI, DOCKER])

    def image():
        return {"schemaVersion": 2, "mediaType": types[0], "layers": []}

    ages = [29.5, 30 - 1 / 86400, 30, 30 + 1 / 86400, 30.5, 5, 100, 400]
    versions = {}
    manifests = {}
    next_id = [1]

    def add(tags, age=None):
        n = next_id[0]
        next_id[0] += 1
        age = r.choice(ages) if age is None else age
        versions[n] = {"id": n, "name": digest(n), "created_at": iso(age),
                       "metadata": {"container": {"tags": tags}}}
        return n

    def hand_tags():
        # Tags that look like keys or fallback tags without being them.
        pool = ["sha256-manual", "latest", "v1"] + keys[1:3] + [
            "sha256-%064x.sig" % r.getrandbits(256),
            "v1-sha256-%064x" % r.getrandbits(256),
            ("%016x" % r.getrandbits(64)).upper(),
            "%015x" % r.getrandbits(60)]
        return r.sample(pool, r.randint(1, 2))

    children = []
    for _ in range(r.randint(3, 8)):
        # A child is mostly untagged and sometimes carries a tag of its own.
        tags = [] if r.random() < 0.85 else r.choice([hand_tags(), [r.choice(keys)]])
        n = add(tags)
        manifests[digest(n)] = image()
        children.append(n)
    indexes = []
    for _ in range(r.randint(1, 5)):
        pool = children + indexes[-1:] if r.random() < 0.15 else children
        kids = r.sample(pool, min(len(pool), r.randint(1, 3)))
        roll = r.random()
        if roll < 0.35:
            tags = [r.choice(keys)]
        elif roll < 0.6:
            tags = hand_tags()
        elif roll < 0.8:
            tags = [r.choice(keys), r.choice(["latest", "v1", "sha256-manual"])]
            r.shuffle(tags)
        else:
            tags = []
        if tags and r.random() < 0.3:
            # A fallback-form tag next to the version's other tags, at any position: the
            # version is a child of the version it names and also a root.
            tags.insert(r.randint(0, len(tags)), "sha256-" + format(r.randint(1, next_id[0]), "x").rjust(64, "0"))
        n = add(tags)
        manifests[digest(n)] = {"schemaVersion": 2, "mediaType": types[1],
                                "manifests": [{"digest": digest(k)} for k in kids]}
        indexes.append(n)
        # Attestation by subject, and attestation under a fallback tag.
        if r.random() < 0.5:
            a = add([])
            manifests[digest(a)] = dict(image(), subject={"digest": digest(n)})
        if r.random() < 0.4:
            a = add([])
            manifests[digest(a)] = image()
            f = add(["sha256-" + format(n, "x").rjust(64, "0")])
            manifests[digest(f)] = {"schemaVersion": 2, "manifests": [{"digest": digest(a)}]}
    for _ in range(r.randint(0, 3)):
        n = add([])
        manifests[digest(n)] = image()
    if r.random() < 0.4:
        n = add(["sha256-" + format(900000 + r.randint(0, 99), "x").rjust(64, "0")])
        manifests[digest(n)] = image()
    # main_key inserted at a random position of the tag list of one index.
    holder = versions[r.choice(indexes)]
    tags = holder["metadata"]["container"]["tags"]
    tags.insert(r.randint(0, len(tags)), main_key)
    return list(versions.values()), manifests, main_key


def tags_of(v):
    return v["metadata"]["container"]["tags"]


def is_root(v):
    return any(not FALLBACK.match(t) for t in tags_of(v))


def is_expired(v, main_key):
    created = datetime.datetime.strptime(v["created_at"], "%Y-%m-%dT%H:%M:%SZ")
    created = created.replace(tzinfo=datetime.timezone.utc).timestamp()
    tags = tags_of(v)
    return (is_root(v) and all(KEY.match(t) for t in tags) and main_key not in tags
            and created < NOW - 30 * 86400)


def reachable(start, edges):
    seen = set(start)
    changed = True
    while changed:
        changed = False
        for parent, child in edges:
            if parent in seen and child not in seen:
                seen.add(child)
                changed = True
    return seen


def expected_sets(versions, manifests, main_key):
    edges = []
    for v in versions:
        d = v["name"]
        m = manifests[d]
        for c in m.get("manifests", []):
            edges.append((d, c["digest"]))
        if "subject" in m:
            edges.append((m["subject"]["digest"], d))
        for t in tags_of(v):
            f = FALLBACK.match(t)
            if f:
                edges.append(("sha256:" + f.group(1), d))
    expired = [v["name"] for v in versions if is_expired(v, main_key)]
    kept = [v["name"] for v in versions if is_root(v) and not is_expired(v, main_key)]
    return reachable(expired, edges), reachable(kept, edges)


def run_jq(versions, manifests, main_key, work):
    paths = {}
    for name, value in (("versions", versions), ("manifests", manifests)):
        paths[name] = os.path.join(work, name + ".json")
        with open(paths[name], "w") as f:
            json.dump(value, f)
    p = subprocess.run(
        ["jq", "-n", "-c", "--slurpfile", "versions", paths["versions"], "--slurpfile", "manifests",
         paths["manifests"], "--arg", "main_key", main_key, "--argjson", "now", str(NOW), "-f", JQ_FILE],
        capture_output=True, text=True)
    return p.returncode, p.stdout


def check(seed, work):
    versions, manifests, main_key = generate(seed)
    by_name = {v["name"]: v for v in versions}
    problems = []
    status, out = run_jq(versions, manifests, main_key, work)
    if status != 0:
        return ["the decision failed on complete input: " + out], versions, manifests, main_key
    doomed = json.loads(out)
    names = [d["name"] for d in doomed]
    reach_expired, reach_kept = expected_sets(versions, manifests, main_key)
    if set(names) & reach_kept:
        problems.append("P1 deleted a version reachable from a root that is not expired: "
                        + str(sorted(by_name[n]["id"] for n in set(names) & reach_kept)))
    if not set(names) <= reach_expired:
        problems.append("P2 deleted a version no expired root reaches")
    if set(names) != reach_expired - reach_kept or len(names) != len(set(names)):
        problems.append("P3 the deleted set is not (expired reach) - (kept reach): got "
                        + str(sorted(by_name[n]["id"] for n in names)) + ", expected "
                        + str(sorted(by_name[n]["id"] for n in reach_expired - reach_kept)))
    flags = [is_root(by_name[n]) for n in names]
    if flags != sorted(flags, reverse=True):
        problems.append("P4 a version that is not a root comes before a root")
    # P5: an incomplete input fails with no output.
    broken = []
    victim = random.Random(seed).choice(list(manifests))
    m2 = {k: v for k, v in manifests.items() if k != victim}
    broken.append(("without the manifest of " + victim[-6:], versions, m2, main_key))
    v2 = copy.deepcopy(versions)
    for v in v2:
        tags_of(v)[:] = [t for t in tags_of(v) if t != main_key]
    broken.append(("without main_key in any tag", v2, manifests, main_key))
    for label, vs, ms, mk in broken:
        status, out = run_jq(vs, ms, mk, work)
        if status == 0 or out.strip():
            problems.append("P5 an incomplete input (%s) did not fail with empty output" % label)
    return problems, versions, manifests, main_key


def check_end_to_end(seed, work):
    """Runs deps-prune.sh in delete mode over the generated listing."""
    versions, manifests, main_key = generate(seed)
    by_name = {v["name"]: v for v in versions}
    fixture = os.path.join(work, "e2e")
    os.makedirs(fixture, exist_ok=True)
    json.dump(versions, open(os.path.join(fixture, "versions.json"), "w"))
    json.dump(manifests, open(os.path.join(fixture, "manifests.json"), "w"))
    log = os.path.join(work, "e2e.log")
    open(log, "w").close()
    env = dict(os.environ, PATH=STUBS + os.pathsep + os.environ["PATH"], GH_TOKEN="x",
               STUB_FIXTURE=fixture, STUB_LOG=log, DEPS_PRUNE_NOW=str(NOW))
    run = subprocess.run(["bash", PRUNE_SH, "me", "false", main_key], env=env, capture_output=True, text=True)
    deleted = [int(line.rsplit("/", 1)[1]) for line in open(log).read().split()]
    reach_expired, reach_kept = expected_sets(versions, manifests, main_key)
    expected = sorted(by_name[n]["id"] for n in reach_expired - reach_kept)
    problems = []
    if run.returncode != 0:
        problems.append("deps-prune.sh exited with %d: %s" % (run.returncode, run.stderr.strip()))
    if sorted(deleted) != expected or len(deleted) != len(set(deleted)):
        problems.append("DELETE calls %s, expected %s" % (deleted, expected))
    ids_by_root = {v["id"]: is_root(v) for v in versions}
    flags = [ids_by_root.get(i, False) for i in deleted]
    if flags != sorted(flags, reverse=True):
        problems.append("a version that is not a root was deleted before a root: %s" % deleted)
    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cases", type=int, default=300)
    ap.add_argument("--e2e", type=int, default=50)
    ap.add_argument("--seed", type=int)
    ap.add_argument("--dump")
    args = ap.parse_args()
    seeds = [args.seed] if args.seed is not None else range(1, args.cases + 1)
    with tempfile.TemporaryDirectory() as work:
        for seed in seeds:
            problems, versions, manifests, main_key = check(seed, work)
            if args.dump:
                os.makedirs(args.dump, exist_ok=True)
                json.dump(versions, open(os.path.join(args.dump, "versions.json"), "w"), indent=1)
                json.dump(manifests, open(os.path.join(args.dump, "manifests.json"), "w"), indent=1)
                open(os.path.join(args.dump, "main_key"), "w").write(main_key + "\n")
            if problems:
                print("FAIL property check, seed %d (re-run: scripts/check-deps-prune-props.py --seed %d --dump DIR):"
                      % (seed, seed), file=sys.stderr)
                for p in problems:
                    print("  " + p, file=sys.stderr)
                return 1
        for seed in ([args.seed] if args.seed is not None else range(1, args.e2e + 1)):
            problems = check_end_to_end(seed, work)
            if problems:
                print("FAIL end-to-end check, seed %d (re-run: scripts/check-deps-prune-props.py --seed %d --dump DIR):"
                      % (seed, seed), file=sys.stderr)
                for p in problems:
                    print("  " + p, file=sys.stderr)
                return 1
    print("PASS property check: %d generated cases, %d of them end to end through deps-prune.sh"
          % (len(list(seeds)), args.e2e if args.seed is None else 1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
