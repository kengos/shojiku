#!/bin/sh
# Remove the Docker resources Shojiku's gates leave behind.
#
#   scripts/docker-clean.sh containers|volumes|images|cache|all
#
# The make targets pass what the Makefile knows, so no name is re-derived here:
#
#   SHOJIKU_BUILT_IMAGES     the images this tree's gates build (WORK_TAG-aware)
#   SHOJIKU_TOOLCHAIN_IMAGE  the pinned engine toolchain, <repository>@<digest>
#   SHOJIKU_PULLED_IMAGES    the other base images the Makefile pins and pulls
#   SHOJIKU_CACHE_VOLUMES    the cargo/pnpm cache volumes
#   SHOJIKU_LEGACY_VOLUMES   the cargo/rustup volumes of the layout before the
#                            toolchain image, which nothing mounts any more
#   SHOJIKU_BUILDER          the buildx builder scripts/docker-build.sh builds in
#   SLOT                   no longer accepted: the target slots are gone
#
# It never stops at the first thing it cannot remove: every resource ends up on
# a `removed` or a `kept` line with the reason, and `all` closes with the counts.
#
#   containers  exited or dead containers that were started from a `shojiku-*`
#               image or mount a `shojiku-*` volume, from ANY working tree. The
#               gates run with --rm, so these are what an interrupted run left.
#               Every other state is only listed: a `created` one may be a gate
#               starting in another worktree, and a running one may be a gate
#               (make investigate:gates tells it from an orphan).
#   volumes     the volumes of ended gates that no container mounts, the
#               volumes of the target pool before the per-gate volumes (through
#               scripts/gate-volume.sh clean; its state directory is only
#               named, with the command that removes it), the cache volumes and
#               the legacy ones; one still mounted is kept, and so is a slot of
#               the earlier pool that is still leased. The fuzz corpus is kept: it holds what the fuzzer found, which no rebuild
#               gives back.
#   images      this WORK_TAG's built images, and every pin of the toolchain
#               image's repository: the current one and those a bump left
#               behind. Only this repository runs it, and the next engine gate
#               pulls it again. The default `local` is shared by every tree that
#               sets none. Other WORK_TAGs' `shojiku-*` images, the pulled base
#               images and the default builder's build cache are listed, not
#               removed: another session or repository may be using them.
#   cache       the build cache of the buildx builder SHOJIKU_BUILDER,
#               which holds the cache of every image build a make target runs.
#               The default builder's cache is not pruned: it belongs to every
#               repository on the daemon. No builder is removed (`buildx rm`
#               would stop a build running in another worktree). When the
#               builder does not exist, nothing is removed.
#
# The cargo/pnpm caches and the built images are shared across worktrees, and
# a gate between two of its containers mounts neither, so docker alone would
# let them go. While a gate holds volumes (scripts/gate-volume.sh busy; a gate
# that was killed outright holds them until its lock dir is removed)
# both are kept. Only engine gates make gate volumes; a gui or SDK gate in
# another tree is not seen, and costs a re-run at worst. The build cache is
# pruned even while a gate holds volumes: buildkit does not prune cache records
# that a running build uses.
set -u

job=${1:-}
removed=0
kept=0

say_removed() { echo "removed  $1"; removed=$((removed + 1)); }
say_kept() { echo "kept     $1 — $2"; kept=$((kept + 1)); }

# Lines another script printed in the same format, counted into the summary.
tally() {
    while IFS= read -r line; do
        case $line in
        '') continue ;;
        removed*) removed=$((removed + 1)) ;;
        kept*) kept=$((kept + 1)) ;;
        esac
        echo "$line"
    done <<EOF
$1
EOF
}

