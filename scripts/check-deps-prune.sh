#!/bin/sh
# Self-test for scripts/deps-prune.jq, the decision of which deps image
# versions to delete, and for scripts/deps-prune.sh, which collects its input
# and deletes what it decides.
#
#   scripts/check-deps-prune.sh
#
# Each directory under scripts/fixtures/deps-prune/ is one case:
#   versions.json   the packages API list
#   manifests.json  the manifest of every version, by digest
#   main_key        the key of the current main
#   now             the time of the decision, in epoch seconds (a fixed value, so
#                   the ages in the fixtures do not move)
#   expected        the ids of the versions to delete, in deletion order, as a
#                   JSON array such as [20,11,12]; or the word `error` when the
#                   decision must fail and print nothing
# A decision that deletes a version it should keep removes an image someone
# pulls, so the expected lists are written out by hand and compared whole.
#
# The second part, the property check (scripts/check-deps-prune-props.py),
# generates 300 random listings and checks the decision against properties
# computed independently of the jq, and runs 50 of them end to end through
# deps-prune.sh; it needs python3.
#
# The third part runs scripts/deps-prune.sh end to end against emulations of
# `gh` and `curl` (scripts/fixtures/deps-prune-stubs/) placed first on PATH. The
# emulations parse the arguments as the real commands do (gh: the API path,
# --paginate, --jq applied by jq to each page; curl: the Authorization header,
# the Accept header against the media type of the manifest, the status code),
# serve a fixture and append each package version DELETE to a
# log, so every case checks the exact DELETE calls and the exit status:
#   - every fixture of scripts/fixtures/deps-prune/ is run in delete mode and
#     must make exactly the DELETE calls of its `expected` list, in that order
#     (or exit non-zero with no DELETE, for the fixtures that expect `error`);
#   - a dry run deletes nothing;
#   - a failure while collecting (manifest answered 404, curl failing, a version
#     list that fails after printing the first versions, the owner type
#     unknown) or while deleting stops with a non-zero status and no further
#     DELETE.
#
# POSIX sh and bash; jq and python3.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cases=$root/scripts/fixtures/deps-prune
jq_file=$root/scripts/deps-prune.jq

command -v jq >/dev/null 2>&1 || {
    echo "check-deps-prune: jq is required" >&2
    exit 1
}

