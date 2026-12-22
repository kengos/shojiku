#!/bin/sh
# Prepares the deps image (docker/deps.Dockerfile) for the current tree, so a
# local gate can initialise its /build volume from compiled registry crates.
#
#   scripts/deps-image.sh ensure
#
# standard output: exactly one line, the image reference to initialise /build
# from ($DEPS_IMAGE_REPO:<key>), or nothing for a cold build.
# standard error: one status line saying where the image came from or why it is
# missing, followed by the indented message of a failed command and by the lines
# about removed older keys. A cold build is never an error, so every such path
# exits 0. The exit status is non-zero only when the key cannot be computed (a
# missing input of scripts/deps-key.sh means a broken tree, not a cache problem)
# or when the arguments are not exactly `ensure` (usage, exit 2).
#
# The script traps no signal and holds nothing to clean up (it writes no
# temporary file). Whenever it ends, standard output names an image only after
# step 3 or step 8 has completed.
#
# The image named on standard output can be removed by the `ensure` of another
# working tree (it removes every key but its own) before the caller uses it. A
# caller must therefore run it with `docker run --pull=never` and treat a missing
# image as a cold build: an automatic pull would fetch it without the
# attestation check below.
#
# Order:
#   1. The key is the output of scripts/deps-key.sh.
#   2. `docker` must be installed.
#   3. The image $repo:<key> is in the local Docker already: use it. Within this
#      script, only step 8 gives an image that tag, so a tagged image has been
#      verified (or was built locally by `make docker:deps`, or pulled by tag by
#      someone else; see the caller's `--pull=never` above).
#   4. `gh` must be installed and logged in to github.com: step 6 needs gh, and
#      step 6 runs before anything is pulled, so without gh the registry is not
#      asked at all.
#   5. `docker buildx imagetools inspect` resolves the digest of the tag in the
#      registry without pulling. Only its standard output is read; its standard
#      error is shown, indented, when it fails. The script does not classify the
#      failure (not found, denied, offline all end in a cold build, and the
#      wording of the messages changes with the tools): it prints one fixed line
#      and the whole message. The value read must be exactly one digest.
#   6. `gh attestation verify` over that DIGEST (not the tag, which can be
#      moved), requiring the signer workflow deps-image.yml of this repository.
#   7. `docker pull $repo@<digest>`: the image that was verified.
#   8. `docker tag` gives it $repo:<key>.
# Once the current image is present (step 3 or 8), the images of every other key
# of the repository are removed unless a running container uses them. On a cold
# build nothing is removed: the previous key stays for when the checkout goes
# back to it.
# An interrupt between steps 7 and 8 leaves an image without a tag. The next run
# with the same key tags it after verifying it again; after the key has changed,
# no `ensure` removes it (no make target removes it either: `docker:clean:images`
# does not list this repository). `docker image ls --digests <repo>` shows it
# with the tag <none>, and `docker image rm <repo>@<digest>` removes it.
#
# $DEPS_IMAGE_REPO names the repository (default ghcr.io/kengos/shojiku-deps,
# the same value as DEPS_IMAGE_REPO in the Makefile).
# POSIX sh.
set -eu

if [ "$#" -ne 1 ] || [ "$1" != ensure ]; then
    echo "usage: $0 ensure" >&2
    exit 2
fi

repo=${DEPS_IMAGE_REPO:-ghcr.io/kengos/shojiku-deps}
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
key=$("$root/scripts/deps-key.sh")
image=$repo:$key
cold=" — building without it (cold build)"

say() {
    printf '%s\n' "$*" >&2
}

# One line: the lines of a message joined by spaces.
flat() {
    printf '%s\n' "$1" | tr '\n' ' ' | sed 's/[[:space:]]*$//'
}

