#!/bin/sh
# Self-test for scripts/deps-image.sh, which prepares the deps image for a
# local gate.
#
#   scripts/check-deps-image.sh
#
# It runs the script against emulations of `docker` and `gh`
# (scripts/fixtures/deps-image-stubs/), placed first on PATH, and
# scripts/deps-key.sh for real. The emulations parse their arguments as the real
# commands do for exactly the calls the script makes, fail on any other, and
# are driven by environment switches. Every case compares the WHOLE standard
# output and the WHOLE standard error byte for byte (an empty expectation means
# no byte at all), the log of every docker and gh call (one line per call, in
# order), and the exit status. The expected text is literal. The key (a hash of
# the tree, written as $key in the expected text) and the checkout path in the
# usage line ($root, because the script prints its own path) are the only values
# computed at run time. The cases run with LC_ALL=en_US.UTF-8, a
# locale in which the macOS sh and grep match a range such as [0-9a-f] against
# upper-case letters too; one case sets only LC_COLLATE. A mutant that writes the
# range back is therefore killed only by a run on macOS (the /bin/sh and grep of
# CI do not match upper-case letters in a range).
#
# No Docker, no network. POSIX sh; the cases are independent.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
stubs=$root/scripts/fixtures/deps-image-stubs
tmp=$(mktemp -d)
trap 'exit 1' INT TERM
trap 'rm -rf "$tmp"' EXIT

key=$("$root/scripts/deps-key.sh")
case $key in
[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) ;;
*)
    echo "check-deps-image: deps-key.sh printed '$key', not 16 hex characters" >&2
    exit 1
    ;;
esac

repo=ghcr.io/kengos/shojiku-deps
image=$repo:$key
digest=sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
old1=0123456789abcdef
old2=2222222222222222
old3=3333333333333333
old4=fedcba9876543210
cold=" — building without it (cold build)"

# The calls of the script, as the stubs log them (`<tool> <arguments>`), in the
# order the script makes them.
l_inspect="docker image inspect $image"
l_auth="gh auth status --hostname github.com"
l_lookup="docker buildx imagetools inspect --format {{.Manifest.Digest}} $image"
l_verify="gh attestation verify oci://$repo@$digest --repo kengos/shojiku --signer-workflow kengos/shojiku/.github/workflows/deps-image.yml"
l_pull="docker pull $repo@$digest"
l_tag="docker tag $repo@$digest $image"
l_ls="docker image ls $repo --format {{.Tag}}"
ps1="docker ps --filter ancestor=$repo:$old1 --quiet"
ps2="docker ps --filter ancestor=$repo:$old2 --quiet"
ps3="docker ps --filter ancestor=$repo:$old3 --quiet"
ps4="docker ps --filter ancestor=$repo:$old4 --quiet"
rm1="docker image rm $repo:$old1"
rm3="docker image rm $repo:$old3"
rm4="docker image rm $repo:$old4"

# Three directories of commands: with docker and gh, without gh, without docker.
# They hold only the tools the scripts use, so a gh or docker installed on this
# machine is never found.
for dir in with-gh without-gh without-docker; do
    mkdir "$tmp/$dir"
    for tool in sh dirname sed head find sort cut sha256sum shasum tr grep cat rm mv; do
        if path=$(command -v "$tool" 2>/dev/null) && [ -x "$path" ]; then
            ln -s "$path" "$tmp/$dir/$tool"
        fi
    done
done
ln -s "$stubs/docker" "$tmp/with-gh/docker"
ln -s "$stubs/docker" "$tmp/without-gh/docker"
ln -s "$stubs/gh" "$tmp/with-gh/gh"
ln -s "$stubs/gh" "$tmp/without-docker/gh"

failed=0
count=0
# Set before a case: `keep=1` keeps the local images and the call log of the case
# before (a second run in the same Docker); `pre_digest=1` starts with the image
# of $digest in the local Docker without a tag, as an interrupted run leaves it.
keep=0
pre_digest=0

