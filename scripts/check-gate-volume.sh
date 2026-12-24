#!/bin/sh
# Self-test for scripts/gate-volume.sh, which makes and removes the cargo build
# volumes of one gate, together with scripts/gate-lock.sh (the id of a hold) and
# scripts/docker-clean.sh.
#
#   scripts/check-gate-volume.sh
#   CHECK_SH=/bin/dash scripts/check-gate-volume.sh     (the shell under test)
#
# It runs copies of the scripts next to an emulation of scripts/deps-image.sh,
# against an emulation of `docker` (scripts/fixtures/gate-volume-stubs/docker),
# which is placed first on PATH and answers from one state file. Every case
# compares the WHOLE standard output, the WHOLE standard error, the log of every
# docker and deps-image.sh call (one line per call, in order), the volumes, the
# containers and the records of gates left afterwards, and the exit status. An
# empty expectation means no byte at all. The expected text is literal. The only
# values replaced at run time are the pid of a gate-lock.sh the case starts
# (written GATE) and the temporary directory (written TMP). The clock, the host
# name (host-a, or $STUB_LOCAL_HOST as macOS's `scutil` gives it) and the random
# part of a hold id are fixed by emulated `date`, `uname`, `scutil` and `od`.
#
# No Docker, no network. POSIX sh; the cases are independent except where a case
# sets `keep=1` to continue from the state the case before left.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
stubs=$root/scripts/fixtures/gate-volume-stubs
tmp=$(mktemp -d)
# The physical path, which is what the scripts see (no PWD in their environment).
tmp=$(cd "$tmp" && pwd -P)
trap 'exit 1' INT TERM
trap 'rm -rf "${tmp:?}"' EXIT

# The shell the script under test runs in (a symlink named sh in the command
# directory below).
shell=${CHECK_SH:-$(command -v sh)}

# A directory of commands that holds only the tools the scripts and the docker
# emulation use, so a docker installed on this machine is never found.
mkdir "$tmp/bin" "$tmp/scripts" "$tmp/home" "$tmp/work" "$tmp/work2"
for tool in dirname sed tr cat rm grep mv mkdir mktemp sort; do
    ln -s "$(command -v "$tool")" "$tmp/bin/$tool"
done
ln -s "$shell" "$tmp/bin/sh"
ln -s "$stubs/docker" "$tmp/bin/docker"
# A clock that stands still for the id of a hold, so the id can be written literally.
real_date=$(command -v date)
cat >"$tmp/bin/date" <<EOF
#!/bin/sh
if [ "\$*" = "-u +%Y%m%dT%H%M%S" ]; then echo 20261223T010203; else exec "$real_date" "\$@"; fi
EOF
cat >"$tmp/bin/uname" <<'EOF'
#!/bin/sh
[ "$*" = -n ] || exit 2
echo host-a
EOF
# The host name macOS keeps across networks; without STUB_LOCAL_HOST it fails,
# as the command is missing elsewhere.
cat >"$tmp/bin/scutil" <<'EOF'
#!/bin/sh
[ "$*" = "--get LocalHostName" ] || exit 2
[ -n "${STUB_LOCAL_HOST:-}" ] || { echo "scutil: not found" >&2; exit 1; }
echo "$STUB_LOCAL_HOST"
EOF
# The random part of the id, printed with the blanks the real od prints.
cat >"$tmp/bin/od" <<'EOF'
#!/bin/sh
[ "$*" = "-An -N4 -tx4 /dev/urandom" ] || exit 2
echo " 0a1b2c3d"
EOF
chmod +x "$tmp/bin/date" "$tmp/bin/uname" "$tmp/bin/scutil" "$tmp/bin/od"
cp "$root/scripts/gate-volume.sh" "$root/scripts/gate-lock.sh" "$root/scripts/docker-clean.sh" "$tmp/scripts/"
# The emulation of scripts/deps-image.sh: it logs its call, prints
# $STUB_ENSURE_ERR on standard error, $STUB_IMAGE on standard output, and exits
# with $STUB_ENSURE_EXIT (default 0).
cat >"$tmp/scripts/deps-image.sh" <<'EOF'
#!/bin/sh
echo "deps-image.sh $*" >>"$STUB_LOG"
[ -z "${STUB_ENSURE_ERR:-}" ] || echo "$STUB_ENSURE_ERR" >&2
[ -z "${STUB_IMAGE:-}" ] || echo "$STUB_IMAGE"
exit "${STUB_ENSURE_EXIT:-0}"
EOF
chmod +x "$tmp/scripts/deps-image.sh"

img=ghcr.io/kengos/shojiku-deps:0123456789abcdef
tc=ghcr.io/kengos/shojiku-toolchain@sha256:aaaa
records=$tmp/home/.cache/shojiku/gates
pool=$tmp/home/.cache/shojiku/target-pool

# cur is the hold that runs; old, old2 and other are earlier or parallel holds.
cur=20261223T010203-100
old=20261222T000000-200
old2=20261222T000000-300
other=20261223T000000-400
L=$tmp/lock
L2=$tmp/lock2

lines() {
    first=1
    for l in "$@"; do
        if [ "$first" -eq 1 ]; then printf '%s' "$l"; else printf '\n%s' "$l"; fi
        first=0
    done
}
# The names of the two volumes of a hold.
vb() { printf 'shojiku-gate-%s-build' "$1"; }
vt() { printf 'shojiku-gate-%s-target' "$1"; }
names() { printf '%s %s' "$(vb "$1")" "$(vt "$1")"; }
# State lines: the two volumes of a hold, a volume without a label, a container.
pair() { lines "volume $(vb "$1") io.shojiku.gate=$1 empty" "volume $(vt "$1") io.shojiku.gate=$1 empty"; }
vol() { printf 'volume %s - empty' "$1"; }
con() { printf 'container %s %s %s' "$1" "$2" "$3"; }
# The name gate-lock.sh gives the lock of a working tree.
lock_name() { printf '%s.running' "$(printf '%s' "$1" | tr '/ ' '__' | sed 's/^_*//')"; }

# The calls of the scripts, as the emulations log them.
l_ls() { printf 'docker volume ls -q --filter label=io.shojiku.gate=%s' "$1"; }
l_all="docker volume ls -q --filter label=io.shojiku.gate"
l_ps() { printf 'docker ps -q --filter volume=%s' "$1"; }
l_stp() { printf 'docker ps -aq --filter volume=%s --filter status=created --filter status=exited' "$1"; }
l_vrm() { printf 'docker volume rm %s' "$1"; }
# The removal of one volume that no stopped container mounts.
rm1() { lines "$(l_stp "$1")" "$(l_vrm "$1")"; }
# The removal of both volumes of an ended hold.
reaped() { lines "$(l_ls "$1")" "$(rm1 "$(vb "$1")")" "$(rm1 "$(vt "$1")")"; }
l_ens="deps-image.sh ensure"
l_cr() { printf 'docker volume create --label io.shojiku.gate=%s %s' "$1" "$2"; }
made() { lines "$(l_cr "$1" "$(vb "$1")")" "$(l_cr "$1" "$(vt "$1")")"; }
l_init() { printf 'docker run --rm --pull=never -v %s:/build %s true' "$(vb "$1")" "$img"; }
l_run() { printf 'docker run -e CARGO_BUILD_BUILD_DIR=/build -v %s:/build -v %s:/repo/engine/target --rm %s sh -euc build' "$(vb "$1")" "$(vt "$1")" "$tc"; }
l_plain="docker run --rm $tc sh -euc build"
l_leg="docker volume ls -q --filter name=^shojiku-target-[0-9]+\$"

