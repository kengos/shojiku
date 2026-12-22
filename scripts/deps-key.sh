#!/bin/sh
# Prints the key of the deps image: the tag of ghcr.io/<owner>/shojiku-deps.
#
#   scripts/deps-key.sh            print the key (16 hex characters)
#   scripts/deps-key.sh --github   also append key=<key> to $GITHUB_OUTPUT
#
# The deps image (docker/deps.Dockerfile) holds the registry dependencies of
# the workspace, compiled once per gate configuration. What it holds depends
# on exactly these inputs, so the key is a sha256 over them (path and content
# of each, so a rename changes the key too), in this fixed order:
#
#   engine/Cargo.lock                  which versions of which crates
#   every engine/**/Cargo.toml         cargo unifies features across the whole
#                                      workspace, so a member's feature edit
#                                      changes how a registry crate is built.
#                                      engine/fuzz (its own workspace) and
#                                      target/ directories are not read.
#   engine/.cargo/config.toml          flags and profiles, when present
#   TOOLCHAIN_DIGEST (Makefile)        the compiler the dependencies are built
#                                      with: the line `TOOLCHAIN_DIGEST := ...`
#   docker/deps.Dockerfile             how the image is assembled
#   scripts/deps-warm.sh               the cargo commands it runs
#   scripts/deps-key.sh                this file: a change to the input list
#                                      must change the key
#
# A listed input that is missing is an error (engine/.cargo/config.toml, which
# is optional, is listed only when present).
#
# Run from any directory. POSIX sh; no Docker. Uses sha256sum where present
# (Linux) and `shasum -a 256` otherwise (macOS).
set -eu

case ${1:-} in
'' | --github) ;;
*)
    echo "usage: $0 [--github]" >&2
    exit 2
    ;;
esac

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

if command -v sha256sum >/dev/null 2>&1; then
    sha() { sha256sum; }
else
    sha() { shasum -a 256; }
fi

digest=$(sed -n 's/^TOOLCHAIN_DIGEST[[:blank:]]*:=[[:blank:]]*\([^[:blank:]#]*\).*/\1/p' Makefile | head -1)
if [ -z "$digest" ]; then
    echo "deps-key: TOOLCHAIN_DIGEST not found in the Makefile" >&2
    exit 1
fi

# Sorted in the C locale so the order is the same on every machine.
manifests=$(find engine -name Cargo.toml -not -path 'engine/fuzz/*' -not -path '*/target/*' | LC_ALL=C sort)
[ -n "$manifests" ] || {
    echo "deps-key: no Cargo.toml found under engine/" >&2
    exit 1
}

files="engine/Cargo.lock
$manifests"
[ ! -f engine/.cargo/config.toml ] || files="$files
engine/.cargo/config.toml"
files="$files
docker/deps.Dockerfile
scripts/deps-warm.sh
scripts/deps-key.sh"

# A missing input stops the script with its name.
while IFS= read -r f; do
    [ -f "$f" ] || {
        echo "deps-key: $f not found" >&2
        exit 1
    }
done <<EOF2
$files
EOF2

# One line per file: the digest of its content, then its path. Every digest is
# assigned on its own line, so a failing sha command stops the script.
lines="TOOLCHAIN_DIGEST $digest"
while IFS= read -r f; do
    h=$(sha <"$f")
    [ -n "$h" ] || {
        echo "deps-key: could not hash $f" >&2
        exit 1
    }
    lines="$lines
${h%% *}  $f"
done <<EOF2
$files
EOF2

total=$(printf '%s\n' "$lines" | sha)
key=$(printf '%s' "$total" | cut -c1-16)
[ "${#key}" -eq 16 ] || {
    echo "deps-key: could not compute the key" >&2
    exit 1
}

if [ "${1:-}" = --github ]; then
    echo "key=$key" >>"$GITHUB_OUTPUT"
fi
echo "$key"