# same <file> <expected text>: the file holds exactly the text and one line break
# after it, or nothing at all when the text is empty.
same() {
    if [ -z "$2" ]; then
        [ ! -s "$1" ]
    else
        printf '%s\n' "$2" >"$tmp/want"
        cmp -s "$1" "$tmp/want"
    fi
}

# The locale variable of the environment that every case runs under.
locale=LC_ALL=en_US.UTF-8

# case_ <name> <status> <stdout> <stderr> <log> <local tags> [VAR=value ...]
# <local tags>: the images in the local Docker before the run, space separated.
# A name that starts with `nogh:` runs without gh on PATH, `nodocker:` without docker.
case_() {
    name=$1
    want_status=$2
    want_out=$3
    want_err=$4
    want_log=$5
    tags=$6
    shift 6
    count=$((count + 1))
    bin=with-gh
    case $name in
    nogh:*) bin=without-gh ;;
    nodocker:*) bin=without-docker ;;
    esac
    if [ "$keep" -eq 0 ]; then
        : >"$tmp/state"
        for t in $tags; do printf '%s\n' "$t" >>"$tmp/state"; done
        : >"$tmp/digests"
        : >"$tmp/digests.tagged"
        [ "$pre_digest" -eq 0 ] || printf '%s\n' "$digest" >>"$tmp/digests"
        : >"$tmp/log"
    fi
    keep=0
    pre_digest=0
    set +e
    env -i PATH="$tmp/$bin" HOME="$tmp" $locale STUB_REPO="$repo" STUB_KEY="$key" STUB_STATE="$tmp/state" STUB_DIGESTS="$tmp/digests" STUB_LOG="$tmp/log" \
        STUB_DIGEST="$digest" "$@" \
        "$tmp/$bin/sh" "$root/scripts/deps-image.sh" ensure >"$tmp/out" 2>"$tmp/err"
    status=$?
    set -e
    ok=1
    [ "$status" -eq "$want_status" ] || ok=0
    same "$tmp/out" "$want_out" || ok=0
    same "$tmp/err" "$want_err" || ok=0
    same "$tmp/log" "$want_log" || ok=0
    if [ "$ok" -eq 1 ]; then
        echo "PASS $name"
    else
        echo "FAIL $name: status $status (want $want_status)" >&2
        printf 'stdout:   %s\nexpected: %s\n' "$(cat "$tmp/out")" "$want_out" >&2
        printf 'stderr:\n%s\nexpected:\n%s\n' "$(cat "$tmp/err")" "$want_err" >&2
        printf 'log:\n%s\nexpected:\n%s\n' "$(cat "$tmp/log")" "$want_log" >&2
        failed=$((failed + 1))
    fi
}

lines() {
    first=1
    for l in "$@"; do
        if [ "$first" -eq 1 ]; then printf '%s' "$l"; else printf '\n%s' "$l"; fi
        first=0
    done
}

# ---- the local image -------------------------------------------------------------

case_ "the image is local" 0 "$image" "deps image $key — local" \
    "$(lines "$l_inspect" "$l_ls")" "$key"

case_ "local: older keys are removed, except one a running container uses and one that cannot be removed" 0 \
    "$image" \
    "$(lines \
        "deps image $key — local" \
        "deps image: could not remove $old3 (Error response from daemon: conflict: unable to delete $old3 (must be forced))" \
        "deps image: removed 2 older keys ($old1, $old4; kept $key)")" \
    "$(lines "$l_inspect" "$l_ls" "$ps1" "$rm1" "$ps2" "$ps3" "$rm3" "$ps4" "$rm4")" \
    "$old1 $old2 $key $old3 $old4 latest <none> 012345678901234 01234567890123456 cache-0123456789abcdef ABCDEF0123456789" STUB_RUNNING="$old2" STUB_RM_FAIL="$old3"

