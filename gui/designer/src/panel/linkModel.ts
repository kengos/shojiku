// The READ side of `link: { url }` — what the panel shows for a hyperlink, and
// whether a typed URL is one the engine would keep.
//
// The wire carries `link` on THREE carriers (`engine/core/src/template`):
// `TextItem`, `ImageItem` and `Span`. The first two are item types the property
// panel selects, so they are what [`LINK_TYPES`] holds; a span's link belongs to
// the rich-text editor and has no surface yet.
//
// Reading degrades rather than throws, like every other panel model: a hostile
// `link` (a scalar, a sequence, an explicit null) reads as an empty URL. Such a
// document does not render anyway — `Link.url` is required, so `link: {}` is a
// parse error, not a link the panel is hiding.
//
// The refusal predicate mirrors `engine/layout/src/engine/link.rs::check_link_url`
// and `linkWire.test.ts` reads that file to keep the two from drifting.

import type { ReadFn } from '@shojiku/designer-core';
import { readItem } from '../text/declModel';
import { record } from '../wire/record';

/** The item types whose wire struct carries a `link:` key. `qr_code` and
 * `char_grid` are separate structs and take none, so offering them the field
 * would author a `deny_unknown_fields` parse error. */
export const LINK_TYPES: ReadonlySet<string> = new Set(['text', 'image']);

/** The engine capability an older build lacks — it rejects the key at PARSE,
 * so the field must not be offered hopefully. */
export const LINK_CAPABILITY = 'link.url';

/** The URL the item at `path` links to, or `''` for no link. */
export function readLinkUrl(read: ReadFn, path: string): string {
  const url = record(readItem(read, path)?.link)?.url;
  return typeof url === 'string' ? url : '';
}

/** The schemes layout emits a PDF `/URI` action for. A copy of the engine's
 * allowlist; the drift guard pins it to `link.rs`. */
export const LINK_SCHEMES: readonly string[] = ['http:', 'https:', 'mailto:', 'tel:'];

/** `MAX_LINK_URL` — BYTES, not characters. A multi-byte URL is exactly where
 * `String.length` and the engine's `str::len` disagree. */
export const MAX_LINK_URL_BYTES = 2048;

/** Why a typed URL would be dropped, or `null` for one the panel will author. */
export type LinkProblem = 'scheme' | 'tooLong' | 'notAscii' | 'invalidCharacter' | 'userinfo';

/** The ASCII characters a URI does not allow: a space and `" < > \ ^ ` { | }`.
 * A copy of the engine's `URI_EXCLUDED`; the drift guard pins it to `link.rs`.
 * `%` and the position of `[` `]` are not checked, as in the engine. */
export const URI_EXCLUDED = ' "<>\\^`{|}';

/** The authority of an `http:` or `https:` URL, `null` for any other scheme.
 * Every `/` after the colon is skipped (a browser reads `https:bank@evil` as
 * `https://bank@evil`) and the authority runs to the next `/`, `?` or `#`. */