failed=0
count=0
# Set before a case, reset after it:
#   script, args  the script (under $tmp/scripts) and its arguments
#   volumes_on    the value of SHOJIKU_GATE_VOLUMES
#   lock          1: the lock dir of the hold that runs exists, with its id
#                 (SHOJIKU_GATE_LOCK_DIR and SHOJIKU_GATE_ID are set)
#   recs_before   the records before the run, one `<id> <lock dir> [<host>]` per
#                 line; without a host, the record is of this host (host-a)
#   lock2_id      the id in a second lock dir ($L2); empty: it does not exist
#   keep          1: keep the state, the records and the lock dirs as they are
#   with_pool     1: the state directory of the earlier target pool exists
#                 under pool_base
#   leases        slots of that pool that are leased
# Every case expects the state directory of that pool to be the same after the
# run as before it: not written, not removed, and not created.
default_args="docker run --rm $tc sh -euc build"
reset() {
    script=gate-volume.sh
    args=$default_args
    volumes_on=1
    lock=1
    recs_before=""
    lock2_id=""
    keep=0
    with_pool=0
    pool_base=$tmp/home/.cache
    leases=""
}
reset

# Removes everything a case leaves behind.
# Every path and every file content under the state directory of the earlier
# pool, or `absent`.
pool_state() {
    if [ -d "$pool_base/shojiku/target-pool" ]; then
        find "$pool_base/shojiku/target-pool" | sort
        find "$pool_base/shojiku/target-pool" -type f -exec cat {} +
    else
        echo absent
    fi
}

fresh() {
    rm -rf "${L:?}" "${L2:?}" "${tmp:?}/home/.cache" "${tmp:?}/xdg" "${tmp:?}/gates"
    rm -f "${tmp:?}"/state* "${tmp:?}/gate-pid"
}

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
# Replaces GATE and TMP in an expected text.
real() {
    printf '%s' "$1" | sed "s/GATE/$gp/g; s|TMP|$tmp|g"
}
# The volumes of the state file, sorted, a full one with `+`; then the containers.
left_volumes() {
    sed -n 's/^volume \([^ ]*\) .* full$/\1+/p; s/^volume \([^ ]*\) .* empty$/\1/p' "$tmp/state" | sort | tr '\n' ' ' | sed 's/ $//'
}
left_containers() {
    sed -n 's/^container \([^ ]*\) .*/\1/p' "$tmp/state" | sort | tr '\n' ' ' | sed 's/ $//'
}
# Each record as `<id>=<lock dir>`, with `@<host>` when its second line is not
# host-a. An empty or unreadable one is `<id>=`.
left_records() {
    for r in "$records"/*; do
        [ -e "$r" ] || [ -L "$r" ] || continue
        text=$(cat "$r" 2>/dev/null) || text=""
        if [ -n "$text" ]; then
            on=$(sed -n '2,$p' "$r")
            text=$(sed -n 1p "$r")
            [ "$on" = host-a ] || text="$text@$on"
        fi
        printf '%s=%s\n' "${r##*/}" "$text"
    done
}
# pass <name> / flunk <name>: a check outside case_.
pass() {
    count=$((count + 1))
    echo "PASS $1"
}
flunk() {
    count=$((count + 1))
    failed=$((failed + 1))
    echo "FAIL $1" >&2
}

# case_ <name> <status> <stdout> <stderr> <log> <state before> <volumes after>
#       <containers after> <records after, `<id>=<lock dir>` lines> [VAR=value ...]
case_() {
    name=$1
    want_status=$2
    want_out=$3
    want_err=$4
    want_log=$5
    state=$6
    want_vols=$7
    want_cons=$8
    want_recs=$9
    shift 9
    if [ "$keep" -eq 0 ]; then
        fresh
        printf '%s\n' "$state" >"$tmp/state"
        if [ "$lock" -eq 1 ]; then
            mkdir "$L"
            echo "$cur" >"$L/id"
        fi
        if [ -n "$lock2_id" ]; then
            mkdir "$L2"
            echo "$lock2_id" >"$L2/id"
        fi
        if [ -n "$recs_before" ]; then
            mkdir -p "$records"
            printf '%s\n' "$recs_before" | while read -r id path on; do
                printf '%s\n%s\n' "$path" "${on:-host-a}" >"$records/$id"
            done
        fi
    fi
    if [ "$with_pool" -eq 1 ]; then
        mkdir -p "$pool_base/shojiku/target-pool/1"
        echo x >"$pool_base/shojiku/target-pool/1/last-tree"
    fi
    for k in $leases; do
        mkdir -p "$pool_base/shojiku/target-pool/$k/lease"
    done
    had_pool=$(pool_state)
    : >"$tmp/log"
    rm -f "${tmp:?}/state.calls" "${tmp:?}/gate-pid"
    lock_env=""
    [ "$lock" -eq 0 ] || lock_env="SHOJIKU_GATE_LOCK_DIR=$L SHOJIKU_GATE_ID=$cur"
    start_dir=$PWD
    cd "$tmp/work"
    set +e
    # dash applies the redirections of a simple command in the shell that runs
    # this self-test, before it forks, and prints "Killed" for a child that died
    # from SIGKILL while they are still in place. In a subshell they apply to the
    # subshell only, so that message goes to the standard error of this self-test
    # and not to $tmp/err.
    # shellcheck disable=SC2086 # one word per argument and per variable
    (exec env -i PATH="$tmp/bin" HOME="$tmp/home" SHOJIKU_GATE_VOLUMES="$volumes_on" \
        SHOJIKU_GATE_DIR="$tmp/gates" $lock_env \
        STUB_STATE="$tmp/state" STUB_LOG="$tmp/log" GATE_PID_FILE="$tmp/gate-pid" "$@" \
        "$tmp/bin/sh" "$tmp/scripts/$script" $args >"$tmp/out" 2>"$tmp/err")
    status=$?
    set -e
    cd "$start_dir"
    gp=GATE
    [ ! -f "$tmp/gate-pid" ] || gp=$(cat "$tmp/gate-pid")
    ok=1
    [ "$status" -eq "$want_status" ] || ok=0
    same "$tmp/out" "$(real "$want_out")" || ok=0
    same "$tmp/err" "$(real "$want_err")" || ok=0
    same "$tmp/log" "$(real "$want_log")" || ok=0
    have_vols=$(left_volumes)
    want_vols=$(real "$want_vols" | tr ' ' '\n' | sort | tr '\n' ' ' | sed 's/^ *//; s/ $//')
    [ "$have_vols" = "$want_vols" ] || ok=0
    have_cons=$(left_containers)
    [ "$have_cons" = "$want_cons" ] || ok=0
    have_recs=$(left_records)
    want_recs=$(real "$want_recs")
    [ "$have_recs" = "$want_recs" ] || ok=0
    have_pool=$(pool_state)
    if [ "$have_pool" != "$had_pool" ]; then
        ok=0
        printf 'the state of the earlier pool changed:\n%s\nbefore:\n%s\n' "$have_pool" "$had_pool" >&2
    fi
    if [ "$ok" -eq 1 ]; then
        pass "$name"
    else
        flunk "$name: status $status (want $want_status)"
        printf 'stdout:\n%s\nexpected:\n%s\n' "$(cat "$tmp/out")" "$(real "$want_out")" >&2
        printf 'stderr:\n%s\nexpected:\n%s\n' "$(cat "$tmp/err")" "$(real "$want_err")" >&2
        printf 'log:\n%s\nexpected:\n%s\n' "$(cat "$tmp/log")" "$(real "$want_log")" >&2
        printf 'volumes: %s\nexpected: %s\n' "$have_vols" "$want_vols" >&2
        printf 'containers: %s\nexpected: %s\n' "$have_cons" "$want_cons" >&2
        printf 'records:\n%s\nexpected:\n%s\n' "$have_recs" "$want_recs" >&2
    fi
    reset
}