locale=LC_COLLATE=en_US.UTF-8
case_ "local: a tag with an upper-case letter stays when only LC_COLLATE is set" 0 \
    "$image" "deps image $key — local" \
    "$(lines "$l_inspect" "$l_ls")" \
    "$key abcdef012345678A"
locale=LC_ALL=en_US.UTF-8

case_ "local: a single older key is reported in the singular" 0 \
    "$image" \
    "$(lines "deps image $key — local" "deps image: removed 1 older key ($old1; kept $key)")" \
    "$(lines "$l_inspect" "$l_ls" "$ps1" "$rm1")" \
    "$key $old1"

# The key filter over a generated set of tags. The rule, written here and not read
# from the script: a tag is an older key when it is exactly 16 characters, each one
# of 0123456789abcdef, and it is not the current key. Removed: for each of the
# 16 characters, a tag of that character repeated, and the 16 rotations of
# 0123456789abcdef (every character at every position). Kept: valid characters
# at length 15 and 17; 16 characters with one upper-case letter at each position;
# 16 characters with one other character (g G - _ : .) at each position; 17
# characters with a non-hexadecimal character in front of or behind a valid key;
# `latest`; `<none>`. The case runs with only LC_COLLATE set, the environment in
# which the macOS grep matches a range such as a-f against upper-case letters.
hexchars=0123456789abcdef
gen_remove=""
gen_keep="latest <none> 012345678901234 01234567890123456"
i=0
while [ "$i" -lt 16 ]; do
    c=$(printf '%s' "$hexchars" | cut -c$((i + 1)))
    rep=""
    n=0
    while [ "$n" -lt 16 ]; do rep=$rep$c; n=$((n + 1)); done
    rot=$(awk -v b="$hexchars" -v i="$i" 'BEGIN { print substr(b, i + 1) substr(b, 1, i) }')
    up=$(printf '%s' ABCDEF | cut -c$((i % 6 + 1)))
    other=$(printf '%s' 'gG-_:.' | cut -c$((i % 6 + 1)))
    upper=$(awk -v b="$hexchars" -v i="$i" -v c="$up" 'BEGIN { print substr(b, 1, i) c substr(b, i + 2) }')
    nonhex=$(awk -v b="$hexchars" -v i="$i" -v c="$other" 'BEGIN { print substr(b, 1, i) c substr(b, i + 2) }')
    gen_remove="$gen_remove $rep $rot"
    gen_keep="$gen_keep $upper $nonhex"
    i=$((i + 1))
done
gen_keep="$gen_keep g0123456789abcdef 0123456789abcdefg"
gen_log=$l_inspect$(printf '\n%s' "$l_ls")
gen_list=""
gen_count=0
for t in $gen_remove; do
    gen_log=$gen_log$(printf '\ndocker ps --filter ancestor=%s:%s --quiet\ndocker image rm %s:%s' "$repo" "$t" "$repo" "$t")
    gen_list=${gen_list:+$gen_list, }$t
    gen_count=$((gen_count + 1))
done
locale=LC_COLLATE=en_US.UTF-8
case_ "local: of generated tags, exactly the ones of 16 characters from 0123456789abcdef are removed" 0 \
    "$image" \
    "$(lines "deps image $key — local" "deps image: removed $gen_count older keys ($gen_list; kept $key)")" \
    "$gen_log" \
    "$key $gen_remove $gen_keep"
locale=LC_ALL=en_US.UTF-8

case_ "local: nothing is removed when the container list cannot be read" 0 \
    "$image" "deps image $key — local" \
    "$(lines "$l_inspect" "$l_ls" "$ps1")" \
    "$key $old1" STUB_PS_FAIL=1