failed=0
count=0
for dir in "$cases"/*/; do
    name=$(basename "$dir")
    count=$((count + 1))
    expected=$(cat "$dir/expected")
    set +e
    out=$(jq -n -c --slurpfile versions "$dir/versions.json" --slurpfile manifests "$dir/manifests.json" \
        --arg main_key "$(cat "$dir/main_key")" --argjson now "$(cat "$dir/now")" \
        -f "$jq_file" 2>/dev/null)
    status=$?
    set -e
    if [ "$expected" = error ]; then
        if [ "$status" -ne 0 ] && [ -z "$out" ]; then
            echo "PASS $name (fails, prints nothing)"
        else
            echo "FAIL $name: expected a failure with no output, got status $status and: $out" >&2
            failed=$((failed + 1))
        fi
        continue
    fi
    if [ "$status" -ne 0 ]; then
        echo "FAIL $name: the decision failed (status $status)" >&2
        failed=$((failed + 1))
        continue
    fi
    ids=$(printf '%s' "$out" | jq -c 'map(.id)')
    if [ "$ids" = "$expected" ]; then
        echo "PASS $name $ids"
    else
        echo "FAIL $name: expected $expected, got $ids" >&2
        failed=$((failed + 1))
    fi
done

# ---- generated listings ----------------------------------------------------------

command -v python3 >/dev/null 2>&1 || {
    echo "check-deps-prune: python3 is required" >&2
    exit 1
}
count=$((count + 1))
if python3 "$root/scripts/check-deps-prune-props.py"; then
    :
else
    failed=$((failed + 1))
fi

# ---- deps-prune.sh end to end ------------------------------------------------

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM
# The fixture of the cases below that do not name their own.
fixture=$cases/expired-unit-root-first
stubs=$root/scripts/fixtures/deps-prune-stubs

# e2e <name> <expected status: 0|fail> <expected DELETE paths, one per line> [VAR=value ...]
e2e() {
    name=$1
    want_status=$2
    want_log=$3
    shift 3
    count=$((count + 1))
    : >"$tmp/log"
    set +e
    env PATH="$stubs:$PATH" GH_TOKEN=x STUB_FIXTURE="$fixture" STUB_LOG="$tmp/log" \
        DEPS_PRUNE_NOW=1799971200 "$@" \
        bash "$root/scripts/deps-prune.sh" me "$dry" "$main" >"$tmp/out" 2>&1
    status=$?
    set -e
    got_log=$(cat "$tmp/log")
    ok=1
    if [ "$want_status" = 0 ] && [ "$status" -ne 0 ]; then ok=0; fi
    if [ "$want_status" = fail ] && [ "$status" -eq 0 ]; then ok=0; fi
    [ "$got_log" = "$want_log" ] || ok=0
    if [ "$ok" -eq 1 ]; then
        echo "PASS deps-prune.sh: $name"
    else
        echo "FAIL deps-prune.sh: $name: status $status, expected ${want_status}; DELETE calls:" >&2
        echo "$got_log" >&2
        echo "expected:" >&2
        echo "$want_log" >&2
        failed=$((failed + 1))
    fi
}

all_deletes=$(printf '%s\n' \
    /users/me/packages/container/shojiku-deps/versions/20 \
    /users/me/packages/container/shojiku-deps/versions/11 \
    /users/me/packages/container/shojiku-deps/versions/12 \
    /users/me/packages/container/shojiku-deps/versions/13 \
    /users/me/packages/container/shojiku-deps/versions/14 \
    /users/me/packages/container/shojiku-deps/versions/15)

# Every fixture, in delete mode: the DELETE calls are the fixture's expected ids.
dry=false
for dir in "$cases"/*/; do
    name=$(basename "$dir")
    main=$(cat "$dir/main_key")
    now=$(cat "$dir/now")
    expected=$(cat "$dir/expected")
    if [ "$expected" = error ]; then
        e2e "fixture $name: no DELETE and a non-zero status" fail "" STUB_FIXTURE="$dir" DEPS_PRUNE_NOW="$now"
    else
        paths=$(printf '%s' "$expected" | jq -r '.[] | "/users/me/packages/container/shojiku-deps/versions/\(.)"')
        e2e "fixture $name: the DELETE calls are $expected" 0 "$paths" STUB_FIXTURE="$dir" DEPS_PRUNE_NOW="$now"
    fi
done

main=1111aaaa1111aaaa
dry=true
e2e "dry run deletes nothing" 0 ""
dry=false
e2e "delete run deletes in the decided order" 0 "$all_deletes"
e2e "an organization owner uses the /orgs/ path" 0 "$(printf '%s\n' "$all_deletes" | sed 's#/users/#/orgs/#')" STUB_OWNER_TYPE=Organization
e2e "an unknown owner type deletes nothing" fail "" STUB_OWNER_TYPE=Bot
e2e "a failed owner type lookup deletes nothing" fail "" STUB_OWNER_FAIL=1
e2e "a manifest that the registry does not know (HTTP 404 with its error body) deletes nothing" fail "" STUB_FIXTURE="$cases/incomplete-manifests"
e2e "a manifest answered with HTTP 404 and a manifest body deletes nothing" fail "" STUB_CURL=404-manifest
e2e "a failing curl deletes nothing" fail "" STUB_CURL=fail
e2e "a version list that fails after printing the first versions deletes nothing" fail "" STUB_LIST_CUT=1
e2e "a failed DELETE of the root stops before its manifests" fail "$(printf '%s\n' "$all_deletes" | sed -n 1p)" STUB_DELETE_FAIL=20
e2e "a failed DELETE in the middle stops there" fail "$(printf '%s\n' "$all_deletes" | sed -n 1,3p)" STUB_DELETE_FAIL=12

e2e "nothing to delete: no DELETE and a zero status" 0 "" DEPS_PRUNE_NOW=1790000000

dry=yes
e2e "a dry-run argument other than true or false deletes nothing" fail ""
dry=false
main=9999aaaa9999aaaa
e2e "a main key that no version carries deletes nothing" fail ""

[ "$count" -gt 0 ] || {
    echo "check-deps-prune: no cases under $cases" >&2
    exit 1
}
if [ "$failed" -ne 0 ]; then
    echo "check-deps-prune: $failed of $count cases failed" >&2
    exit 1
fi
echo "check-deps-prune: $count cases passed"