function httpAuthority(url: string): string | null {
  return /^https?:\/*([^/?#]*)/i.exec(url)?.[1] ?? null;
}

/** ASCII-only lowercasing, matching Rust's `eq_ignore_ascii_case`. Not
 * `String.toLowerCase()`, which is Unicode-aware and can change a string's
 * LENGTH (`U+0130` lowercases to two code points), so a fixed-width prefix
 * comparison against it would not answer the same question the engine asks. */
function asciiLower(value: string): string {
  return value.replace(/[A-Z]/g, (char) => char.toLowerCase());
}

/** Whether the typed URL interpolates. The engine gates the RESOLVED value —
 * `resolve_link` runs `resolve_content` first — and all TEN of the bundled
 * examples that author a link interpolate it, none of them carrying a scheme
 * (`{web.invoice_url}`). So an interpolating URL is unknowable here and is
 * always passed through; the engine's own diagnostic reports it if the
 * resolved value turns out to be bad. (`grep -r 'link: { url:' examples/`
 * returns one literal `https://example.com` on top of those ten — it is a
 * sample inside the showcase's CODE PANEL, not an authored link.) */
function interpolates(url: string): boolean {
  return url.includes('{');
}

/** Remove leading and trailing whitespace from a link URL.
 *
 * The engine trims with Rust `str::trim`, which removes Unicode White_Space.
 * `String.prototype.trim` removes ECMAScript WhiteSpace and LineTerminator. The
 * two sets differ in two characters: U+0085 (NEL) is trimmed by Rust only, and
 * U+FEFF (BOM) by JavaScript only. `linkUrlProblem` checks whether
 * `check_link_url` accepts the value that `linkWireOps` writes, and
 * `linkWireOps` writes the value this function returns. Trimming the union of
 * both sets means `str::trim` leaves that value unchanged, so `linkUrlProblem`
 * and `check_link_url` test the same string. `trimLinkUrl` removes a leading or
 * trailing U+FEFF, and `linkUrlProblem` does not report a leading or trailing
 * U+FEFF as `notAscii`: every value `linkWireOps` writes has U+FEFF removed from
 * both ends, so `check_link_url` receives a leading or trailing U+FEFF only from
 * a value the panel did not write. `\s` matches exactly the characters
 * `String.prototype.trim` removes. */
export function trimLinkUrl(url: string): string {
  return url.replace(/^[\s\u0085]+|[\s\u0085]+$/g, '');
}

/** The panel's mirror of `check_link_url`. An empty (or whitespace-only) URL is
 * the CLEAR path rather than a problem, so it reports `null` too. */
export function linkUrlProblem(url: string): LinkProblem | null {
  if (interpolates(url)) {
    return null;
  }
  const trimmed = trimLinkUrl(url);
  if (trimmed === '') {
    return null;
  }
  // UTF-8 never spends fewer than one byte per UTF-16 code unit, so a string
  // longer than the cap in CHARACTERS is over it in bytes too. Checking that
  // first means a megabyte pasted into the field is refused without encoding a
  // megabyte to find out.
  if (trimmed.length > MAX_LINK_URL_BYTES) {
    return 'tooLong';
  }
  if (new TextEncoder().encode(trimmed).length > MAX_LINK_URL_BYTES) {
    return 'tooLong';
  }
  // `char::is_control` is the Unicode Cc category, which `\p{Cc}` is exactly.
  if (/\p{Cc}/u.test(trimmed)) {
    return 'scheme';
  }
  const lower = asciiLower(trimmed);
  if (!LINK_SCHEMES.some((scheme) => lower.startsWith(scheme))) {
    return 'scheme';
  }
  // A PDF `/URI` is 7-bit ASCII, so any other character (bidi overrides and
  // zero-width characters included) is refused. The ASCII check runs after the
  // scheme check, as in `check_link_url`, so a URL whose scheme is outside
  // `LINK_SCHEMES` still returns `'scheme'`.
  if (/\P{ASCII}/u.test(trimmed)) {
    return 'notAscii';
  }
  // The URI-character check and then the userinfo check run after the
  // non-ASCII check, in `check_link_url`'s order. A user before the host
  // (`https://bank.example@evil.example/`) makes the link open `evil.example`.
  if ([...URI_EXCLUDED].some((char) => trimmed.includes(char))) {
    return 'invalidCharacter';
  }
  return httpAuthority(trimmed)?.includes('@') ? 'userinfo' : null;
}

/** Where the caret lands after a splice, and the text it lands in. */
export interface Splice {
  readonly value: string;
  readonly caret: number;
}

/** Replace `[start, end)` of `value` with `wire`. The bounds come straight off
 * an `HTMLInputElement`, which types them `number | null` (null for the input
 * types that support no selection) and can report a caret past the value, so
 * both are normalised here rather than at the call site — one place to test. */
export function spliceAt(
  value: string,
  start: number | null,
  end: number | null,
  wire: string,
): Splice {
  const lo = Math.max(0, Math.min(start ?? 0, value.length));
  const hi = Math.max(lo, Math.min(end ?? lo, value.length));
  return { value: value.slice(0, lo) + wire + value.slice(hi), caret: lo + wire.length };
}
