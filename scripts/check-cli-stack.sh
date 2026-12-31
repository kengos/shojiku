#!/usr/bin/env bash
# Fails when the `shojiku` CLI does not lay out definitions of the largest
# `maxSchemaDepth` on a main thread with a 1 MiB stack.
#
# The CLI starts no thread of its own, and the operating system sets the stack
# of the main one: 1 MiB on Windows, more elsewhere. `ulimit -s` gives this
# one the size it has there. It is still the build of this host that runs, not
# the Windows binary, and the MCP server is not run. The tests of the engine
# are debug builds, whose frames are larger; pass the release build.
#
# The definitions are the fuzz seeds of 64 levels, one for each part of the
# walk over a schema, with params that go as deep as they do. The templates of
# two of them bind a key inside the objects. Each is first refused at one level
# less, which shows that it has 64, and a limit of 65 is refused, which shows
# that 64 is the largest value.
#
# Usage: check-cli-stack.sh <shojiku binary>
set -euo pipefail

BIN="${1:?usage: check-cli-stack.sh <shojiku binary>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SEEDS="$ROOT/engine/fuzz/corpus/core_definitions"
STACK_KIB=1024
LEVELS=64

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() {
  echo "check-cli-stack: $1" >&2
  if [ -s "$WORK/stderr" ]; then cat "$WORK/stderr" >&2; fi
  exit 1
}

# <text> <count>: the text that many times.
repeat() {
  local out="" i
  for ((i = 0; i < $2; i++)); do out+="$1"; done
  printf '%s' "$out"
}

# <item>: a template with this one item.
template() {
  printf 'page: { margin: 0 }\nsections:\n  body:\n    type: flow\n'
  printf '    box: { x: 0, y: 0, w: 500, h: 700 }\n    items:\n      - { %s }\n' "$1"
}

# <command> <levels> [args...]: runs the CLI over the documents in $WORK.
shojiku() {
  local command="$1" levels="$2"
  shift 2
  "$BIN" "$command" "--max-schema-depth=$levels" \
    --templates "$WORK/templates.yml" --definitions "$definitions" \
    --params "$WORK/params.json" "$@" >"$WORK/stdout" 2>"$WORK/stderr"
}

# <seed> <item> <params>
check() {
  local command
  definitions="$SEEDS/$1.yml"
  template "$2" >"$WORK/templates.yml"
  printf '%s\n' "$3" >"$WORK/params.json"

  if shojiku validate $((LEVELS - 1)); then
    fail "$1: read at $((LEVELS - 1)) levels, so it is not $LEVELS deep"
  fi
  grep -q "schema nests deeper than $((LEVELS - 1)) levels" "$WORK/stdout" "$WORK/stderr" ||
    fail "$1: refused for another reason than its depth"

  shojiku validate "$LEVELS" || fail "$1: validate failed"
  for command in inspect render; do
    local args=(--font-dir "$ROOT/packs/fonts" --locale-dir "$ROOT/packs/locale")
    if [ "$command" = render ]; then args+=(--output "$WORK/out.pdf"); fi
    shojiku "$command" "$LEVELS" "${args[@]}" || fail "$1: $command failed"
    if [ -s "$WORK/stderr" ]; then fail "$1: $command reported something"; fi
  done
  [ "$(head -c 5 "$WORK/out.pdf")" = "%PDF-" ] || fail "$1: no PDF was made"
  rm "$WORK/out.pdf"
  echo "  $1: ok"
}

ulimit -s "$STACK_KIB"
[ "$(ulimit -s)" = "$STACK_KIB" ] || fail "the stack is not $STACK_KIB KiB"

echo "== cli on a $STACK_KIB KiB stack: $LEVELS levels of definitions =="

# A wrong limit is refused before any file is read.
definitions=none
if shojiku validate $((LEVELS + 1)); then fail "a limit of $((LEVELS + 1)) was taken"; fi
grep -q "it must be from 1 to $LEVELS\$" "$WORK/stderr" ||
  fail "$LEVELS is not the largest value of maxSchemaDepth"

# 54 objects, 9 lists and a string.
check levels-64-objects \
  "type: text, data: { key: $(repeat n. 54)code }" \
  "$(repeat '{"n":' 54){\"code\":\"A-1\",\"n\":$(repeat '[' 9)\"x\"$(repeat ']' 9)}$(repeat '}' 54)"

# A list whose row has 54 objects, 8 lists and a string.
check levels-64-row \
  "type: table, data: { key: n }, columns: [{ data: { key: $(repeat n. 53)code }, width: 100 }]" \
  "{\"n\":[$(repeat '{"n":' 53){\"code\":\"A-1\",\"n\":$(repeat '[' 8)\"x\"$(repeat ']' 8)}$(repeat '}' 53)]}"

# 31 lists of objects, each in a row of the one before, a list and a string.
check levels-64-rows \
  "type: text, text: hello" \
  "$(repeat '{"n":[' 31){\"code\":\"A-1\",\"n\":[\"x\"]}$(repeat ']}' 31)"