# ---- outside a gate lock, or with the volumes off ------------------------------------

lock=0
case_ "outside a gate lock docker runs unchanged" 0 "engine container" "" "$l_plain" "" "" "" ""

volumes_on=0
case_ "SHOJIKU_GATE_VOLUMES=0 runs docker unchanged" 0 "engine container" "" "$l_plain" "" "" "" ""

args="docker info"
case_ "a docker command that is not run is not touched" 0 "" "" "docker info" "" "" "" ""

lock=0
case_ "outside a gate lock the exit status of docker is kept" 7 "engine container" "" "$l_plain" "" "" "" "" STUB_RUN_EXIT=7

volumes_on=""
case_ "an empty SHOJIKU_GATE_VOLUMES is off" 0 "engine container" "" "$l_plain" "" "" "" ""

# ---- the containers of one hold ----------------------------------------------------

case_ "first container: the record and the volumes are made and /build is initialised" 0 \
    "engine container" "deps image 0123456789abcdef — local" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_init $cur)" "$(l_run $cur)")" \
    "image $img" "$(vb $cur)+ $(vt $cur)" "" "$cur=$L" \
    STUB_IMAGE="$img" STUB_ENSURE_ERR="deps image 0123456789abcdef — local"

keep=1
case_ "second container: the volumes are created again (a no-op), nothing is initialised" 0 \
    "engine container" "" "$(lines "$(made $cur)" "$(l_run $cur)")" "" "$(vb $cur)+ $(vt $cur)" "" "$cur=$L" \
    STUB_IMAGE="$img"

keep=1
args="docker run --rm -w /repo/engine $tc sh -euc test"
case_ "second container: the exit status of the container is kept" 3 \
    "engine container" "" \
    "$(lines "$(made $cur)" "docker run -e CARGO_BUILD_BUILD_DIR=/build -v $(vb $cur):/build -v $(vt $cur):/repo/engine/target --rm -w /repo/engine $tc sh -euc test")" \
    "" "$(vb $cur)+ $(vt $cur)" "" "$cur=$L" STUB_RUN_EXIT=3

case_ "no deps image (cold build): the volumes are made and /build stays empty" 0 \
    "engine container" "deps image 0123456789abcdef unavailable — building without it (cold build)" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "$cur=$L" \
    STUB_ENSURE_ERR="deps image 0123456789abcdef unavailable — building without it (cold build)"

case_ "the initialisation fails: one line and the message, the gate continues" 0 \
    "engine container" \
    "$(lines "gate volumes: could not initialise /build from $img; building without it (cold build)" \
        "    docker: Error response from daemon: No such image: $img")" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_init $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "$cur=$L" STUB_IMAGE="$img"

case_ "ensure fails: its image is not used, the gate continues" 0 \
    "engine container" "gate volumes: scripts/deps-image.sh ensure failed; building without the deps image (cold build)" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "image $img" "$(names $cur)" "" "$cur=$L" STUB_IMAGE="$img" STUB_ENSURE_EXIT=1

case_ "the first volume cannot be made: the gate stops with docker's message" 1 \
    "" "$(lines "gate volumes: could not create $(vb $cur)" "    Error response from daemon: call 1 failed" "    second line of the message")" \
    "$(lines "$l_ens" "$(l_cr $cur "$(vb $cur)")")" \
    "" "" "" "$cur=$L" STUB_FAIL_CALLS=1

case_ "the second volume cannot be made: the record stays for the release" 1 \
    "" "$(lines "gate volumes: could not create $(vt $cur)" "    Error response from daemon: call 2 failed" "    second line of the message")" \
    "$(lines "$l_ens" "$(made $cur)")" \
    "" "$(vb $cur)" "" "$cur=$L" STUB_FAIL_CALLS=2

keep=1
case_ "the next container of that hold creates the missing volume, with the label" 0 \
    "engine container" "" \
    "$(lines "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "$cur=$L"
if grep -qxF "volume $(vt $cur) io.shojiku.gate=$cur empty" "$tmp/state"; then
    pass "the volume created by the next container carries the label"
else
    flunk "the label of the volume created by the next container"
fi

keep=1
args="release $cur"
case_ "release then removes both volumes and the record" 0 "" "" "$(reaped $cur)" "" "" "" ""

keep=1
case_ "a later container of a hold: a volume cannot be created, the gate stops before the run" 1 \
    "" "$(lines "gate volumes: could not create $(vb $cur)" "    Error response from daemon: call 1 failed" "    second line of the message")" \
    "$(lines "$l_ens" "$(l_cr $cur "$(vb $cur)")")" \
    "" "" "" "$cur=$L" STUB_FAIL_CALLS=1

# A record path that is taken: a link to a file that does not exist is not a
# file, and `set -C` refuses to write through it.
fresh
mkdir -p "$records" "$L"
echo "$cur" >"$L/id"
ln -s "$tmp/work/not-there" "$records/$cur"
: >"$tmp/state"
keep=1
case_ "a record path that is already taken stops the gate before any volume is made" 1 \
    "" "gate volumes: could not record this gate in TMP/home/.cache/shojiku/gates/$cur" \
    "$l_ens" "" "" "" "$cur="

case_ "an empty XDG_CACHE_HOME is the same as an unset one for the records" 0 "engine container" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "$cur=$L" XDG_CACHE_HOME=

case_ "the records are under XDG_CACHE_HOME when it is set" 0 "engine container" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "" XDG_CACHE_HOME="$tmp/xdg"
if [ "$(cat "$tmp/xdg/shojiku/gates/$cur")" = "$(lines "$L" host-a)" ]; then
    pass "the record written under XDG_CACHE_HOME holds the lock dir and the host"
else
    flunk "the record under XDG_CACHE_HOME"
fi

# ---- what the start of a gate removes ------------------------------------------------

gone=$tmp/no-lock

recs_before="$old $gone"
case_ "a hold whose lock dir is gone has ended: its volumes and record are removed" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old), $(vt $old))" \
    "$(lines "$(reaped $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old)" "$(names $cur)" "" "$cur=$L"

recs_before="$old $L2"
lock2_id=$other
case_ "a lock dir that now has another id: the recorded hold has ended" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old), $(vt $old))" \
    "$(lines "$(reaped $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old)" "$(names $cur)" "" "$cur=$L"

recs_before="$other $L2"
lock2_id=$other
case_ "a held hold (another worktree, or a killed gate whose lock stays) is not touched" 0 \
    "engine container" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $other)" "$(names $cur) $(names $other)" "" "$(lines "$other=$L2" "$cur=$L")"