# Removes the images of the other keys of the repository, except the ones a
# running container uses. A removal that fails is reported and does not stop
# the others, nor `ensure`.
remove_older_keys() {
    removed=""
    count=0
    tags=$(docker image ls "$repo" --format '{{.Tag}}' 2>/dev/null || true)
    for tag in $tags; do
        [ "$tag" != "$key" ] || continue
        # Only keys: a tag that is not 16 lower-case hexadecimal characters (the form
        # deps-key.sh prints) is not a key, so remove_older_keys leaves it. The
        # characters are listed, not written as the range 0-9a-f: on some systems
        # (macOS) a range follows the collation order of the locale and also matches
        # upper-case letters.
        printf '%s\n' "$tag" | grep -qE '^[0123456789abcdef]{16}$' || continue
        # When `docker ps` fails, the image of the tag counts as used by a running
        # container and is kept.
        if ! running=$(docker ps --filter "ancestor=$repo:$tag" --quiet 2>/dev/null) || [ -n "$running" ]; then
            continue
        fi
        if out=$(docker image rm "$repo:$tag" 2>&1); then
            removed=${removed:+$removed, }$tag
            count=$((count + 1))
        else
            say "deps image: could not remove $tag ($(flat "$out"))"
        fi
    done
    if [ "$count" -gt 0 ]; then
        plural=keys
        [ "$count" -ne 1 ] || plural=key
        say "deps image: removed $count older $plural ($removed; kept $key)"
    fi
}

# Step 2.
if ! command -v docker >/dev/null 2>&1; then
    say "deps image $key unavailable (docker is not installed)$cold"
    exit 0
fi

# Step 3.
if docker image inspect "$image" >/dev/null 2>&1; then
    say "deps image $key — local"
    remove_older_keys
    echo "$image"
    exit 0
fi

# Step 4.
if ! command -v gh >/dev/null 2>&1; then
    say "deps image $key unavailable (gh is not installed)$cold"
    exit 0
fi
if ! gh auth status --hostname github.com >/dev/null 2>&1; then
    say "deps image $key unavailable (gh is not logged in)$cold"
    exit 0
fi

# Step 5. Prints the standard output of the lookup. When the lookup fails, says
# so with the lookup's standard error and returns 1. The group sends the standard
# error of the command into the inner substitution (2>&1) and its standard output
# to file descriptor 3 (1>&3), which the group's 3>&1 has made a copy of the
# outer substitution's standard output; 3>&- keeps the command from holding
# descriptor 3 open.
lookup_failed="deps image $key unavailable (registry lookup failed; a key the deps-image workflow has not built yet answers \"not found\")$cold"
lookup_digest() {
    { err=$(docker buildx imagetools inspect --format '{{.Manifest.Digest}}' "$image" 2>&1 1>&3 3>&-); } 3>&1 && return 0
    say "$lookup_failed"
    [ -z "$err" ] || printf '%s\n' "$err" | sed 's/^/    /' >&2
    return 1
}
if ! digest=$(lookup_digest); then
    exit 0
fi
# The whole value must be `sha256:` and 64 hexadecimal digits: nothing before,
# nothing after, no second line (a line break is not a hexadecimal digit). The
# digits are listed for the reason given at remove_older_keys.
hex=${digest#sha256:}
case $hex in
*[!0123456789abcdef]*) hex="" ;;
esac
if [ "$digest" != "sha256:$hex" ] || [ "${#hex}" -ne 64 ]; then
    shown=$(flat "$digest")
    say "$lookup_failed"
    say "    the lookup printed no sha256 digest:${shown:+ $shown}"
    exit 0
fi
ref=$repo@$digest

# Step 6.
if ! out=$(gh attestation verify "oci://$ref" --repo kengos/shojiku \
    --signer-workflow kengos/shojiku/.github/workflows/deps-image.yml 2>&1); then
    say "deps image $key — attestation verification failed; building without it (cold build)"
    [ -z "$out" ] || printf '%s\n' "$out" | sed 's/^/    /' >&2
    exit 0
fi

# Steps 7 and 8.
if ! out=$(docker pull "$ref" 2>&1); then
    say "deps image $key unavailable (pull failed)$cold"
    [ -z "$out" ] || printf '%s\n' "$out" | sed 's/^/    /' >&2
    exit 0
fi
if ! out=$(docker tag "$ref" "$image" 2>&1); then
    say "deps image $key unavailable (tag failed)$cold"
    [ -z "$out" ] || printf '%s\n' "$out" | sed 's/^/    /' >&2
    exit 0
fi
say "deps image $key — pulled $ref (attestation verified)"
remove_older_keys
echo "$image"
