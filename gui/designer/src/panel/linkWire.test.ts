// @vitest-environment node
//
// The drift guard for the panel's copy of the hyperlink gate. `linkUrlProblem`
// mirrors `engine/layout/src/engine/link.rs::check_link_url`, and a mirror with
// nothing holding it to its original is how a field starts refusing what the
// engine accepts (or, worse, accepting what it drops) with every gate green.
//
// The scheme allowlist, the byte cap and the characters a URI does not allow are
// DERIVED from the Rust rather than restated. One thing is restated: the
// characters Rust's `str::trim` removes, because link.rs calls `str::trim` and
// does not spell the list out; a test reads link.rs to check that `check_link_url` still trims
// with `str::trim`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LINK_SCHEMES, MAX_LINK_URL_BYTES, trimLinkUrl, URI_EXCLUDED } from './linkModel';

const ENGINE = new URL('../../../../engine/', import.meta.url);

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, ENGINE)), 'utf8');
}

describe('the link gate the panel mirrors', () => {
  const source = read('layout/src/engine/link.rs');

  it('reads the same scheme allowlist the engine gates on', () => {
    // `let allowed = ["http:", "https:", "mailto:", "tel:"];`
    const match = /let allowed = \[([^\]]*)\]/.exec(source);
    expect(match, 'the allowlist literal moved in link.rs').not.toBeNull();
    const schemes = [...(match?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    // A positive control: the extraction found something, so an equal-to-empty
    // comparison below cannot pass vacuously.
    expect(schemes.length).toBeGreaterThan(0);
    expect(schemes).toEqual([...LINK_SCHEMES]);
  });

  it('reads the same byte cap', () => {
    const match = /const MAX_LINK_URL: usize = (\d+)/.exec(source);
    expect(match, 'MAX_LINK_URL moved in link.rs').not.toBeNull();
    expect(Number(match?.[1])).toBe(MAX_LINK_URL_BYTES);
  });

  it('reads the same set of ASCII characters a URI does not allow', () => {
    // `pub(crate) const URI_EXCLUDED: &[u8] = b" \"<>\\^`{|}";` — a Rust byte string,
    // unescaped here the two ways it uses (`\"` and `\\`).
    const match = /const URI_EXCLUDED: &\[u8\] = b"((?:[^"\\]|\\.)*)";/.exec(source);
    expect(match, 'URI_EXCLUDED moved in link.rs').not.toBeNull();
    const chars = (match?.[1] ?? '').replace(/\\(.)/g, '$1');
    expect(chars.length).toBeGreaterThan(0);
    expect([...chars].sort()).toEqual([...URI_EXCLUDED].sort());
  });

  it('link.rs runs its checks in the order the panel mirrors', () => {
    // empty, too long, control, scheme, non-ASCII, URI characters, userinfo.
    const body = source.slice(source.indexOf('fn check_link_url'));
    const order = [
      'LinkReject::Empty',
      'LinkReject::TooLong',
      'LinkReject::Control',
      'LinkReject::Scheme',
      'LinkReject::NotAscii',
      'LinkReject::InvalidCharacter',
      'LinkReject::Userinfo',
    ].map((reject) => body.indexOf(reject));
    expect(
      order.every((at) => at >= 0),
      'a LinkReject moved out of check_link_url',
    ).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(body.includes('is_ascii()'), 'check_link_url no longer calls is_ascii()').toBe(true);
  });

  it('gates the RESOLVED url, which is why an interpolating one is passed through', () => {
    // The load-bearing fact behind `linkUrlProblem`'s first branch: the
    // interpolation runs BEFORE the check, so nothing about the authored
    // string can be judged here. If this order ever inverts, the panel would
    // be right to start refusing `{key}` URLs — and this test says so.
    const body = source.slice(source.indexOf('fn resolve_link'));
    expect(body.indexOf('resolve_content')).toBeLessThan(body.indexOf('check_link_url'));
  });
});

describe('the trim the panel applies to a link URL', () => {
  // Copied from the Unicode White_Space property that Rust's `char::is_whitespace`
  // documents; link.rs does not spell the list out, so this test restates it.
  const RUST_WHITESPACE = [
    ...[0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x20, 0x85, 0xa0, 0x1680],
    ...Array.from({ length: 11 }, (_, i) => 0x2000 + i),
    ...[0x2028, 0x2029, 0x202f, 0x205f, 0x3000],
  ];

  it('check_link_url in link.rs trims the URL with str::trim', () => {
    const source = read('layout/src/engine/link.rs');
    const body = source.slice(source.indexOf('fn check_link_url'));
    expect(
      body.includes('let trimmed = url.trim();'),
      'check_link_url no longer calls str::trim',
    ).toBe(true);
  });

  it('removes every character Rust `char::is_whitespace` matches, so str::trim in check_link_url leaves the value trimLinkUrl returns unchanged', () => {
    for (const code of RUST_WHITESPACE) {
      const c = String.fromCodePoint(code);
      expect(trimLinkUrl(`${c}x${c}`), `U+${code.toString(16)}`).toBe('x');
    }
  });
});
