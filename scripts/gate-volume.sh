#!/bin/sh
# The cargo build volumes of one gate: made when the gate runs its first engine
# container, removed when the gate ends.
#
# Each worktree used to build its own `engine/target` (13-18 GB a tree), and
# five or six parallel sessions filled the disk. Instead, every engine container
# of a gate mounts two named Docker volumes that only this gate uses:
#
#   shojiku-gate-<id>-build    at /build                  (CARGO_BUILD_BUILD_DIR:
#                                                          the intermediate build
#                                                          units)
#   shojiku-gate-<id>-target   at /repo/engine/target     (the final artifacts)
#
# <id> is the id of one hold of the gate lock: scripts/gate-lock.sh makes it
# (UTC date and time, its pid and a random part, so that two pid namespaces that
# share a daemon do not make the same one), exports it as SHOJIKU_GATE_ID and writes it
# to the file `id` of its lock dir. An id is not used twice, so neither is a
# volume name. Both volumes carry the label io.shojiku.gate=<id>. Every path
# inside the container stays what it was (no recipe and no baked
# CARGO_MANIFEST_DIR changes), and what the host reads (engine/lcov.info, dist/,
# engine/wasm/pkg) is outside target/ and still lands on the bind mount.
#
#   scripts/gate-volume.sh docker run <args...>   make the volumes, then run
#                                                 docker with them mounted
#   scripts/gate-volume.sh release <id>           remove the volumes of the hold
#                                                 (gate-lock.sh calls it on exit)
#   scripts/gate-volume.sh status                 every gate volume and whether
#                                                 it is held
#   scripts/gate-volume.sh busy                   exit 0, naming the hold, while
#                                                 a hold has volumes
#   scripts/gate-volume.sh clean                  remove the volumes of ended
#                                                 holds and of the earlier target
#                                                 pool, one `removed`/`kept` line
#                                                 each on standard output
#                                                 (scripts/docker-clean.sh)
#
# THE RECORD. Before a hold makes its volumes, it writes the record
# ${XDG_CACHE_HOME:-$HOME/.cache}/shojiku/gates/<id>, two lines: the path of its
# lock dir and the name of the host (macOS's
# LocalHostName, which stays the same across networks; else `uname -n`). The volumes of a hold are made
# after its record and removed before it. `docker volume create` runs for both
# before EVERY engine container of the hold (it changes nothing when the volume
# exists), so `docker run` never makes a volume of its own, without the label.
# A hold is HELD while the lock dir in its record still has the file `id`
# with that id, and ENDED otherwise. Pids are not looked at: `kill -0` answers
# wrongly for a reused pid, another user's process, a devcontainer and a remote
# daemon. Only the holds recorded by your user on this host are candidates for
# removal: a record of another host (a home directory that two hosts share) is
# skipped, because its lock dir cannot be checked from here. `release` removes
# the volumes of its own hold by id.
#
# THE REMOVAL of an ended hold (at the start of another hold, in `release` and
# in `clean`): the stopped containers that mount its volumes are removed, then
# each volume. Docker refuses to remove a volume that a container mounts; the
# record then stays, and the next hold tries again. The record also stays when
# docker cannot list the volumes. A gate that was killed outright (SIGKILL, a
# reboot) leaves its lock dir, so it stays HELD until that dir is removed
# (scripts/gate-lock.sh prints the command).
#
# Outside a gate lock, and when SHOJIKU_GATE_VOLUMES is 0 (CI's default, GitHub
# sets CI=true), this script makes nothing and runs docker unchanged:
# engine/target stays on the bind mount.
#
# THE DEPS IMAGE. At the first engine container of a hold, when
# scripts/deps-image.sh ensure names an image on standard output, a container
# started from that image with the volume at /build initialises it (Docker
# copies the image's /build into an empty volume), so the gate starts with the
# compiled registry dependencies. `--pull=never`: ensure can name an image that
# another working tree's ensure has since removed, and an automatic pull would
# fetch it without the attestation check. When ensure names no image, or the
# initialisation fails, the gate continues with an empty /build (a cold
# build): it is slower, not wrong.
set -eu

enabled=${SHOJIKU_GATE_VOLUMES:-0}
label=io.shojiku.gate
records=${XDG_CACHE_HOME:-$HOME/.cache}/shojiku/gates
host=$(scutil --get LocalHostName 2>/dev/null || uname -n)
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