case_ "a volume that no record names (another user's, or an older layout) is never removed" 0 \
    "engine container" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(lines "$(pair $old)" "$(vol shojiku-gate-99-build)")" "$(names $cur) $(names $old) shojiku-gate-99-build" "" "$cur=$L"

recs_before="$old $gone host-b"
case_ "a hold recorded on another host is not touched" 0 \
    "engine container" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old)" "$(names $cur) $(names $old)" "" "$(lines "$old=$gone@host-b" "$cur=$L")"

# A record that cannot be read (a directory) and one that is still empty, each
# before an ended hold in the order of the records.
unread=20261221T000000-100
fresh
mkdir -p "$records/$unread" "$L"
echo "$cur" >"$L/id"
: >"$records/$old"
printf '%s\nhost-a\n' "$gone" >"$records/$old2"
pair "$old" >"$tmp/state"
printf '\n%s\n' "$(pair "$old2")" >>"$tmp/state"
keep=1
case_ "a record that cannot be read, or is still empty (being written), is skipped" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old2), $(vt $old2))" \
    "$(lines "$(reaped $old2)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur) $(names $old)" "" "$(lines "$unread=" "$old=" "$cur=$L")"

recs_before="$old $gone"
case_ "stopped containers that mount an ended hold's volume are removed first" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old), $(vt $old))" \
    "$(lines "$(l_ls $old)" "$(l_stp "$(vb $old)")" "docker rm c2 c1" "$(l_vrm "$(vb $old)")" "$(rm1 "$(vt $old)")" \
        "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(lines "$(pair $old)" "$(con c1 created "$(vb $old)")" "$(con c2 exited "$(vb $old)")")" "$(names $cur)" "" "$cur=$L"

recs_before="$old $gone"
case_ "a running container: docker refuses the removal, the record is kept, nothing is said" 0 \
    "engine container" "" \
    "$(lines "$(reaped $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(lines "$(pair $old)" "$(con c1 running "$(vb $old),$(vt $old)")")" "$(names $cur) $(names $old)" "c1" \
    "$(lines "$old=$gone" "$cur=$L")"

recs_before="$old $gone"
case_ "one volume cannot be removed: the other goes and the record is kept" 0 \
    "engine container" "gate volumes: removed 1 left by dead gates ($(vt $old))" \
    "$(lines "$(reaped $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old)" "$(names $cur) $(vb $old)" "" "$(lines "$old=$gone" "$cur=$L")" \
    STUB_FAIL_CALLS=3

recs_before="$old $gone"
case_ "docker cannot list the volumes of an ended hold: its record is kept" 0 \
    "engine container" "" \
    "$(lines "$(l_ls $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old)" "$(names $cur) $(names $old)" "" "$(lines "$old=$gone" "$cur=$L")" \
    STUB_FAIL_CALLS=1

recs_before="$old $gone"
case_ "docker cannot list the stopped containers: the removal of the volumes goes on" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old), $(vt $old))" \
    "$(lines "$(reaped $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old)" "$(names $cur)" "" "$cur=$L" STUB_FAIL_CALLS=2

recs_before="$old $gone"
case_ "a stopped container cannot be removed: its volume stays and the gate goes on" 0 \
    "engine container" "gate volumes: removed 1 left by dead gates ($(vt $old))" \
    "$(lines "$(l_ls $old)" "$(l_stp "$(vb $old)")" "docker rm c1" "$(l_vrm "$(vb $old)")" "$(rm1 "$(vt $old)")" \
        "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(lines "$(pair $old)" "$(con c1 exited "$(vb $old)")")" "$(names $cur) $(vb $old)" "c1" \
    "$(lines "$old=$gone" "$cur=$L")" STUB_FAIL_CALLS=3

recs_before="$(lines "$old $gone" "$old2 $gone")"
case_ "a record without volumes is just removed; the next ended hold is removed too" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old2), $(vt $old2))" \
    "$(lines "$(l_ls $old)" "$(reaped $old2)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(pair $old2)" "$(names $cur)" "" "$cur=$L"

recs_before="$old $gone"
case_ "the daemon is unreachable: the record is kept and the gate stops at the first volume" 1 \
    "" "$(lines "gate volumes: could not create $(vb $cur)" "    failed to connect to the docker API at unix:///var/run/docker.sock")" \
    "$(lines "$(l_ls $old)" "$l_ens" "$(l_cr $cur "$(vb $cur)")")" \
    "$(pair $old)" "$(names $old)" "" "$(lines "$old=$gone" "$cur=$L")" STUB_DOWN=1

recs_before="$(lines "$old $gone mac-b" "$old2 $gone host-a")"
case_ "the host is the LocalHostName of macOS when scutil gives one" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb $old), $(vt $old))" \
    "$(lines "$(reaped $old)" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "$(lines "$(pair $old)" "$(pair $old2)")" "$(names $cur) $(names $old2)" "" "$(lines "$old2=$gone" "$cur=$L@mac-b")" \
    STUB_LOCAL_HOST=mac-b

# ---- a TERM sent to the pid of the script -------------------------------------------

# make sends TERM to the pid of its recipe's child, which is this script: the
# script has become `docker`, so docker receives it and stops the container.
cat >"$tmp/scripts/with-pid.sh" <<EOF
#!/bin/sh
echo \$\$ >"$tmp/script-pid"
exec "$tmp/bin/sh" "$tmp/scripts/gate-volume.sh" "\$@"
EOF
script=with-pid.sh
case_ "a TERM sent to the pid of the script reaches docker" 143 "" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)" "the engine container received TERM")" \
    "" "$(names $cur)" "" "$cur=$L" STUB_TERM_PID="$tmp/script-pid"

# ---- release -----------------------------------------------------------------------

args="release $cur"
recs_before="$cur $L"
case_ "release removes the volumes of the hold and its record" 0 "" "" \
    "$(reaped $cur)" "$(lines "$(pair $cur)" "$(pair $old)")" "$(names $old)" "" ""

args="release $cur"
case_ "release without a record does nothing" 0 "" "" "" "$(pair $old)" "$(names $old)" "" ""

args="release $cur"
recs_before="$(lines "$cur $L" "$other $L")"
case_ "release removes only the hold it names, whatever the id in the lock dir" 0 "" "" \
    "$(reaped $cur)" "$(lines "$(pair $cur)" "$(pair $other)")" "$(names $other)" "" "$other=$L"

# The environment carries the id of another hold ($cur): the argument decides.
args="release $other"
recs_before="$(lines "$cur $L" "$other $L")"
case_ "release takes the id from its argument, not from the environment" 0 "" "" \
    "$(reaped $other)" "$(lines "$(pair $cur)" "$(pair $other)")" "$(names $cur)" "" "$cur=$L"

args="release $cur"
recs_before="$cur $L"
case_ "release: a volume a running container mounts is reported and the record is kept" 0 "" \
    "gate volumes: could not remove $(vb $cur) (Error response from daemon: remove $(vb $cur): volume is in use - [c1]); the next gate removes it once no container mounts it" \
    "$(reaped $cur)" "$(lines "$(pair $cur)" "$(con c1 running "$(vb $cur)")")" "$(vb $cur)" "c1" "$cur=$L"

