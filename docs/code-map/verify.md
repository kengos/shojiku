# Code map — engine/verify

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.
> Companion: [signing.md](signing.md) — this crate reads what that one writes,
> through that one's parser.

**Area-wide postures** (stated once; every entry below inherits them):

- **ONE parser, not two.** The document is read through
  `shojiku-signing`'s public PDF model (`PdfDocument`, `Dict`, `ObjRef`,
  `array_elements`, `parse_ref`/`parse_uint`, `dict_value_span`) and its
  `oid` table, never a second implementation. Two parsers over the same
  bytes can disagree, and a disagreement means the verifier checked
  something other than what a reader sees — the exact failure the design
  exists to prevent. `shojiku-verify` depends on `shojiku-signing`; never
  the reverse.
- **A verdict is not an error.** `Err(VerifyError)` means the document could
  not be EVALUATED (not a readable PDF, no signature, an undecodable
  container). A document that verifies badly returns `Ok(report)` whose
  checks name what failed. The split is what lets a caller tell "not
  trustworthy" from "I could not judge this".
- **Four independent checks, never collapsed**: signature / coverage /
  certificate validity / trust chain. "Valid signature over an incomplete
  range" and "wrong signature" are different accusations, and the
  distinguishability is a tested contract.
- **The report states its OMISSIONS on a passing verdict too** — revocation
  and timestamps are `not_checked`, present in the JSON of a valid result.