say() {
  echo "gate volumes: $*" >&2
}
# A message that docker printed, on the lines after a status line.
indent() {
  [ -z "$1" ] || printf '%s\n' "$1" | sed 's/^/    /' >&2
}
# One line: the lines of a message joined by spaces.
flat() {
  printf '%s\n' "$1" | tr '\n' ' ' | sed 's/[[:space:]]*$//'
}
in_use() {
  [ -n "$(docker ps -q --filter "volume=$1")" ]
}
# The names of the volumes with a label (`key` or `key=value`). Fails when
# docker cannot list them.
volumes() {
  docker volume ls -q --filter "label=$1" 2>/dev/null
}
# Calls `$1 <id> <lock dir>` for every record of this host. A record that is
# still empty is being written by a hold that is starting, and is skipped.
each_record() {
  for file in "$records"/*; do
    text=$(cat "$file" 2>/dev/null) || continue
    [ "$(printf '%s\n' "$text" | sed -n 2p)" = "$host" ] || continue
    "$1" "${file##*/}" "$(printf '%s\n' "$text" | sed -n 1p)"
  done
}
# True while the lock dir $2 still belongs to the hold $1.
held() {
  [ "$(cat "$2/id" 2>/dev/null)" = "$1" ]
}

# Removes the stopped containers (created or exited) that mount a volume. A
# `docker run --rm` interrupted before it started leaves one, and it keeps the
# volume from being removed. Only for the volume of an ended hold: a live gate
# may create a container at any time. Always
# returns 0: when docker fails here, the removal of the volume reports it.
remove_stopped() {
  stopped=$(docker ps -aq --filter "volume=$1" --filter status=created --filter status=exited 2>/dev/null) || stopped=""
  if [ -n "$stopped" ]; then docker rm $stopped >/dev/null 2>&1 || true; fi
}

# Removes the volumes of the ended hold $1, and its record when none is left.
# Calls `$2 <volume>` for a removed volume and `$3 <volume> <docker's message>`
# for one docker kept. Fails, keeping the record, when docker cannot list the
# volumes.
remove_hold() {
  list=$(volumes "$label=$1") || return 1
  left=0
  for vol in $list; do
    remove_stopped "$vol"
    if err=$(docker volume rm "$vol" 2>&1); then
      "$2" "$vol"
    else
      left=1
      "$3" "$vol" "$err"
    fi
  done
  if [ "$left" -eq 0 ]; then rm -f "$records/$1"; fi
}

ignore() {
  :
}
count_removed() {
  removed=${removed:+$removed, }$1
  count=$((count + 1))
}
reap_hold() {
  held "$1" "$2" || remove_hold "$1" count_removed ignore || true
}
# Removes the volumes of ended holds and says which ones.
reap() {
  removed=""
  count=0
  each_record reap_hold
  if [ "$count" -gt 0 ]; then
    say "removed $count left by dead gates ($removed)"
  fi
}

# Prints the image to initialise /build from, or nothing for a cold build.
deps_image() {
  if ! image=$("$here/deps-image.sh" ensure); then
    say "scripts/deps-image.sh ensure failed; building without the deps image (cold build)"
    image=""
  fi
  printf '%s' "$image"
}

# Makes a volume of the hold; changes nothing when it exists.
make_volume() {
  if ! err=$(docker volume create --label "$label=$id" "$1" 2>&1); then
    say "could not create $1"
    indent "$err"
    exit 1
  fi
}

init_build() {
  if ! err=$(docker run --rm --pull=never -v "$build:/build" "$1" true 2>&1); then
    say "could not initialise /build from $1; building without it (cold build)"
    indent "$err"
  fi
}

stuck() {
  say "could not remove $1 ($(flat "$2")); the next gate removes it once no container mounts it"
}

busy_hold() {
  if held "$1" "$2"; then
    echo "gate $1 holds volumes (lock $2)"
    exit 0
  fi
}

# `status` and `clean` note every volume of a record in `seen`, and set `unsure`
# when docker cannot list the volumes of one.
seen_volumes() {
  seen="$seen $(flat "$1") "
}

# The `command` or `started` line of the owner file of a lock dir.
owner_line() {
  value=$(sed -n "s/^$2 *: //p" "$1/owner" 2>/dev/null) || value=""
  printf '%s' "${value:-unknown}"
}

status_hold() {
  if ! list=$(volumes "$label=$1"); then
    echo "  (docker could not list the volumes of gate $1)"
    unsure=1
  fi
  seen_volumes "$list"
  for vol in $list; do
    found=1
    if held "$1" "$2"; then
      echo "  $vol  held — lock $2 (command: $(owner_line "$2" command), started: $(owner_line "$2" started)); if that gate was killed: rm -rf '$2'"
    elif in_use "$vol"; then
      echo "  $vol  ended — a running container still mounts it (docker ps --filter volume=$vol)"
    else
      echo "  $vol  ended — the next gate removes it"
    fi
  done
}

clean_removed() {
  echo "removed  volume $1"
}
clean_stuck() {
  if in_use "$1"; then
    echo "kept     volume $1 — ended — a running container still mounts it (docker ps --filter volume=$1)"
  else
    echo "kept     volume $1 — ended — $(flat "$2")"
  fi
}
clean_hold() {
  if held "$1" "$2"; then
    if list=$(volumes "$label=$1"); then
      seen_volumes "$list"
      for vol in $list; do
        echo "kept     volume $vol — held — lock $2 (make investigate:gates)"
      done
      return 0
    fi
  elif remove_hold "$1" clean_removed clean_stuck; then
    seen_volumes "$list"
    return 0
  fi
  echo "kept     gate $1 — docker could not list its volumes"
  unsure=1
}