case_ "local: a two-line removal error is reported on one line" 0 \
    "$image" \
    "$(lines "deps image $key — local" \
        "deps image: could not remove $old1 (Error response from daemon: conflict: unable to delete $old1 (must be forced) image is being used by stopped container 0a1b2c3d)")" \
    "$(lines "$l_inspect" "$l_ls" "$ps1" "$rm1")" \
    "$key $old1" STUB_RM_FAIL="$old1" STUB_RM_LINES=1

case_ "local: older keys stay when the image list cannot be read, and the image is still used" 0 \
    "$image" "deps image $key — local" \
    "$(lines "$l_inspect" "$l_ls")" \
    "$key $old1" STUB_LS_FAIL=1

case_ "local: a custom repository is used for the image and the older keys" 0 \
    "registry.example/team/deps:$key" \
    "$(lines "deps image $key — local" "deps image: removed 1 older key ($old1; kept $key)")" \
    "$(lines "docker image inspect registry.example/team/deps:$key" \
        "docker image ls registry.example/team/deps --format {{.Tag}}" \
        "docker ps --filter ancestor=registry.example/team/deps:$old1 --quiet" \
        "docker image rm registry.example/team/deps:$old1")" \
    "$key $old1" DEPS_IMAGE_REPO=registry.example/team/deps STUB_REPO=registry.example/team/deps

case_ "verified and pulled from a custom repository" 0 \
    "registry.example/team/deps:$key" \
    "deps image $key — pulled registry.example/team/deps@$digest (attestation verified)" \
    "$(lines "docker image inspect registry.example/team/deps:$key" \
        "gh auth status --hostname github.com" \
        "docker buildx imagetools inspect --format {{.Manifest.Digest}} registry.example/team/deps:$key" \
        "gh attestation verify oci://registry.example/team/deps@$digest --repo kengos/shojiku --signer-workflow kengos/shojiku/.github/workflows/deps-image.yml" \
        "docker pull registry.example/team/deps@$digest" \
        "docker tag registry.example/team/deps@$digest registry.example/team/deps:$key" \
        "docker image ls registry.example/team/deps --format {{.Tag}}")" \
    "" DEPS_IMAGE_REPO=registry.example/team/deps STUB_REPO=registry.example/team/deps

# ---- docker and gh before anything is downloaded ----------------------------------

case_ "nodocker: docker is not installed" 0 "" \
    "deps image $key unavailable (docker is not installed)$cold" "" "$old1"

case_ "nogh: gh is not installed" 0 "" \
    "deps image $key unavailable (gh is not installed)$cold" "$l_inspect" "$old1"

case_ "gh is not logged in" 0 "" \
    "deps image $key unavailable (gh is not logged in)$cold" "$(lines "$l_inspect" "$l_auth")" "$old1" STUB_GH_AUTH=out

# ---- looking up the digest in the registry --------------------------------------

lookup_failed="deps image $key unavailable (registry lookup failed; a key the deps-image workflow has not built yet answers \"not found\")$cold"

case_ "the lookup fails with a one-line message" 0 "" \
    "$(lines "$lookup_failed" "    ERROR: $image: not found")" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup")" "$old1" STUB_RESOLVE=notfound

case_ "the lookup fails with a two-line message: every line is indented" 0 "" \
    "$(lines "$lookup_failed" \
        "    ERROR: failed to do request: Head \"https://ghcr.io/v2/kengos/shojiku-deps/manifests/$key\": dial tcp: lookup ghcr.io: no such host" \
        "    check your network connection")" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup")" "$old1" STUB_RESOLVE=offline

case_ "the lookup fails and prints nothing: only the fixed line" 0 "" \
    "$lookup_failed" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup")" "$old1" STUB_RESOLVE=silent

