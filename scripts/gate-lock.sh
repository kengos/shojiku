#!/bin/sh
# One gate at a time, per working tree.
#
# Two gates running in ONE tree corrupt each other: they share one cargo target,
# and the tell is a cargo error blaming a test rather than your code ("the
# binary the runner was about to execute was deleted underneath it"). That is
# easy to hit from an agent harness, where a "quick" second command lands while
# a long gate is still going in the background.
#
# The lock is keyed by WORKING TREE, not by machine: separate worktrees may run
# gates in parallel, which is the whole point of isolating a parallel session
# in a worktree. Their cargo builds do not collide either: the engine
# containers of one hold share two volumes that only this hold uses
# (scripts/gate-volume.sh), and this script removes them when the hold ends.
#
#   scripts/gate-lock.sh <command> [args...]
#
# Re-entrant: a nested gate (`make quiet T=verify` invoking `make verify`)
# inherits the hold through SHOJIKU_GATE_HELD and does not deadlock.
#
# SHOJIKU_GATE_DIR puts the marker somewhere shared, so `ls` shows every
# running gate across every worktree at once. It defaults to a path inside
# this tree, which needs no configuration and still locks correctly.
set -eu

if [ "${SHOJIKU_GATE_HELD:-}" = "1" ]; then
  exec "$@"
fi

tree_root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
# A stable, filesystem-safe id for this working tree.
tree_id=$(printf '%s' "$tree_root" | tr '/ ' '__' | sed 's/^_*//')
gate_dir="${SHOJIKU_GATE_DIR:-$tree_root/.make-logs/gates}"
mkdir -p "$gate_dir"
# Absolute: gate-volume.sh writes the lock dir into a record that another
# working tree reads.
case $gate_dir in /*) ;; *) gate_dir=$PWD/$gate_dir ;; esac
lock="$gate_dir/$tree_id.running"

# mkdir is atomic on POSIX filesystems: exactly one racer creates it.
if ! mkdir "$lock" 2>/dev/null; then
  echo "another gate is already running in this working tree:" >&2
  if [ -f "$lock/owner" ]; then
    sed 's/^/  /' "$lock/owner" >&2
  else
    echo "  (no owner recorded — the holder may have died mid-write)" >&2
  fi
  echo >&2
  echo "  Wait for it, or if you are certain nothing is running:" >&2
  echo "    rm -rf '$lock'" >&2
  exit 1
fi

{
  echo "command : $*"
  echo "pid     : $$"
  echo "started : $(date '+%Y-%m-%d %H:%M:%S')"
  echo "tree    : $tree_root"
} > "$lock/owner"

# The id of this hold, not used by any other: gate-volume.sh names the volumes
# after it, and reads the file `id` to tell whether this hold still exists. The
# random part keeps two pid namespaces that share a daemon apart.
random=$(od -An -N4 -tx4 /dev/urandom | tr -d ' \n')
SHOJIKU_GATE_ID=$(date -u '+%Y%m%dT%H%M%S')-$$-$random
echo "$SHOJIKU_GATE_ID" > "$lock/id"

# The nested commands find this hold through these.
SHOJIKU_GATE_HELD=1
SHOJIKU_GATE_LOCK_DIR=$lock
export SHOJIKU_GATE_HELD SHOJIKU_GATE_LOCK_DIR SHOJIKU_GATE_ID

# Release on every exit path, including SIGINT/SIGTERM — a Ctrl-C'd gate that
# left its lock behind would block the tree until someone read this file. The
# gate volumes go first, while the lock dir still says that this hold exists.
# The volumes are those of this hold's own id, and the lock dir is removed only
# while it still carries that id: after a removal by hand, the dir at the same
# path is the next gate's lock.
release() {
  "$(dirname "$0")/gate-volume.sh" release "$SHOJIKU_GATE_ID" || true
  if [ "$(cat "$lock/id" 2>/dev/null)" = "$SHOJIKU_GATE_ID" ]; then
    rm -rf "$lock"
  fi
}
# A signal only exits: the EXIT trap releases, once.
trap 'release' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

"$@"