clean_containers() {
    echo "== containers =="
    docker ps -a --no-trunc --format '{{.ID}}	{{.State}}	{{.Image}}	{{.Mounts}}' >"$tmp"
    while IFS='	' read -r id state image mounts; do
        case $image in
        shojiku-*) ;;
        *) printf ',%s,' "$mounts" | grep -q ',shojiku-' || continue ;;
        esac
        short=$(printf '%.12s' "$id")
        case $state in
        exited | dead)
            if err=$(docker rm "$id" 2>&1); then
                say_removed "container $short ($image)"
            else
                say_kept "container $short ($image)" "$err"
            fi
            ;;
        running) say_kept "container $short ($image)" "running; if no gate uses it (make investigate:gates): docker rm -f $short" ;;
        created) say_kept "container $short ($image)" "created, may be a gate starting; if not, it pins its volumes: docker rm $short" ;;
        *) say_kept "container $short ($image)" "state $state, not stopped" ;;
        esac
    done <"$tmp"
}

# $2 is a note for the `removed` line.
remove_volume() {
    docker volume inspect "$1" >/dev/null 2>&1 || return 0
    if [ -n "$busy" ]; then
        say_kept "volume $1" "a gate is running ($busy; make investigate:gates)"
    elif err=$(docker volume rm "$1" 2>&1); then
        say_removed "volume $1$2"
    else
        say_kept "volume $1" "$err"
    fi
}

clean_volumes() {
    echo "== volumes =="
    out=$("$(dirname "$0")/gate-lock.sh" "$(dirname "$0")/gate-volume.sh" clean 2>&1)
    case $? in
    0) tally "$out" ;;
    *)
        tally "$out"
        say_kept "gate volumes" "scripts/gate-volume.sh clean stopped (above)"
        # Refused by this tree's gate lock: a gate runs here, whether it holds
        # volumes yet or not, so the shared caches and images below stay too.
        busy=${busy:-a gate in this tree}
        ;;
    esac
    for v in ${SHOJIKU_CACHE_VOLUMES:-}; do
        remove_volume "$v" ""
    done
    for v in ${SHOJIKU_LEGACY_VOLUMES:-}; do
        remove_volume "$v" " (the layout before the toolchain image; nothing mounts it)"
    done
    if docker volume inspect shojiku-fuzz-corpus >/dev/null 2>&1; then
        say_kept "volume shojiku-fuzz-corpus" "what the fuzzer found does not rebuild (docker volume rm shojiku-fuzz-corpus)"
    fi
}

# Every pin of the toolchain image's repository. A digest pin is pulled
# untagged, and `docker images` lists an untagged image only under -a. Removed
# by its references in this repository rather than by ID: an ID with several
# references refuses `docker rmi <id>`, and a name someone else gave the same
# image stays.
clean_toolchain() {
    pin=${SHOJIKU_TOOLCHAIN_IMAGE:-}
    repo=${pin%@*}
    case $pin in
    '') return 0 ;;
    ?*@sha256:?*) ;;
    # An empty repository would turn the listing below into every image on the
    # host: refuse anything but a digest pin.
    *)
        say_kept "toolchain image $pin" "not <repository>@sha256:<digest>, so no repository to clean"
        return 0
        ;;
    esac
    for id in $(docker images -aq "$repo" | sort -u); do
        all=$(docker image inspect -f '{{range .RepoDigests}}{{.}} {{end}}{{range .RepoTags}}{{.}} {{end}}' "$id" 2>/dev/null) || continue
        refs=
        for ref in $all; do
            case $ref in
            "$repo"@* | "$repo":*) refs="$refs${refs:+ }$ref" ;;
            esac
        done
        [ -n "$refs" ] || continue
        if [ -n "$busy" ]; then
            say_kept "image $refs" "a gate is running ($busy; make investigate:gates)"
        # shellcheck disable=SC2086 # one word per reference
        elif err=$(docker rmi $refs 2>&1); then
            say_removed "image $refs"
        else
            say_kept "image $refs" "$err"
        fi
    done
}