nl='
'
hex63=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde
hex64=${hex63}f
no_digest() {
    # no_digest <name> <answer> <the answer as the script prints it>
    case_ "the lookup answers $1: it is not a digest" 0 "" \
        "$(lines "$lookup_failed" "    the lookup printed no sha256 digest:$3")" \
        "$(lines "$l_inspect" "$l_auth" "$l_lookup")" "$old1" STUB_DIGEST="$2"
}
no_digest "nothing" "" ""
no_digest "a line before the digest" "WARNING: credential helper slow$nl$digest" " WARNING: credential helper slow $digest"
no_digest "a line after the digest" "$digest${nl}trailing" " $digest trailing"
no_digest "63 hexadecimal digits" "sha256:$hex63" " sha256:$hex63"
no_digest "65 hexadecimal digits" "sha256:${hex64}0" " sha256:${hex64}0"
no_digest "64 characters with a letter after f" "sha256:${hex64%?}g" " sha256:${hex64%?}g"
no_digest "64 characters with an upper-case letter" "sha256:${hex64%?}A" " sha256:${hex64%?}A"
no_digest "no prefix" "$hex64" " $hex64"
no_digest "another algorithm" "sha512:$hex64" " sha512:$hex64"
no_digest "sha256: followed by a line break and 63 digits" "sha256:${nl}$hex63" " sha256: $hex63"
no_digest "a tab after the digest" "$digest$(printf '\t')" " $digest"
no_digest "a carriage return after the digest" "$digest$(printf '\r')" " $digest"

case_ "a warning on standard error of a successful lookup does not disturb the digest" 0 \
    "$image" \
    "deps image $key — pulled $repo@$digest (attestation verified)" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag" "$l_ls")" \
    "" STUB_WARN=1

# ---- verify, pull by digest, tag ------------------------------------------------

case_ "verified, pulled by digest and tagged" 0 \
    "$image" \
    "$(lines "deps image $key — pulled $repo@$digest (attestation verified)" "deps image: removed 2 older keys ($old1, $old4; kept $key)")" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag" "$l_ls" "$ps1" "$rm1" "$ps4" "$rm4")" \
    "$old1 $old4"

case_ "verified and pulled with no older key" 0 \
    "$image" \
    "deps image $key — pulled $repo@$digest (attestation verified)" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag" "$l_ls")" \
    ""

case_ "the attestation does not verify: nothing is pulled and older keys stay" 0 "" \
    "$(lines "deps image $key — attestation verification failed; building without it (cold build)" \
        '    Error: verifying with issuer "sigstore.dev": the signature does not match')" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify")" \
    "$old1" STUB_VERIFY=fail

keep=1
case_ "a second run after a failed verification verifies again and pulls nothing" 0 "" \
    "$(lines "deps image $key — attestation verification failed; building without it (cold build)" \
        '    Error: verifying with issuer "sigstore.dev": the signature does not match')" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_inspect" "$l_auth" "$l_lookup" "$l_verify")" \
    "" STUB_VERIFY=fail
keep=1
case_ "a run that verifies after a failed verification pulls and tags" 0 \
    "$image" \
    "$(lines "deps image $key — pulled $repo@$digest (attestation verified)" "deps image: removed 1 older key ($old1; kept $key)")" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag" "$l_ls" "$ps1" "$rm1")" \
    ""

pre_digest=1
case_ "an interrupted earlier run left the image without the tag: it is verified again, not used as local" 0 \
    "$image" \
    "deps image $key — pulled $repo@$digest (attestation verified)" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag" "$l_ls")" \
    ""

pre_digest=1
case_ "an interrupted earlier run, and the verification fails now: not used as local either" 0 "" \
    "$(lines "deps image $key — attestation verification failed; building without it (cold build)" \
        '    Error: verifying with issuer "sigstore.dev": the signature does not match')" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify")" \
    "" STUB_VERIFY=fail

case_ "the pull by digest fails after the verification" 0 "" \
    "$(lines "deps image $key unavailable (pull failed)$cold" \
        "    Error response from daemon: error pulling image configuration: unexpected EOF")" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull")" \
    "$old1" STUB_PULL_FAIL=1

