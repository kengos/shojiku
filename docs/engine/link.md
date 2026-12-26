---
reference:
  group: item-keys
  order: 2
  keys: [link]
  shapes: [Link]
  summary: "A clickable URL emitted as a PDF link annotation over the item's drawn geometry."
---

# `link:` — hyperlinks

A clickable URL on a text item, an image item, or a rich-text span,
emitted as a PDF link annotation over the item's drawn geometry. PNG
previews ignore links (they have no visual form and no annotation
surface).

## Syntax

```yaml
- type: text
  text: ご注文の確認はこちら
  link: { url: "https://example.com/orders/{order.code}" }

- type: image
  box: { w: 60, h: 24 }
  src: logo.svg
  link: { url: "https://example.com" }

- type: text
  spans:
    - text: "詳しくは"
    - text: 利用規約
      link: { url: "https://example.com/terms" }
      style: { textDecoration: underline, color: "#0a58ca" }
    - text: をご覧ください
```

Always the object form `link: { url: … }` — a bare string is a parse
error, and unknown keys inside `link` are rejected (typo safety). The
object form reserves room for internal destinations later.

## Behavior

- `url` takes `{key:format}` interpolation exactly like static text,
  resolved against the current data scope — inside a `repeat` cell /
  `repeat_flow` card it resolves per element, so every ticket can carry
  its own URL.
- **Activation area**: text links annotate one rect per wrapped line
  (per run for spans); image links annotate the draw box. A block-level
  `link` on a `spans` item reaches every span; a span's own `link`
  overrides it for that span's runs.
- Links survive pagination (each fragment of a long flow text stays
  clickable).
- **Clipped content**: where `textOverflow: clip`, `overflow: hidden` or an
  image's `fit: cover` cuts a linked item, the activation area is cut to
  the same box, and an item that is cut away completely has no link in the
  PDF. An annotation is a rectangle, so a box with `borderRadius` cuts the
  area to the rectangle around it: the small parts outside its rounded
  corners stay clickable.
- **URL gate** (resolved value, params are untrusted): only `http:` /
  `https:` / `mailto:` / `tel:` schemes, no control characters, at most
  2048 bytes. Anything else warns and drops the link — the document
  still renders, without the annotation.
- Styling is the author's job: links are not auto-underlined or
  recolored (use `textDecoration: underline` etc.).

## Limitations

- Text items, image items and rich spans only. There is no link on a `rect`,
  a `table` cell, or a container.
- PNG previews carry no annotation surface, so a link is not CLICKABLE
  outside the PDF. It is still visible while authoring: every placement in
  the box index carries a `linked` flag (capability `inspect.boxes.linked`),
  which is what the Designer marks a linked item by. The flag addresses the
  ITEM, so a rich block whose second span carries the link is marked once, at
  the block — and a URL the gate below rejected is not marked at all, since
  the PDF will carry no annotation for it either. The flag says that the
  item has a URL and does not depend on clipping: an item that a container
  cuts away completely is still marked, though the PDF has no link for it.
- `http`, `https`, `mailto` and `tel` only (`unsupported_link_scheme`), 2048
  bytes maximum (`link_url_too_long`), and an empty URL drops the link
  (`empty_link_url`) while the item still renders.
- ASCII only (`link_url_not_ascii`). A PDF `/URI` action is a 7-bit ASCII
  string, and the engine writes the URL as given, so any character outside
  ASCII makes the engine write no link and report the warning — including
  the invisible ones that make a URL display differently from its target
  (bidi overrides, zero-width characters). Percent-encode a path or query
  (`%E9%81%93`) and write a domain name as punycode (`xn--fsq.jp`) in the
  value given as `link.url` (template or params). The ASCII check runs
  after the scheme check, so a URL whose scheme is outside the allowlist still reports
  `unsupported_link_scheme`.
- No character a URI does not allow (`link_url_invalid_character`). A space
  and any of `"` `<` `>` `\` `^` `` ` `` `{` `|` `}` have no place in a URI
  (RFC 3986), so the engine writes no link for a URL that holds one, after
  the ASCII check. Percent-encode the character (`%20` for a space; a
  telephone number takes `-` between its groups). The engine does not check
  that a `%` is followed by two hexadecimal digits, or where a `[` or `]`
  stands: a viewer that cannot open such a URL is the only harm.
- No user before the host in an `http` or `https` URL (`link_url_userinfo`).
  In `https://bank.example@evil.example/` the link opens `evil.example`
  while it reads as `bank.example`, so an `@` in the part between the scheme
  and the first `/`, `?` or `#` makes the engine write no link. Any number of
  `/` after the colon is skipped first, because a browser reads
  `https:bank@evil` as `https://bank@evil`. `user:pass@host` is refused too,
  and an `@` in the path, query or fragment, or in a `mailto:` address, is
  not. The check runs last, after the invalid-character check.

## Diagnostics

| Code | Severity | Meaning |
| --- | --- | --- |
| `unsupported_link_scheme` | warning | scheme outside http/https/mailto/tel, or control characters; link dropped |
| `link_url_not_ascii` | warning | resolved URL contains a character outside 7-bit ASCII; link dropped |
| `link_url_invalid_character` | warning | resolved URL contains a space, double quote, angle bracket, backslash, caret, backtick, curly brace or vertical bar; link dropped |
| `link_url_userinfo` | warning | resolved `http`/`https` URL has an `@` before the host; link dropped |
| `link_url_too_long` | warning | resolved URL over 2048 bytes; link dropped |
| `empty_link_url` | warning | resolved URL empty/whitespace; link dropped |
| `unknown_data_key` / `missing_data` | error / warning | `{key}` in the URL fails the usual binding checks |

Capability key: `link.url`.

## See also

- [text.md](text.md) / [image.md](image.md) — the carrying items
- [data-binding.md](data-binding.md) — `{key:format}` interpolation
- [diagnostics.md](diagnostics.md) — codes by stage