args="release $cur"
recs_before="$cur $L"
case_ "release: docker cannot list the volumes: one line, the record is kept" 0 "" \
    "gate volumes: could not list the volumes of this gate; the next gate removes them" \
    "$(l_ls $cur)" "$(pair $cur)" "$(names $cur)" "" "$cur=$L" STUB_FAIL_CALLS=1

args="release $cur"
recs_before="$cur $L"
case_ "release: a message of docker with two lines is printed on one line" 0 "" \
    "gate volumes: could not remove $(vb $cur) (Error response from daemon: call 3 failed second line of the message); the next gate removes it once no container mounts it" \
    "$(reaped $cur)" "$(pair $cur)" "$(vb $cur)" "" "$cur=$L" STUB_FAIL_CALLS=3

args="release"
case_ "release without an id is a usage error" 2 "" "usage: gate-volume.sh release <id>" "" "" "" "" ""

# ---- busy -------------------------------------------------------------------------

args="busy"
recs_before="$(lines "$old $gone" "$other $L2")"
lock2_id=$other
case_ "busy: a held record, after an ended one; docker is not called" 0 \
    "gate $other holds volumes (lock TMP/lock2)" "" "" "" "" "" "$(lines "$old=$gone" "$other=$L2")"

args="busy"
recs_before="$old $gone"
case_ "busy: an ended record holds nothing" 1 "" "" "" "$(pair $old)" "$(names $old)" "" "$old=$gone"

args="busy"
recs_before="$old $L2 host-b"
lock2_id=$old
case_ "busy: a record of another host holds nothing here" 1 "" "" "" "" "" "" "$old=$L2@host-b"

args="busy"
case_ "busy: no record holds nothing" 1 "" "" "" "" "" "" ""

# ---- status -----------------------------------------------------------------------

head_line="gate volumes: one pair per running gate, removed when the gate ends"

args="status"
volumes_on=0
case_ "status: off" 0 "gate volumes: off (SHOJIKU_GATE_VOLUMES=0) — engine/target is on the bind mount" "" "" "" "" "" ""

args="status"
case_ "status: no gate volume" 0 "$(lines "$head_line" "  (none)")" "" "$l_all" \
    "$(vol shojiku-target-1)" "shojiku-target-1" "" ""

x=shojiku-gate-x-build
x_line="volume $x io.shojiku.gate=x empty"
# A volume no record names whose name is the start of a recorded one.
p=shojiku-gate-$other
p_line="volume $p io.shojiku.gate=x empty"
unrecorded() { printf '%s  not recorded for this user on this host — left alone (if it is yours: docker volume rm %s)' "$1" "$1"; }

args="status"
recs_before="$old $gone host-b"
case_ "status: the volumes of a hold recorded on another host are not recorded here" 0 \
    "$(lines "$head_line" "  $(unrecorded "$(vb $old)")" "  $(unrecorded "$(vt $old)")")" "" "$l_all" \
    "$(pair $old)" "$(names $old)" "" "$old=$gone@host-b"

args="status"
case_ "status: only volumes that no record names" 0 \
    "$(lines "$head_line" "  $(unrecorded $x)")" "" "$l_all" "$x_line" "$x" "" ""

args="status"
recs_before="$(lines "$old $gone" "$old2 $gone" "$other $L2")"
lock2_id=$other
case_ "status: held, ended with a container, ended, and not recorded" 0 \
    "$(lines "$head_line" \
        "  $(vb $old)  ended — a running container still mounts it (docker ps --filter volume=$(vb $old))" \
        "  $(vt $old)  ended — the next gate removes it" \
        "  $(vb $old2)  ended — the next gate removes it" \
        "  $(vt $old2)  ended — the next gate removes it" \
        "  $(vb $other)  held — lock TMP/lock2 (command: unknown, started: unknown); if that gate was killed: rm -rf 'TMP/lock2'" \
        "  $(vt $other)  held — lock TMP/lock2 (command: unknown, started: unknown); if that gate was killed: rm -rf 'TMP/lock2'" \
        "  $(unrecorded $p)" \
        "  $(unrecorded $x)")" \
    "" \
    "$(lines "$l_all" \
        "$(l_ls $old)" "$(l_ps "$(vb $old)")" "$(l_ps "$(vt $old)")" \
        "$(l_ls $old2)" "$(l_ps "$(vb $old2)")" "$(l_ps "$(vt $old2)")" \
        "$(l_ls $other)")" \
    "$(lines "$(pair $old)" "$(pair $old2)" "$(pair $other)" "$x_line" "$p_line" "$(con c1 running "$(vb $old)")")" \
    "$(names $old) $(names $old2) $(names $other) $x $p" "c1" \
    "$(lines "$old=$gone" "$old2=$gone" "$other=$L2")"

fresh
mkdir -p "$records" "$L2"
echo "$other" >"$L2/id"
printf '%s\n' "command : make verify" "pid     : 5" "started : 2026-12-23 10:00:00" "tree    : /x" >"$L2/owner"
printf '%s\nhost-a\n' "$L2" >"$records/$other"
pair "$other" >"$tmp/state"
echo >>"$tmp/state"
lock=0
keep=1
args="status"
case_ "status: the command and the start of a held hold come from its owner file" 0 \
    "$(lines "$head_line" \
        "  $(vb $other)  held — lock TMP/lock2 (command: make verify, started: 2026-12-23 10:00:00); if that gate was killed: rm -rf 'TMP/lock2'" \
        "  $(vt $other)  held — lock TMP/lock2 (command: make verify, started: 2026-12-23 10:00:00); if that gate was killed: rm -rf 'TMP/lock2'")" \
    "" "$(lines "$l_all" "$(l_ls $other)")" "" "$(names $other)" "" "$other=$L2"

args="status"
case_ "status: docker cannot list the volumes" 0 "$(lines "$head_line" "  (docker could not list the volumes)")" "" "$l_all" \
    "$(pair $old)" "$(names $old)" "" "" STUB_FAIL_CALLS=1

args="status"
recs_before="$old $gone"
case_ "status: docker cannot list the volumes of one hold: no volume is called unrecorded" 0 \
    "$(lines "$head_line" "  (docker could not list the volumes of gate $old)")" "" \
    "$(lines "$l_all" "$(l_ls $old)")" "$(pair $old)" "$(names $old)" "" "$old=$gone" STUB_FAIL_CALLS=2

# ---- clean ------------------------------------------------------------------------

args="clean"
recs_before="$(lines "$old $gone" "$old2 $gone" "$other $L2")"
lock2_id=$other
case_ "clean: ended holds are removed, held and unrecorded volumes are kept" 0 \
    "$(lines "kept     volume $(vb $old) — ended — a running container still mounts it (docker ps --filter volume=$(vb $old))" \
        "removed  volume $(vt $old)" \
        "removed  volume $(vb $old2)" \
        "removed  volume $(vt $old2)" \
        "kept     volume $(vb $other) — held — lock TMP/lock2 (make investigate:gates)" \
        "kept     volume $(vt $other) — held — lock TMP/lock2 (make investigate:gates)" \
        "kept     volume $x — not recorded for this user on this host — left alone (if it is yours: docker volume rm $x)")" \
    "" \
    "$(lines "$l_all" \
        "$(l_ls $old)" "$(rm1 "$(vb $old)")" "$(l_ps "$(vb $old)")" "$(rm1 "$(vt $old)")" \
        "$(reaped $old2)" \
        "$(l_ls $other)" \
        "$l_leg")" \
    "$(lines "$(pair $old)" "$(pair $old2)" "$(pair $other)" "$x_line" "$(con c1 running "$(vb $old)")")" \
    "$(vb $old) $(names $other) $x" "c1" \
    "$(lines "$old=$gone" "$other=$L2")"