case_ "the tag fails after the pull: the image is not used and older keys stay" 0 "" \
    "$(lines "deps image $key unavailable (tag failed)$cold" "    Error response from daemon: tag failed")" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag")" \
    "$old1" STUB_TAG_FAIL=1

case_ "the attestation does not verify and gh prints nothing: no indented empty line" 0 "" \
    "deps image $key — attestation verification failed; building without it (cold build)" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify")" \
    "" STUB_VERIFY=fail STUB_FAIL_SILENT=1

case_ "the pull fails and docker prints nothing: no indented empty line" 0 "" \
    "deps image $key unavailable (pull failed)$cold" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull")" \
    "" STUB_PULL_FAIL=1 STUB_FAIL_SILENT=1

case_ "the tag fails and docker prints nothing: no indented empty line" 0 "" \
    "deps image $key unavailable (tag failed)$cold" \
    "$(lines "$l_inspect" "$l_auth" "$l_lookup" "$l_verify" "$l_pull" "$l_tag")" \
    "" STUB_TAG_FAIL=1 STUB_FAIL_SILENT=1

# ---- the key ---------------------------------------------------------------------

# A tree without the inputs of deps-key.sh: the key cannot be computed.
mkdir -p "$tmp/broken/scripts"
cp "$root/scripts/deps-image.sh" "$root/scripts/deps-key.sh" "$tmp/broken/scripts/"
: >"$tmp/broken/Makefile"
count=$((count + 1))
: >"$tmp/log"
: >"$tmp/state"
: >"$tmp/digests"
set +e
env -i PATH="$tmp/with-gh" HOME="$tmp" LC_ALL=en_US.UTF-8 STUB_REPO="$repo" STUB_KEY="$key" STUB_STATE="$tmp/state" STUB_DIGESTS="$tmp/digests" STUB_LOG="$tmp/log" \
    "$tmp/with-gh/sh" "$tmp/broken/scripts/deps-image.sh" ensure >"$tmp/out" 2>"$tmp/err"
status=$?
set -e
if [ "$status" -eq 1 ] && same "$tmp/out" "" && same "$tmp/log" "" &&
    same "$tmp/err" "deps-key: TOOLCHAIN_DIGEST not found in the Makefile"; then
    echo "PASS the key cannot be computed: exit 1, nothing on stdout, no docker call"
else
    echo "FAIL the key cannot be computed: status $status, stdout '$(cat "$tmp/out")', stderr '$(cat "$tmp/err")', calls '$(cat "$tmp/log")'" >&2
    failed=$((failed + 1))
fi

# ---- usage -----------------------------------------------------------------------

for args in "" "build" "ensure extra"; do
    count=$((count + 1))
    : >"$tmp/log"
    set +e
    # shellcheck disable=SC2086 # one word per argument
    env -i PATH="$tmp/with-gh" HOME="$tmp" LC_ALL=en_US.UTF-8 STUB_REPO="$repo" STUB_KEY="$key" STUB_STATE="$tmp/state" STUB_DIGESTS="$tmp/digests" STUB_LOG="$tmp/log" \
        "$tmp/with-gh/sh" "$root/scripts/deps-image.sh" $args >"$tmp/out" 2>"$tmp/err"
    status=$?
    set -e
    if [ "$status" -eq 2 ] && same "$tmp/out" "" && same "$tmp/log" "" &&
        same "$tmp/err" "usage: $root/scripts/deps-image.sh ensure"; then
        echo "PASS usage: '$args' exits 2"
    else
        echo "FAIL usage: '$args': status $status, stdout '$(cat "$tmp/out")', stderr '$(cat "$tmp/err")', calls '$(cat "$tmp/log")'" >&2
        failed=$((failed + 1))
    fi
done

if [ "$failed" -ne 0 ]; then
    echo "check-deps-image: $failed of $count cases failed" >&2
    exit 1
fi
echo "check-deps-image: $count cases passed"
