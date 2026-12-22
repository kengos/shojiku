#!/usr/bin/env bash
# Deletes the versions of the deps image package (ghcr.io/<owner>/shojiku-deps)
# that the decision in scripts/deps-prune.jq lists.
#
#   scripts/deps-prune.sh <owner> <true|false> <main-key>
#
#   <owner>      the GitHub user or organization that owns the package
#   true|false   dry run: print what would be deleted and delete nothing
#   <main-key>   the key (scripts/deps-key.sh, 16 hex characters) of the
#                current main
#
# Needs `gh` (a token that may delete package versions; GH_TOKEN), curl, jq.
#
# Three steps:
#   1. collect: the list of every package version (packages API) and the
#      manifest of every one of those versions, by digest, from the registry.
#      A registry answer other than HTTP 200 for any digest stops the script
#      (the API lists the digest, so the registry is expected to have it).
#   2. decide: scripts/deps-prune.jq, a pure function of those two files and
#      <main-key>, prints the versions to delete in deletion order.
#   3. delete: one `gh api -X DELETE` per version, in that order.
# Nothing is deleted unless steps 1 and 2 completed without an error. A missing
# version or manifest removes edges from the decision, and a version that a root
# that is not expired points to could then be deleted, so a missing input stops
# the script. A failed DELETE stops the script: the versions after the failed
# one in the deletion order include the manifests the failed version points to,
# and deleting them would leave the failed version's tag pointing to deleted
# manifests.
#
# DEPS_PRUNE_NOW (epoch seconds) replaces the current time, for the self-test
# (scripts/check-deps-prune.sh).
set -euo pipefail

if [ "$#" -ne 3 ]; then
    echo "usage: $0 <owner> <true|false> <main-key>" >&2
    exit 2
fi
owner=$1
dry_run=$2
main_key=$3
case $dry_run in true | false) ;; *)
    echo "deps-prune: dry-run must be true or false, got '$dry_run'" >&2
    exit 2
    ;;
esac
if ! [[ $main_key =~ ^[0-9a-f]{16}$ ]]; then
    echo "deps-prune: '$main_key' is not a key (16 hex characters)" >&2
    exit 2
fi

here=$(cd "$(dirname "$0")" && pwd)
package=shojiku-deps
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# On its own line: a failed owner type lookup must stop the script instead of
# selecting the /users/ path.
owner_type=$(gh api "/users/$owner" --jq .type)
case $owner_type in
Organization) base=/orgs/$owner/packages/container/$package ;;
User) base=/users/$owner/packages/container/$package ;;
*)
    echo "deps-prune: the owner type of $owner is '$owner_type', expected User or Organization" >&2
    exit 1
    ;;
esac

# 1. collect
gh api --paginate "$base/versions?per_page=100" --jq '.[]' | jq -s '.' >"$work/versions.json"
count=$(jq length "$work/versions.json")
echo "deps-prune: $count package versions"

# ghcr.io accepts the base64 of a GitHub token as the bearer token.
bearer=$(printf '%s' "${GH_TOKEN:-${GITHUB_TOKEN:-}}" | base64 | tr -d '\n')
accept='application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json'
: >"$work/manifests.lines"
digests=$(jq -r '.[].name' "$work/versions.json")
for digest in $digests; do
    code=$(curl -sS -o "$work/body.json" -w '%{http_code}' \
        -H "Authorization: Bearer $bearer" -H "Accept: $accept" \
        "https://ghcr.io/v2/$owner/$package/manifests/$digest")
    # Only the status code 200 continues; any other value of $code, including
    # an empty or non-numeric one, stops the script.
    case $code in
    200) ;;
    *)
        echo "deps-prune: the manifest of $digest answered HTTP $code" >&2
        exit 1
        ;;
    esac
    jq -c --arg d "$digest" '{digest: $d, manifest: .}' "$work/body.json" >>"$work/manifests.lines"
done
jq -s 'map({(.digest): .manifest}) | add // {}' "$work/manifests.lines" >"$work/manifests.json"

# 2. decide
if [ -n "${DEPS_PRUNE_NOW:-}" ]; then
    now=$DEPS_PRUNE_NOW
else
    now=$(date +%s)
fi
jq -n -c --slurpfile versions "$work/versions.json" --slurpfile manifests "$work/manifests.json" \
    --arg main_key "$main_key" --argjson now "$now" \
    -f "$here/deps-prune.jq" >"$work/doomed.json"
doomed=$(jq -r '.[] | "\(.id) \(.name) \(.tags | join(","))"' "$work/doomed.json")
if [ -z "$doomed" ]; then
    echo "deps-prune: nothing to delete"
    exit 0
fi

# 3. delete, in the order the decision printed
printf '%s\n' "$doomed" >"$work/doomed.txt"
while read -r id name tags; do
    # The id goes into the DELETE path: an empty or non-numeric one would
    # address the package itself.
    [[ $id =~ ^[0-9]+$ ]] || {
        echo "deps-prune: '$id' is not a version id" >&2
        exit 1
    }
    if [ "$dry_run" = true ]; then
        echo "deps-prune: would delete version $id $name ${tags:-(untagged)}"
    else
        echo "deps-prune: deleting version $id $name ${tags:-(untagged)}"
        gh api -X DELETE "$base/versions/$id"
    fi
done <"$work/doomed.txt"