args="clean"
recs_before="$old $gone"
case_ "clean: docker's message when it refuses a removal for another reason" 0 \
    "$(lines "kept     volume $(vb $old) — ended — Error response from daemon: call 4 failed second line of the message" \
        "removed  volume $(vt $old)")" "" \
    "$(lines "$l_all" "$(l_ls $old)" "$(rm1 "$(vb $old)")" "$(l_ps "$(vb $old)")" "$(rm1 "$(vt $old)")" "$l_leg")" \
    "$(pair $old)" "$(vb $old)" "" "$old=$gone" STUB_FAIL_CALLS=4

args="clean"
recs_before="$(lines "$old $gone" "$other $L2")"
lock2_id=$other
case_ "clean: docker cannot list the volumes of an ended hold: it is said and nothing is called unrecorded" 0 \
    "$(lines "kept     gate $old — docker could not list its volumes" \
        "kept     volume $(vb $other) — held — lock TMP/lock2 (make investigate:gates)" \
        "kept     volume $(vt $other) — held — lock TMP/lock2 (make investigate:gates)")" "" \
    "$(lines "$l_all" "$(l_ls $old)" "$(l_ls $other)" "$l_leg")" \
    "$(lines "$(pair $old)" "$(pair $other)")" "$(names $old) $(names $other)" "" \
    "$(lines "$old=$gone" "$other=$L2")" STUB_FAIL_CALLS=2

args="clean"
recs_before="$other $L2"
lock2_id=$other
case_ "clean: docker cannot list the volumes of a held hold: the same" 0 \
    "kept     gate $other — docker could not list its volumes" "" \
    "$(lines "$l_all" "$(l_ls $other)" "$l_leg")" \
    "$(pair $other)" "$(names $other)" "" "$other=$L2" STUB_FAIL_CALLS=2

args="clean"
recs_before="$old $gone host-b"
case_ "clean: the volumes of a hold recorded on another host are kept" 0 \
    "$(lines "kept     volume $(unrecorded "$(vb $old)" | sed 's/  / — /')" "kept     volume $(unrecorded "$(vt $old)" | sed 's/  / — /')")" "" \
    "$(lines "$l_all" "$l_leg")" "$(pair $old)" "$(names $old)" "" "$old=$gone@host-b"

# ---- the earlier target pool: its volumes are removed, its state is only read
leased() { printf "kept     volume shojiku-target-%s — a gate of a checkout from before per-gate volumes leased it; if none runs: rm -rf '%s'" "$1" "$pool/$1/lease"; }
pool_line() { printf "kept     directory %s — the state of the earlier target pool; once no checkout from before per-gate volumes runs a gate: rm -rf '%s'" "$1" "$1"; }
gone_target() { printf 'removed  volume shojiku-target-%s (the target pool of the layout before per-gate volumes)' "$1"; }
pinned() { printf 'kept     volume shojiku-target-%s — Error response from daemon: remove shojiku-target-%s: volume is in use - [%s]' "$1" "$1" "$2"; }

args="clean"
leases=1
case_ "clean: a leased slot of the earlier pool keeps its volume" 0 \
    "$(lines "$(leased 1)" "$(gone_target 2)" "$(pool_line "$pool")")" "" \
    "$(lines "$l_all" "$l_leg" "$(l_vrm shojiku-target-2)")" \
    "$(lines "$(vol shojiku-target-1)" "$(vol shojiku-target-2)" "$(con c1 exited shojiku-target-1)")" \
    "shojiku-target-1" "c1" ""

args="clean"
leases=3
case_ "clean: a lease of a slot without a volume changes nothing for the other slots" 0 \
    "$(lines "$(gone_target 1)" "$(pool_line "$pool")")" "" \
    "$(lines "$l_all" "$l_leg" "$(l_vrm shojiku-target-1)")" \
    "$(vol shojiku-target-1)" "" "" ""

# A stopped container is not removed: a gate of an older checkout may have just
# created it.
args="clean"
case_ "clean: the volumes of the earlier target pool, one docker call each" 0 \
    "$(lines "$(pinned 1 c1)" "$(pinned 2 c2)" \
        "kept     volume shojiku-target-3 — Error response from daemon: call 5 failed second line of the message" \
        "$(gone_target 4)")" \
    "" \
    "$(lines "$l_all" "$l_leg" "$(l_vrm shojiku-target-1)" "$(l_vrm shojiku-target-2)" \
        "$(l_vrm shojiku-target-3)" "$(l_vrm shojiku-target-4)")" \
    "$(lines "$(vol shojiku-target-1)" "$(vol shojiku-target-2)" "$(vol shojiku-target-3)" "$(vol shojiku-target-4)" \
        "$(con c1 exited shojiku-target-1)" "$(con c2 running shojiku-target-2)")" \
    "shojiku-target-1 shojiku-target-2 shojiku-target-3" "c1 c2" "" STUB_FAIL_CALLS=5

args="clean"
with_pool=1
case_ "clean: a slot without a lease loses its volume; the state of the pool stays, with the command" 0 \
    "$(lines "$(gone_target 1)" "$(pool_line "$pool")")" "" \
    "$(lines "$l_all" "$l_leg" "$(l_vrm shojiku-target-1)")" \
    "$(vol shojiku-target-1)" "" "" ""

args="clean"
case_ "clean: without a state directory of the earlier pool, no line about it and none is made" 0 \
    "$(gone_target 1)" "" \
    "$(lines "$l_all" "$l_leg" "$(l_vrm shojiku-target-1)")" \
    "$(vol shojiku-target-1)" "" "" ""

args="clean"
with_pool=1
pool_base=$tmp/xdg
case_ "clean: the state of the earlier target pool is under XDG_CACHE_HOME when it is set" 0 \
    "$(pool_line "TMP/xdg/shojiku/target-pool")" "" \
    "$(lines "$l_all" "$l_leg")" "" "" "" "" XDG_CACHE_HOME="$tmp/xdg"

args="clean"
with_pool=1
case_ "clean: an empty XDG_CACHE_HOME is the same as an unset one" 0 \
    "$(pool_line "$pool")" "" \
    "$(lines "$l_all" "$l_leg")" "" "" "" "" XDG_CACHE_HOME=

args="clean"
case_ "clean: the daemon is unreachable: nothing is removed" 0 "" "" \
    "$(lines "$l_all" "$l_leg")" "$(lines "$(pair $old)" "$(vol shojiku-target-1)")" "$(names $old) shojiku-target-1" "" "" STUB_DOWN=1

# ---- whole gates: gate-lock.sh around the containers -----------------------------------
#
# The helpers run as the command of a gate-lock.sh; each writes the pid of its
# parent, that gate-lock.sh (GATE in the expected text).

