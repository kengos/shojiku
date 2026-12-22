# Decides which versions of the deps image package to delete. Pure: no I/O.
#
#   jq -n -c --slurpfile versions versions.json --slurpfile manifests manifests.json \
#      --arg main_key <key> --argjson now <epoch seconds> -f scripts/deps-prune.jq
#
#   versions   the packages API list: [{id, name (the digest), created_at,
#              metadata.container.tags}]
#   manifests  {<digest>: <the manifest JSON the registry returns for it>}, for
#              every digest in versions
#   main_key   the key (scripts/deps-key.sh) of the current main
#
# Prints the versions to delete as [{id, name, tags}], in deletion order: the
# roots (versions with a tag that is not a fallback tag) first, then the other
# versions: untagged ones and ones with only fallback tags. A run of
# deps-prune.sh that stops after deleting some of the versions therefore never
# leaves a root whose manifests are gone.
# Fails (prints nothing, exits non-zero) when a version in versions has no
# manifest in manifests, or when no version carries main_key as a tag.
#
# A published key is several versions: the manifest list that carries the tag,
# the per-architecture manifests it lists, and the attestation. The edges
# between them (parent -> child):
#   - a manifest list -> each manifest in its `manifests`
#   - the subject of an attestation manifest -> the attestation
#   - the version whose digest is sha256:<hex> -> the version tagged
#     `sha256-<hex>` (the fallback tag of a registry without the referrers API)
# The unit of a version is itself and everything reachable from it by edges.
#
# Terms:
#   root       a version with at least one tag that is not a fallback tag
#   expired    a root whose tags are all keys (16 hex characters), none of them
#              main_key, created more than 30 days before `now`
#   protected  the units of the roots that are not expired: of main_key, of a
#              tag made by hand, of a tag that is a key together with another
#              tag, of a key younger than 30 days
#   doomed     the units of the expired roots, minus the protected versions
# A version that is in no unit of an expired root is never deleted, whether it
# is untagged or carries a fallback tag whose parent version is not in the list.

def tags: .metadata.container.tags // [];
def fallback: test("^sha256-[0-9a-f]{64}$");
def key: test("^[0-9a-f]{16}$");

$versions[0] as $vs
| $manifests[0] as $ms
| (if all($vs[]; $ms[.name] | type == "object" and has("schemaVersion")) then . else error("a version has no manifest") end)
| (if any($vs[]; tags | index($main_key)) then . else error("no version carries the main key") end)
| (
    [ $vs[] | .name as $d | $ms[$d] as $m
      | ( ($m.manifests // [])[] | [$d, .digest] ),
        ( $m.subject.digest // empty | [., $d] ),
        ( tags[] | select(fallback) | ["sha256:" + ltrimstr("sha256-"), $d] ) ]
  ) as $edges
| def unit($r):
    {seen: {($r): true}, front: [$r]}
    | until(.front | length == 0;
        . as $s
        | ([ $s.front[] as $p | $edges[] | select(.[0] == $p) | .[1] ]
           | unique | map(select($s.seen[.] | not))) as $new
        | {seen: ($s.seen + ($new | map({(.): true}) | add // {})), front: $new})
    | .seen | keys;
  ($now - 30 * 86400) as $cutoff
| [ $vs[] | select(tags | any(fallback | not)) ] as $roots
| [ $roots[]
    | select((tags | all(key)) and ((tags | index($main_key)) | not)
             and ((.created_at | fromdateiso8601) < $cutoff)) ] as $expired
| ($expired | map(.name)) as $expired_names
| [ $roots[] | select(.name as $n | $expired_names | index($n) | not) | unit(.name)[] ] as $protected
| [ $expired[] | unit(.name)[] ] as $units
| ($units - $protected | unique) as $doomed
| [ $vs[] | select(.name as $n | $doomed | index($n)) ] as $found
| ( [ $found[] | select(tags | any(fallback | not)) ] | sort_by(.id) )
  + ( [ $found[] | select(tags | all(fallback)) ] | sort_by(.id) )
| map({id, name, tags: tags})