clean_images() {
    echo "== images =="
    for img in ${SHOJIKU_BUILT_IMAGES:-}; do
        [ -n "$(docker images -q "$img")" ] || continue
        if [ -n "$busy" ]; then
            say_kept "image $img" "a gate is running ($busy; make investigate:gates)"
        elif err=$(docker rmi "$img" 2>&1); then
            say_removed "image $img"
        else
            say_kept "image $img" "$err"
        fi
    done
    clean_toolchain
    for img in $(docker images --format '{{.Repository}}:{{.Tag}}' | grep '^shojiku-' | grep -v ':<none>$'); do
        case " ${SHOJIKU_BUILT_IMAGES:-} " in *" $img "*) continue ;; esac
        say_kept "image $img" "not this WORK_TAG's current build (another WORK_TAG, another SDK version, or an install-proof image): docker rmi $img"
    done
    for img in ${SHOJIKU_PULLED_IMAGES:-}; do
        # `docker images` does not match a digest-pinned reference; the tag does.
        img=${img%%@*}
        [ -n "$(docker images -q "$img")" ] || continue
        say_kept "image $img" "pulled base image; other repositories may use it (docker rmi $img)"
    done
    cache=$(docker system df --format '{{.Type}}|{{.Size}}|{{.Reclaimable}}' | sed -n 's/^Build Cache|//p')
    case $cache in
    '' | 0B\|*) ;;
    *) say_kept "build cache ${cache%%|*} (${cache#*|} reclaimable)" "the default builder's cache, shared by every repository on this daemon; Shojiku's image builds are cached in builder $SHOJIKU_BUILDER (make docker:clean:cache)" ;;
    esac
}

# Only the cache of Shojiku's own builder. Never `docker builder prune` (the
# default builder's cache) and never `buildx rm` (a build in another worktree
# may be running in this builder). $busy is not consulted: busy reports engine
# gates, which build no image, and buildkit does not prune cache records that a
# running build uses; a build that starts after the prune rebuilds its layers.
# The builder container is left running after the prune.
clean_cache() {
    echo "== build cache =="
    b=${SHOJIKU_BUILDER:?SHOJIKU_BUILDER is not set (run through make)}
    if ! docker buildx inspect "$b" >/dev/null 2>&1; then
        echo "no builder $b; nothing to remove"
        return 0
    fi
    # A stopped builder container is started first, so that `docker buildx du`
    # and `docker buildx prune` can connect to its buildkit daemon.
    if ! err=$(docker buildx inspect --bootstrap "$b" 2>&1 >/dev/null); then
        say_kept "build cache of builder $b" "$err"
        return 0
    fi
    size=$(docker buildx du --builder "$b" 2>/dev/null | sed -n 's/^Total:[[:space:]]*//p')
    if err=$(docker buildx prune --builder "$b" --all --force 2>&1); then
        say_removed "build cache of builder $b (${size:-unknown size})"
    else
        say_kept "build cache of builder $b" "$err"
    fi
}

case $job in
containers | volumes | images | cache | all)
    # The slots of the earlier target pool no longer exist. A SLOT that still
    # arrives (an old command line or script) would be ignored, and the caller
    # would get more removed than it asked for.
    if [ -n "${SLOT:-}" ]; then
        echo "SLOT=$SLOT: the target slots no longer exist; every gate has its own volumes. make docker:clean:volumes removes the volumes of ended gates and of the earlier pool." >&2
        exit 2
    fi
    # An unreachable daemon would otherwise read as "nothing to remove".
    if ! docker info >/dev/null 2>&1; then
        echo "docker is not reachable; nothing was checked" >&2
        exit 1
    fi
    ;;
*)
    echo "usage: $0 containers|volumes|images|cache|all" >&2
    exit 2
    ;;
esac

busy=$("$(dirname "$0")/gate-volume.sh" busy 2>/dev/null) || busy=
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT

case $job in
containers) clean_containers ;;
volumes) clean_volumes ;;
images) clean_images ;;
cache) clean_cache ;;
all)
    # Containers first: a stopped container still holds its volumes and image.
    clean_containers
    clean_volumes
    clean_images
    clean_cache
    echo "== summary: $removed removed, $kept kept =="
    ;;
esac