helper() {
    {
        printf '#!/bin/sh\nset -e\necho "$PPID" >"$GATE_PID_FILE"\ng=%s\n' "$tmp/scripts/gate-volume.sh"
        cat
    } >"$tmp/scripts/$1"
    chmod +x "$tmp/scripts/$1"
}
helper record.sh <<'EOF'
echo "id $SHOJIKU_GATE_ID"
cat "$SHOJIKU_GATE_LOCK_DIR/id"
echo "lock $SHOJIKU_GATE_LOCK_DIR"
EOF
helper two.sh <<EOF
"\$g" docker run --rm $tc sh -euc build
"\$g" docker run --rm $tc sh -euc build
cat "$records/\$SHOJIKU_GATE_ID"
EOF
# A container that is still building when make is stopped with TERM.
helper term.sh <<EOF
"\$g" docker run --rm $tc sh -euc build
echo "container c1 running shojiku-gate-\$SHOJIKU_GATE_ID-build,shojiku-gate-\$SHOJIKU_GATE_ID-target" >>"\$STUB_STATE"
kill -TERM "\$PPID"
EOF
# A gate that is killed outright: no trap runs.
helper kill.sh <<EOF
"\$g" docker run --rm $tc sh -euc build
kill -KILL "\$PPID"
EOF
# The lock of this gate is taken over while it runs: the lock dir then carries
# another id, or none yet.
helper taken.sh <<EOF
"\$g" docker run --rm $tc sh -euc build
echo $other >"\$SHOJIKU_GATE_LOCK_DIR/id"
EOF
helper taking.sh <<EOF
"\$g" docker run --rm $tc sh -euc build
rm "\$SHOJIKU_GATE_LOCK_DIR/id"
EOF
# A second gate, in another worktree, while this one holds its volumes.
helper parallel.sh <<EOF
"\$g" docker run --rm $tc sh -euc build
cd "$tmp/work2"
SHOJIKU_GATE_HELD= "$tmp/bin/sh" "$tmp/scripts/gate-lock.sh" "\$g" docker run --rm $tc sh -euc build
EOF

g_id=20261223T010203-GATE-0a1b2c3d
W=TMP/gates/$(lock_name "$tmp/work")

script=gate-lock.sh
lock=0
args="$tmp/scripts/record.sh"
case_ "gate-lock.sh: the id of a hold is the UTC time, its pid and a random part" 0 \
    "$(lines "id $g_id" "$g_id" "lock $W")" "" "" "" "" "" ""

script=gate-lock.sh
lock=0
args="$tmp/scripts/record.sh"
case_ "gate-lock.sh: a relative SHOJIKU_GATE_DIR gives an absolute lock dir" 0 \
    "$(lines "id $g_id" "$g_id" "lock TMP/work/rel/$(lock_name "$tmp/work")")" "" "" "" "" "" "" \
    SHOJIKU_GATE_DIR=rel

script=gate-lock.sh
lock=0
args="$tmp/scripts/two.sh"
case_ "a whole gate: one pair for two containers, recorded with the lock dir, removed at the end" 0 \
    "$(lines "engine container" "engine container" "$W" host-a)" "" \
    "$(lines "$l_ens" "$(made $g_id)" "$(l_run $g_id)" "$(made $g_id)" "$(l_run $g_id)" "$(reaped $g_id)")" \
    "" "" "" ""

script=gate-lock.sh
lock=0
args="$tmp/scripts/term.sh"
case_ "a gate stopped with TERM while its container builds: the record stays, the lock goes" 143 \
    "engine container" \
    "$(lines "gate volumes: could not remove shojiku-gate-$g_id-build (Error response from daemon: remove shojiku-gate-$g_id-build: volume is in use - [c1]); the next gate removes it once no container mounts it" \
        "gate volumes: could not remove shojiku-gate-$g_id-target (Error response from daemon: remove shojiku-gate-$g_id-target: volume is in use - [c1]); the next gate removes it once no container mounts it")" \
    "$(lines "$l_ens" "$(made $g_id)" "$(l_run $g_id)" "$(reaped $g_id)")" \
    "" "shojiku-gate-$g_id-build shojiku-gate-$g_id-target" "c1" "$g_id=$W"

# The container has finished; the next gate of the tree removes the pair.
term_id=$(cd "$records" && echo *)
sed '/^container /d' "$tmp/state" >"$tmp/state.new"
mv "$tmp/state.new" "$tmp/state"
mkdir "$L"
echo "$cur" >"$L/id"
keep=1
case_ "after that container ended, the next gate removes the volumes" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb "$term_id"), $(vt "$term_id"))" \
    "$(lines "$(reaped "$term_id")" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "$cur=$L"

script=gate-lock.sh
lock=0
args="$tmp/scripts/kill.sh"
case_ "a gate killed outright leaves its lock, record and volumes" 137 \
    "engine container" "" \
    "$(lines "$l_ens" "$(made $g_id)" "$(l_run $g_id)")" \
    "" "shojiku-gate-$g_id-build shojiku-gate-$g_id-target" "" "$g_id=$W"

kill_id=$(cd "$records" && echo *)
kill_lock=$(sed -n 1p "$records/$kill_id")
mkdir "$L"
echo "$cur" >"$L/id"
keep=1
case_ "while the lock of the killed gate is there, another gate keeps its volumes" 0 \
    "engine container" "" \
    "$(lines "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur) $(names "$kill_id")" "" "$(lines "$cur=$L" "$kill_id=$kill_lock")"

rm -rf "${kill_lock:?}"
rm -f "${records:?}/${cur:?}"
keep=1
case_ "after that lock is removed, the next gate removes its volumes" 0 \
    "engine container" "gate volumes: removed 2 left by dead gates ($(vb "$kill_id"), $(vt "$kill_id"))" \
    "$(lines "$(reaped "$kill_id")" "$l_ens" "$(made $cur)" "$(l_run $cur)")" \
    "" "$(names $cur)" "" "$cur=$L"

for taker in taken taking; do
    script=gate-lock.sh
    lock=0
    args="$tmp/scripts/$taker.sh"
    case_ "a gate whose lock was taken over ($taker) removes its own volumes" 0 \
        "engine container" "" \
        "$(lines "$l_ens" "$(made $g_id)" "$(l_run $g_id)" "$(reaped $g_id)")" \
        "" "" "" ""
    if [ -d "$tmp/gates/$(lock_name "$tmp/work")" ]; then
        pass "and leaves the lock dir ($taker)"
    else
        flunk "the lock of the next gate was removed ($taker)"
    fi
done

# Two gates at once. Their ids differ only in the pid, so the log is compared
# with the outer gate's id written A and the inner one's B.
fresh
: >"$tmp/state"
: >"$tmp/log"
status=0
(cd "$tmp/work" && env -i PATH="$tmp/bin" HOME="$tmp/home" SHOJIKU_GATE_VOLUMES=1 SHOJIKU_GATE_DIR="$tmp/gates" \
    STUB_STATE="$tmp/state" STUB_LOG="$tmp/log" GATE_PID_FILE="$tmp/gate-pid" \
    "$tmp/bin/sh" "$tmp/scripts/gate-lock.sh" "$tmp/scripts/parallel.sh" >"$tmp/out" 2>"$tmp/err") || status=$?