- **Every byte is attacker-chosen**: no panicking path, every offset
  bounds-checked, every accumulation checked, every loop bounded (see
  `limits.rs`, and `chain`'s visited-set argument). Errors carry
  `&'static str` + numbers ONLY — structurally incapable of echoing file
  content.
- **Trust is the caller's**: the OS trust store is NEVER consulted, and the
  clock is a parameter (`verify_document_at`), not a hidden global.
- **Host-side only**: not in the WASM build, no sockets, no filesystem.

- `engine/verify/src/lib.rs` — crate role + the public surface
  (`verify_document` / `verify_document_at`, `TrustAnchors`,
  `VerificationReport`, `CheckOutcome`, `NotChecked`, `VerifyError`) and the
  orchestration: parse → locate → decode window → decode container → read
  `/ByteRange` → coverage + signature + chain. `now_unix_seconds` degrades a
  pre-epoch clock to zero (everything reads "not yet valid" — the safe
  direction).

- `engine/verify/src/error.rs` (+ `error/tests.rs`) — `VerifyError`:
  `Document` (from `SigningError`) / `NoSignature` / `Unsupported` /
  `Malformed` / `LimitExceeded` / `NoTrustAnchors` / `AnchorNotPem`. ONE
  `From<der::Error>` conversion for DER failures with nothing specific to
  say — a `map_err` closure per site would be a separate never-executed
  instantiation, which the coverage summary counts per instantiation.

- `engine/verify/src/limits.rs` — **the ONE home for every cap**: trust
  anchors, `/Fields` entries, container certificates, container bytes
  (= signing's `MAX_CONTENTS_CAPACITY`). Deliberately **no chain-depth
  constant**: the chain walk is bounded by the certificates it can reach
  (anchors ∪ container, both capped) plus its refusal to revisit one — a
  proof rather than a number.

- `engine/verify/src/report.rs` (+ `report/tests.rs`) —
  `VerificationReport` (`valid` computed in `new` from the four outcomes, so
  the verdict cannot drift from the checks), `CheckOutcome`
  (`Passed` | `Failed { reason }`, serde internally tagged on `status`),
  `NotChecked` + the fixed `NOT_CHECKED` list. Serializes camelCase; the
  JSON shape is pinned by a test AND consumed by the CLI.

- `engine/verify/src/locate.rs` (+ `locate/tests.rs`) — the STRUCTURAL walk to
  the signature: trailer `/Root` → catalog → `/AcroForm` → `/Fields` (capped)
  → a field with `/FT /Sig` and `/V` → the signature dictionary, plus its
  `/Contents` value span via `PdfDocument::value_span` (so `locate` takes only
  the parsed document, not a second copy of the buffer). Never a byte scan: a
  crafted file can make "the first `/ByteRange` in the bytes" and "the
  signature the structure points at" different objects. Refused by name: a
  second signature; a `/SubFilter` other than `adbe.pkcs7.detached`.

- `engine/verify/src/range.rs` (+ `range/tests.rs`) — `parse_byte_range`
  (four unsigned fields; a malformed array is an `Err`, since a document
  that states nothing has made no claim to disprove; a field past `usize`
  SATURATES, which no document can then satisfy) and `check_coverage` — the
  four equalities that catch the forgeries: starts at 0, runs up to the
  window, resumes after it, and reaches the end of the file (the
  appended-revision case). `covered_bytes` concatenates the two slices that
  the signing crate's `signed_parts` returns (the `ByteRange` type is also
  the signing crate's) and returns `None` when `signed_parts` refuses the
  range (an end that overflows `usize` or lies past the buffer).

- `engine/verify/src/container.rs` (+ `container/{window,attrs}.rs`,
  `container/tests/refuse.rs`) — CMS decode. `window.rs` turns the
  `/Contents` hex string back into DER (capped before allocating, every
  digit checked). `container.rs` decodes ONE value and ignores the window's
  zero padding — a reader takes the length from the DER header, so a
  whole-buffer decode would call the padding garbage. The signer's
  certificate is the one the identifier NAMES, not the first in the set.
  `attrs.rs` holds the two signed attributes and the rule that matters: the
  signature covers them under an EXPLICIT `SET OF` (RFC 5652 §5.4), which
  `container.rs` encodes with the signer's own
  `shojiku_signing::to_be_signed`; **a missing `signingTime` is not a
  defect** (this engine writes none, for reproducibility). Refused by name:
  attached containers, zero or several signers, a key-identifier `sid`, a
  non-X.509 certificate choice.

- `engine/verify/src/signature.rs` (+ `signature/tests.rs`) — uses the signing
  crate's `SignatureAlgorithm`, resolved through **two OID tables,
  deliberately**: the CMS table in `shojiku-signing` and the certificate table
  in `signature.rs` (`certificate_algorithm`). `cms_algorithm` resolves the
  CMS identifier through the signer's `SignatureAlgorithm::from_cms_oid` (RSA
  PKCS#1 v1.5 is `rsaEncryption`) and returns `VerifyError::Unsupported` when
  `from_cms_oid` returns `None`; `certificate_algorithm` is the verifier's own
  table for an X.509 certificate, which spells RSA `sha256WithRSAEncryption`;
  reusing one for the other rejects every real certificate.
  `verifier(algorithm)` maps each algorithm to its backend verification
  algorithm. `check` compares the container's stated digest to the real digest
  of the covered bytes FIRST (that is what ties the cryptography to this
  document), then verifies. **Verification admits a wider RSA modulus range
  than signing** (backend: 2048–8192 vs 2047–4096), so this crate validates
  documents it could not produce.

- `engine/verify/src/chain.rs` (+ `chain/tests.rs`) — `TrustAnchors`
  (`from_pem`, capped; the whitespace-only GUARD is load-bearing — the decoder
  underneath computes `input.len() - 1` and underflows on empty input, a panic
  in debug builds) and the walk: DER identity against an anchor (`encoded`: a
  certificate's or a name's DER, or an empty vector when it cannot be
  re-encoded; `is_anchor` and `find_issuer` treat an empty vector as matching
  no certificate), else an issuer from anchors ∪ container whose subject DER
  equals the child's issuer DER, that is marked CA:TRUE **and** whose key
  actually verifies the child (name chaining alone would let anyone who copies
  a subject name insert themselves). Validity is judged over whatever chain
  was established — even a failed one — so one failure never hides the other.

- `engine/verify/src/fuzz.rs` (+ `fuzz/tests.rs`) — `#[doc(hidden)] pub`
  entry points for the out-of-tree fuzz targets: `decode_contents_window`
  (the `/Contents` hex string, input = the window itself) and
  `decode_container` (raw CMS DER). They exist because `verify_document`
  reaches those parsers only through a structurally valid PDF carrying a
  signature dictionary, which byte mutation never invents — fuzzing the
  front door alone would leave the DER half untested forever. Hidden `pub`
  rather than `#[cfg(feature)]`: a feature-gated entry is invisible to
  `llvm-cov` (default features) while `clippy --all-features` still compiles
  it, i.e. shipped code no gate covers. `fuzz/tests.rs` replays the
  committed corpus through both, and asserts the corpus is NON-EMPTY — a
  lost seed directory would otherwise make every loop vacuous.

- `engine/fuzz/` — the libFuzzer crate, **outside the engine workspace**
  (`exclude = ["fuzz"]`; nightly + a sanitizer runtime + a C++ compiler for
  libFuzzer itself, and it ships nowhere, so `cargo test`/`llvm-cov`/`deny`
  should all keep describing what does). TWENTY-EIGHT targets in seven groups.
  **sign** — `pdf_document`, `verify_document`, `contents_window`,
  `cms_container`, `trust_anchors` — reads bytes out of a PDF nobody vetted.
  **wire** — `core_template`, `core_params`, `core_definitions`,
  `core_ruby`, `formatter_langpack`, `formatter_fontpack` — reads authored
  TEXT: each decodes UTF-8 and discards the rest, because every one of those
  doors takes a `&str`, so fuzzing the bytes would measure the decoder.
  Each wire target also touches the step AFTER the parse — a parse that
  succeeds and a tree that is then walked are different code: `validate`
  for the template (through `shojiku_core::fuzz`, which asserts what it may
  report, and that the keys, ids, anchors, bindings' `format:` names,
  patterns, font families and registry names of a template that parsed are
  within `MAX_NAME_CHARS`),
  path resolution for params, the catalog flatten for definitions, the
  segment walk for ruby, the pack accessors for the locale pack, and
  `resolve_face_bytes` for the font pack (deliberately, not `face_specs`: only the resolver runs the path-confinement check the
  traversal seed is for).
  **scalar** — `fetch_redirects`, `link_url`, `formatter_pattern`,
  `formatter_amounts`, `formatter_pack_paths` — the single-value checks: a font's fetch URL and
  every redirect hop, a link URL after interpolation, a date pattern with a
  hostile era table, one number as a currency, a quantity and a percentage
  with hostile symbols, names, unit words, separators and layouts, the bytes-first pack resolvers with BOTH the locale
  pack's `uses` and the manifest varied (and bytes supplied for every
  declared `file`, so only a resolver check can refuse a face), plus the
  pack-id and locale-id charset checks. Each scalar target is one call into
  the owning crate's doc-hidden `fuzz` module (`shojiku_fetch::fuzz`,
  `shojiku_layout::fuzz`, `shojiku_formatter::fuzz`,
  `shojiku_authoring::fuzz`), which ASSERTS a documented property rather
  than only surviving the input — no request to a host outside the default
  allowlist, an accepted link URL obeys the gate's own rule, an era year is
  never below 1, a value put into a number layout is printed as written
  (compared with the same layout filled with marker characters), no face resolves from an absolute `file` or one with a `..`
  segment, the strict
  and subset resolvers agree, an accepted id is one path segment — so the
  replay suites run the same assertions the fuzzer does.
  **text** — `layout_wrap`, `layout_shape`, `layout_overflow` — the
  measurement of params text, built like the scalar targets (each makes one
  call into `shojiku_layout::fuzz`): wrapping loses or duplicates no
  character, gives at least one line per paragraph and at most the
  character count plus the paragraph count, and a line wider than the box
  overflows only in its last unit that cannot be split (the characters
  before that unit fit the box; a unit starts at every character except a
  space, a tab, a Thai vowel written above or below the character before
  it, a Thai tone mark, and the character after a Thai leading vowel
  unless that character is also a leading vowel, and the documentation of
  `assert_width` says why leaving these out is safe), and kinsoku moves a
  character down by at most one line; every shaped glyph's
  source range is a slice of the text on character boundaries and together
  they cover it (the ToUnicode map), pen positions are the running
  advance sum, and trimming keeps every glyph and never widens one; the
  `shrink` size stays between the floor and the authored size, and a
  clamped line is a prefix that fits with its `…`. Input is text: a
  `key=value` settings line (held to the `shojiku_core::facts` ranges the
  style guards admit), then the body, U+001E separating rich spans.
  **image** — `image_raster`, `image_svg`, `image_source` — image assets,
  built the same way (one call each into `shojiku_image::fuzz`): an
  accepted raster's decoded size equals its header size and is within
  the pixel cap, an accepted GIF or WebP decodes, no accepted PNG or JPEG is
  refused by a size limit of its decoder, an accepted GIF's first frame is its
  logical screen, an
  accepted SVG keeps every limit `svg/bound.rs` sets (viewBox size,
  coordinate range, stroke and gradient limits) and has at most 1,000
  warnings, all different, with at most one path command per input
  byte, and a params image value is loaded or refused
  exactly as the source policy says (remote, traversal, bundled-only,
  deny list, byte and pixel caps) and reports no diagnostic twice.
  `image_raster` takes bytes (the first
  selects the pixel cap); the other two take text, `image_source` a
  settings line then the value.
  **box** — `box_flex`, `box_resolve` — the box-model math of
  `shojiku-layout-box` (one call each into `shojiku_layout_box::fuzz`):
  every flex size is finite and non-negative for any input, and for
  values a caller can pass every size is within its bounds, a row with
  room and no weight gives every child its basis clamped to its bounds,
  and otherwise unbounded sizes add up to the free space (to zero when
  the free space is negative); a resolved length is kept exactly when it
  is within `MAX_RESOLVED_PT` (and, vertically, a `%` has a height to
  resolve against), a dropped one adds one diagnostic, equal tracks fill
  the total when they fit, and each track offset is the previous offset
  plus the previous track and the gap. Both take text, one value per
  token.
  **host** — `mcp_frames`, `mcp_uri`, `authoring_format_catalog`,
  `authoring_limits`, `capi_request` — the input a host passes to the engine: the MCP
  server's stdin bytes through the frame reader (with a cap of a few
  bytes, so the oversized branch is reachable) and the line handler,
  every answer one line of JSON-RPC 2.0 with the request's `id` and `tools/call` skipped;
  `shojiku://reference/…` and `shojiku://example/…` URIs, an accepted one
  rebuilding to itself and the read tool answering what `resources/read`
  answers; the format catalog over a hostile `formats:` registry and
  pattern probes; a host's `limits` pairs (any key text, any JSON value)
  through `Limits::from_json_pairs`, whose whole answer is compared with the
  one worked out from the listed limits; and the C ABI's `shojiku_validate`, whose status is
  never `SHOJIKU_ERR_PANIC` (the corpus replay reports a panic as a
  failure of the never-`SHOJIKU_ERR_PANIC` assertion). `mcp_frames` and
  `capi_request` take bytes, the other three text.
  `src/lib.rs` generates the anchors a verifier needs, once per process —
  an empty anchor set short-circuits before any parser runs, so a target
  without one fuzzes nothing — and loads the text group's font chain once
  per process from `packs/fonts` (the documentation of
  `shojiku_layout::fuzz::text_chain` lists the faces and why each is there). `examples/seed.rs` writes the seeds that may
  NOT be committed (a signed document embeds a certificate): run by
  `make engine:fuzz` before fuzzing, gitignored, and the reason a mutating fuzzer
  reaches the container parsers at all. Committed seeds are structural only.
  Driven by `make engine:fuzz` (`FUZZ_GROUP=sign|wire|scalar|text|image|box|host`,
  `FUZZ_TARGET`, `FUZZ_SECS`), deliberately outside `make verify` — the gates run the corpus
  REPLAY instead: `engine/core/tests/fuzz_corpus/` and
  `engine/formatter/tests/fuzz_corpus/` for the wire group,
  `engine/fetch/tests/fuzz_corpus/`, `engine/layout/tests/fuzz_corpus/` and
  the formatter suite for the scalar group (plus
  `engine/authoring/tests/fuzz_corpus/` for `formatter_pack_paths`'s
  locale-id half, since the formatter cannot depend on authoring),
  `engine/layout/tests/fuzz_corpus/` again for the text group,
  `engine/image/tests/fuzz_corpus/` for the image group,
  `engine/layout-box/tests/fuzz_corpus/` for the box group,
  `engine/mcp/tests/fuzz_corpus/`, `engine/capi/tests/fuzz_corpus/` and
  the authoring suite for the host group,
  engine/verify's two suites for the sign group. Every replay
  suite asserts its corpus is
  NON-EMPTY; the six WIRE ones additionally assert that at least one seed
  actually parses (for ruby, which cannot fail, that at least one seed
  SEGMENTS) — without that second half a suite is green over a directory of
  garbage it never really read; each scalar one asserts that at least one
  seed reaches the asserted step (a redirect hop followed, a link URL
  accepted and one refused, a pattern rendered, a face resolved, a locale
  id accepted; for `formatter_amounts`, every seed reaches all five
  comparisons); each text one asserts that some seed runs every checked
  branch its harness reports (a line wider than the box under the width
  rule and one within it, a character moved by kinsoku or hanging, a hung
  line; a segment a chain face covers, a character no face maps, a glyph
  trimming narrowed; a shrunk size above the floor and one at it, a
  non-empty clamped prefix, a single-line clamp, a seed needing neither
  policy); each image one does the same (each raster format decoded, a
  pixel-cap refusal, a decode failure, a GIF frame refusal, the SVG path;
  a gradient fill, each SVG refusal; each source form), and the SVG
  replay also checks seed by seed that each dropped geometry is warned
  AND absent from the tree; each box and host one asserts that some seed
  checked each assertion on a result a no-op engine would not give (a
  row that grows, shrinks, has no weight, sits at a bound, spreads its
  free space, or holds a value outside the caller range; each length
  kind, a drop, a clamp to each bound, filled tracks, advancing offsets;
  each frame and request shape and an echo past `MAX_ECHO`; each URI
  family and answer; the registry and probe branches of the catalog;
  each status `shojiku_validate` gives an envelope, a `scale` and an
  id list refused by their bound alone, and options accepted, refused and with
  an envelope over `maxRequestBytes`). The three
  sign-group tests predate this and assert seed counts only.

