#!/bin/sh
# Prints `true` when the image tag exists in the registry and `false` when it
# does not; any other outcome exits non-zero without printing, so a caller
# never treats a registry error as "the tag does not exist".
#
#   scripts/deps-tag-exists.sh <image> <tag>      e.g. ghcr.io/kengos/shojiku-deps 3f9c...
#
# `docker buildx imagetools inspect` fails for a missing tag and for a registry
# that cannot be reached alike, so the message decides:
#   - success                                 -> true
#   - "<ref>: not found" (the end of a line) or "manifest unknown" -> false
#   - "denied" or an HTTP 403: ghcr.io answers this, instead of not found, for a package
#     that has never been pushed to. It is `false` only when the packages API
#     also says the package does not exist (404 under both /users/ and /orgs/);
#     when the package exists, or the API fails otherwise, it is an error.
#     This lookup needs `gh` with a token that may read the repository's packages
#     (GH_TOKEN).
#   - anything else (timeout, 5xx, ...)       -> exit 1
# The messages carry the tag and digests, which are hex strings and can contain
# "404" or "403"; a status code is matched only when the characters before and
# after it are not hexadecimal digits.
# Used by the key, build and merge jobs of deps-image.yml, so one definition
# decides what counts as "not published".
set -eu

if [ "$#" -ne 2 ]; then
    echo "usage: $0 <image> <tag>" >&2
    exit 2
fi
image=$1
tag=$2

if out=$(docker buildx imagetools inspect "$image:$tag" 2>&1); then
    echo true
    exit 0
fi
status() { grep -qE "(^|[^0-9a-fA-F])$1([^0-9a-fA-F]|\$)"; }
if printf '%s\n' "$out" | grep -qiE ': not found$|manifest unknown' || printf '%s\n' "$out" | status 404; then
    echo false
    exit 0
fi
if printf '%s\n' "$out" | grep -qiE 'denied' || printf '%s\n' "$out" | status 403; then
    # ghcr.io/<owner>/<name>
    rest=${image#ghcr.io/}
    owner=${rest%%/*}
    name=${rest#*/}
    for kind in users orgs; do
        if api=$(gh api "/$kind/$owner/packages/container/$name" 2>&1); then
            echo "deps-tag-exists: $image:$tag was denied, but the package exists" >&2
            printf '%s\n' "$out" >&2
            exit 1
        fi
        # gh prints "gh: Not Found (HTTP 404)".
        if ! printf '%s\n' "$api" | grep -qE 'Not Found \(HTTP 404\)'; then
            printf '%s\n' "$api" >&2
            exit 1
        fi
    done
    # Neither /users/ nor /orgs/ has the package: it was never pushed.
    echo false
    exit 0
fi
printf '%s\n' "$out" >&2
exit 1
