#!/bin/sh
# Prints `true` when the image tag carries a build-provenance attestation made
# by .github/workflows/deps-image.yml of this repository, and `false` when it
# carries none; any other outcome (a failed verification, a network error)
# exits non-zero without printing.
#
#   scripts/deps-attested.sh <image> <tag> <owner/repo>
#
# deps-image.yml creates the tag first and attests the manifest list after it
# (`imagetools create` cannot attest), so a failure between the two leaves a
# tag without an attestation. Its `key` job calls this for a tag that exists,
# and the merge job then attests the existing manifest list. Needs `gh` and a
# docker login to ghcr.io.
set -eu

if [ "$#" -ne 3 ]; then
    echo "usage: $0 <image> <tag> <owner/repo>" >&2
    exit 2
fi
image=$1
tag=$2
repo=$3

if out=$(gh attestation verify "oci://$image:$tag" --repo "$repo" \
    --signer-workflow "$repo/.github/workflows/deps-image.yml" 2>&1); then
    echo true
    exit 0
fi
if printf '%s\n' "$out" | grep -qiE 'no attestations found'; then
    echo false
    exit 0
fi
printf '%s\n' "$out" >&2
exit 1