- `engine/verify/src/testkit.rs` (+ `testkit/keys.rs`, `#[cfg(test)]`) —
  minimal signable documents, `layout()` (reads a signed document's
  `/ByteRange` + window back out of its own bytes, anchored on `/ByteRange`
  because `/Contents ` hits a page's content stream first in a real
  document), and `interior_gap_forgery` — a GENUINELY VALID signature over a
  shortened range, built rather than described. `keys.rs` runs
  `scripts/gen-test-keys.sh` ONCE per process through a `OnceLock` (the
  script writes its sentinel last, so a concurrent second run rewrites files
  under a reader).

- `engine/verify/tests/verify/` — near-e2e over the COMMITTED
  `examples/*/output.pdf` bytes (`main.rs` + `common.rs` + `roundtrip.rs` /
  `tamper.rs` / `chain.rs` / `coverage.rs` / `hostile.rs` / `corpus.rs` /
  `echo.rs`). Signer and
  verifier were written beside each other, so what these add is REAL engine
  output rather than a fixture shaped to suit both. `coverage.rs` carries
  the two contract tests: an appended revision (signature passes, coverage
  fails) and the interior-gap forgery. `corpus.rs` replays the three
  public-API fuzz corpora (document parser, whole verifier, anchor loader);
  it asserts NO verdict, because after a seeding run one of those seeds is
  validly signed — what it proves is that every seed is answered rather than
  crashed on. `echo.rs` is the behavioural half of the bounded-error rule:
  hostile documents carrying a planted marker, and neither an error nor a
  serialized report may come back holding it.

- **CLI seam** — `engine/cli/src/verify.rs` (+ `verify/tests.rs`):
  `shojiku verify --input --anchor …`. `--anchor` is REQUIRED and
  repeatable (files are concatenated, so one chain file and several
  single-certificate files behave identically); the report prints as JSON
  either way and the exit code carries the verdict
  (`CliError::VerificationFailed`, message-suppressed like
  `ValidationFailed` because the JSON already said it). Map:
  [hosts.md](hosts.md).