a=$(sed -n 's/^docker volume create --label io.shojiku.gate=\([^ ]*\) .*/\1/p' "$tmp/log" | sed -n 1p)
b=$(sed -n 's/^docker volume create --label io.shojiku.gate=\([^ ]*\) .*/\1/p' "$tmp/log" | sed -n 3p)
sed "s/$a/A/g; s/$b/B/g" "$tmp/log" >"$tmp/log.ab"
want=$(lines "$l_ens" "$(made A)" "$(l_run A)" "$l_ens" "$(made B)" "$(l_run B)" "$(reaped B)" "$(reaped A)")
if [ "$status" -eq 0 ] && [ "$a" != "$b" ] && same "$tmp/log.ab" "$want" && same "$tmp/err" "" &&
    [ -z "$(left_volumes)" ] && [ -z "$(left_records)" ]; then
    pass "two worktrees: each gate makes and removes only its own pair"
else
    flunk "two worktrees: each gate makes and removes only its own pair"
    cat "$tmp/log" "$tmp/err" >&2
fi

# A release that fails (here a gate-volume.sh that exits 1) does not keep the lock.
# A signal ends the gate through its EXIT trap: the volumes are released once.
mkdir "$tmp/scripts3"
cp "$root/scripts/gate-lock.sh" "$tmp/scripts3/gate-lock.sh"
# The stub logs every call, and says when the lock dir was already gone: the
# volumes go first, while the lock dir still says that the hold exists.
printf '#!/bin/sh\n[ -d "$SHOJIKU_GATE_LOCK_DIR" ] || set -- "$@" after-the-lock\necho "$*" >>"$STUB_LOG"\n' >"$tmp/scripts3/gate-volume.sh"
chmod +x "$tmp/scripts3/gate-volume.sh"
for signal in TERM:143 INT:130; do
    printf '#!/bin/sh\necho "$PPID" >"$GATE_PID_FILE"\nkill -%s "$PPID"\n' "${signal%:*}" >"$tmp/scripts/signal.sh"
    chmod +x "$tmp/scripts/signal.sh"
    script=../scripts3/gate-lock.sh
    lock=0
    args="$tmp/scripts/signal.sh"
    case_ "a gate stopped with ${signal%:*} releases its volumes once" "${signal#*:}" "" "" \
        "release $g_id" "" "" "" ""
    if [ -d "$tmp/gates/$(lock_name "$tmp/work")" ]; then
        flunk "the lock of the stopped gate was left (${signal%:*})"
    else
        pass "and removes its lock (${signal%:*})"
    fi
done

mkdir "$tmp/scripts2"
cp "$root/scripts/gate-lock.sh" "$tmp/scripts2/gate-lock.sh"
printf '#!/bin/sh\nexit 1\n' >"$tmp/scripts2/gate-volume.sh"
chmod +x "$tmp/scripts2/gate-volume.sh"
script=../scripts2/gate-lock.sh
lock=0
args="true"
case_ "gate-lock.sh: a failing release of the gate volumes" 0 "" "" "" "" "" "" ""
set -- "$tmp/gates"/*
if [ ! -e "$1" ]; then
    pass "gate-lock.sh removes its lock when the release fails"
else
    flunk "the lock was not removed"
fi

# ---- docker:clean:volumes (scripts/docker-clean.sh) ----------------------------------------
#
# docker-clean.sh runs gate-volume.sh clean under the gate lock of the working
# directory, asks gate-volume.sh busy whether a gate runs, and then removes the
# cache volumes it is given.

l_info="docker info"
cache_env="SHOJIKU_CACHE_VOLUMES=shojiku-cargo-cache"
legacy_env="SHOJIKU_LEGACY_VOLUMES=shojiku-cargo"
fuzz="docker volume inspect shojiku-fuzz-corpus"
kept_inspects=$(lines "docker volume inspect shojiku-cargo-cache" "docker volume inspect shojiku-cargo" "$fuzz")

script=docker-clean.sh
args="volumes"
lock=0
recs_before="$old $gone"
case_ "docker-clean volumes: ended holds, the earlier pool, the caches; the fuzz corpus stays" 0 \
    "$(lines "== volumes ==" \
        "removed  volume $(vb $old)" \
        "removed  volume $(vt $old)" \
        "removed  volume shojiku-target-1 (the target pool of the layout before per-gate volumes)" \
        "removed  volume shojiku-cargo-cache" \
        "kept     volume shojiku-fuzz-corpus — what the fuzzer found does not rebuild (docker volume rm shojiku-fuzz-corpus)")" \
    "" \
    "$(lines "$l_info" "$l_all" "$(reaped $old)" "$l_leg" "$(l_vrm shojiku-target-1)" \
        "docker volume inspect shojiku-cargo-cache" "docker volume rm shojiku-cargo-cache" "docker volume inspect shojiku-cargo" "$fuzz")" \
    "$(lines "$(pair $old)" "$(vol shojiku-cargo-cache)" "$(vol shojiku-fuzz-corpus)" "$(vol shojiku-target-1)")" \
    "shojiku-fuzz-corpus" "" "" "$cache_env" "$legacy_env"

script=docker-clean.sh
args="volumes"
lock=0
recs_before="$other $L2"
lock2_id=$other
case_ "docker-clean volumes: a held hold keeps its volumes and the caches" 0 \
    "$(lines "== volumes ==" \
        "kept     volume $(vb $other) — held — lock TMP/lock2 (make investigate:gates)" \
        "kept     volume $(vt $other) — held — lock TMP/lock2 (make investigate:gates)" \
        "kept     volume shojiku-cargo-cache — a gate is running (gate $other holds volumes (lock TMP/lock2); make investigate:gates)")" \
    "" \
    "$(lines "$l_info" "$l_all" "$(l_ls $other)" "$l_leg" "$kept_inspects")" \
    "$(lines "$(pair $other)" "$(vol shojiku-cargo-cache)")" \
    "shojiku-cargo-cache $(names $other)" "" "$other=$L2" "$cache_env" "$legacy_env"

fresh
mkdir -p "$tmp/gates/$(lock_name "$tmp/work")"
vol shojiku-cargo-cache >"$tmp/state"
echo >>"$tmp/state"
keep=1
script=docker-clean.sh
args="volumes"
lock=0
case_ "docker-clean volumes: a gate in this tree keeps the caches" 0 \
    "$(lines "== volumes ==" \
        "another gate is already running in this working tree:" \
        "  (no owner recorded — the holder may have died mid-write)" \
        "  Wait for it, or if you are certain nothing is running:" \
        "    rm -rf '$W'" \
        "kept     gate volumes — scripts/gate-volume.sh clean stopped (above)" \
        "kept     volume shojiku-cargo-cache — a gate is running (a gate in this tree; make investigate:gates)")" \
    "" \
    "$(lines "$l_info" "$kept_inspects")" \
    "" "shojiku-cargo-cache" "" "" "$cache_env" "$legacy_env"

script=docker-clean.sh
args="volumes"
lock=0
case_ "docker-clean volumes: SLOT is refused before anything is touched" 2 "" \
    "SLOT=2: the target slots no longer exist; every gate has its own volumes. make docker:clean:volumes removes the volumes of ended gates and of the earlier pool." \
    "" "$(vol shojiku-target-2)" "shojiku-target-2" "" "" SLOT=2

# ---- usage ------------------------------------------------------------------------

for bad in "" "build"; do
    args=$bad
    case_ "usage: '$bad' exits 2" 2 "" \
        "usage: gate-volume.sh docker run <args...> | release <id> | status | busy | clean" "" "" "" "" ""
done

if [ "$failed" -ne 0 ]; then
    echo "check-gate-volume: $failed of $count cases failed" >&2
    exit 1
fi
echo "check-gate-volume: $count cases passed"