# Calls `$1 <volume>` for every gate volume that no record names, unless a
# record's volumes could not be listed.
each_unrecorded() {
  [ "$unsure" -eq 0 ] || return 0
  for vol in $all; do
    case $seen in *" $vol "*) continue ;; esac
    "$1" "$vol"
  done
}
status_unrecorded() {
  found=1
  echo "  $1  not recorded for this user on this host — left alone (if it is yours: docker volume rm $1)"
}
clean_unrecorded() {
  echo "kept     volume $1 — not recorded for this user on this host — left alone (if it is yours: docker volume rm $1)"
}

case "${1:-}" in
  docker)
    lockdir=${SHOJIKU_GATE_LOCK_DIR:-}
    if [ "$enabled" -le 0 ] || [ -z "$lockdir" ] || [ "${2:-}" != run ]; then
      exec "$@"
    fi
    id=$SHOJIKU_GATE_ID
    build=shojiku-gate-$id-build
    target=shojiku-gate-$id-target
    image=""
    if [ ! -f "$records/$id" ]; then
      reap
      image=$(deps_image)
      mkdir -p "$records"
      if ! (set -C; printf '%s\n' "$lockdir" "$host" >"$records/$id") 2>/dev/null; then
        say "could not record this gate in $records/$id"
        exit 1
      fi
    fi
    make_volume "$build"
    make_volume "$target"
    # Set only on the first container of the hold.
    if [ -n "$image" ]; then init_build "$image"; fi
    shift 2
    exec docker run -e CARGO_BUILD_BUILD_DIR=/build -v "$build:/build" -v "$target:/repo/engine/target" "$@"
    ;;
  release)
    if [ -z "${2:-}" ]; then echo "usage: gate-volume.sh release <id>" >&2; exit 2; fi
    id=$2
    [ -f "$records/$id" ] || exit 0
    remove_hold "$id" ignore stuck || say "could not list the volumes of this gate; the next gate removes them"
    ;;
  busy)
    each_record busy_hold
    exit 1
    ;;
  status)
    if [ "$enabled" -le 0 ]; then
      echo "gate volumes: off (SHOJIKU_GATE_VOLUMES=0) — engine/target is on the bind mount"
      exit 0
    fi
    echo "gate volumes: one pair per running gate, removed when the gate ends"
    # Listed first: a volume made after this has a record by then.
    if ! all=$(volumes "$label"); then
      echo "  (docker could not list the volumes)"
      exit 0
    fi
    found=0
    seen=""
    unsure=0
    each_record status_hold
    each_unrecorded status_unrecorded
    if [ "$found" -eq 0 ] && [ "$unsure" -eq 0 ]; then echo "  (none)"; fi
    ;;
  clean)
    # The state of the target pool this script replaced (one directory per slot).
    pool_dir=${XDG_CACHE_HOME:-$HOME/.cache}/shojiku/target-pool
    all=$(volumes "$label") || all=""
    seen=""
    unsure=0
    each_record clean_hold
    each_unrecorded clean_unrecorded
    # The volumes of the earlier target pool (shojiku-target-1 to -3). A gate of
    # a checkout from before the per-gate volumes may still run, so this script
    # never writes to the state of that pool and only calls `docker volume rm`
    # for a slot without a lease. That is harmless in any order:
    # - only such a checkout makes and removes the leases;
    # - docker refuses to remove a volume that any container names, running or
    #   not (a stopped one is not removed here: a gate may have just created it);
    # - such a gate works without the volume: it looks for it with `docker volume
    #   inspect`, and `docker run -v` makes an empty one.
    # A gate that takes its lease right after the check loses its cache, once.
    for vol in $(docker volume ls -q --filter 'name=^shojiku-target-[0-9]+$' 2>/dev/null); do
      lease=$pool_dir/${vol#shojiku-target-}/lease
      if [ -d "$lease" ]; then
        echo "kept     volume $vol — a gate of a checkout from before per-gate volumes leased it; if none runs: rm -rf '$lease'"
        continue
      fi
      if err=$(docker volume rm "$vol" 2>&1); then
        echo "removed  volume $vol (the target pool of the layout before per-gate volumes)"
      else
        echo "kept     volume $vol — $(flat "$err")"
      fi
    done
    if [ -d "$pool_dir" ]; then
      echo "kept     directory $pool_dir — the state of the earlier target pool; once no checkout from before per-gate volumes runs a gate: rm -rf '$pool_dir'"
    fi
    ;;
  *)
    echo "usage: gate-volume.sh docker run <args...> | release <id> | status | busy | clean" >&2
    exit 2
    ;;
esac
