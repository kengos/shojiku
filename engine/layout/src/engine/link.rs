//! Hyperlink resolution: interpolates `link.url` against the
//! current data scope, then gates the resolved value before it enters
//! the tree — layout is the trust boundary; renderers emit whatever the
//! tree carries without judgment.

use crate::tree::{LayoutItem, TextBlock};
use shojiku_core::{Bindings, Link};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};

use super::Ctx;

/// Longest URL a link may carry, in bytes. Params are untrusted; the
/// cap bounds what a hostile value can grow the PDF (and any downstream
/// echo) by, mirroring the QR content cap.
pub(crate) const MAX_LINK_URL: usize = 2048;

/// Why a resolved URL was rejected. A pure enum so every hostile branch
/// is unit-testable without a layout pass.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum LinkReject {
    /// Empty (or whitespace-only) after interpolation.
    Empty,
    /// Over [`MAX_LINK_URL`] bytes.
    TooLong,
    /// Contains control characters (smuggling / viewer-confusion risk).
    Control,
    /// Scheme outside the allowlist — a PDF `/URI` action reaches the
    /// reader's machine, so `file:`/`javascript:`/anything unknown is
    /// dropped rather than passed through.
    Scheme,
    /// Contains a character outside 7-bit ASCII. A PDF `/URI` action is a
    /// 7-bit ASCII string (ISO 32000-1, Table 206, URI actions), and the
    /// renderer writes the URL's UTF-8 bytes into it unchanged, so a
    /// non-ASCII character is not a valid `/URI` byte. The ASCII check also
    /// refuses the invisible characters that make a URL display differently
    /// from its target (bidi overrides, zero-width characters). To link to a
    /// URL with a non-ASCII path, query or host, the author percent-encodes
    /// the path or query and writes the host as punycode.
    NotAscii,
    /// Contains one of [`URI_EXCLUDED`] (the space included). RFC 3986 has no
    /// place for them, so a viewer reads the URL differently (or not at all);
    /// the author percent-encodes them.
    InvalidCharacter,
    /// An `http:` or `https:` URL whose authority holds an `@`
    /// (`https://bank.example@evil.example/`): the text before the `@` is
    /// userinfo, so the link opens a different host than it reads as.
    Userinfo,
}

/// The ASCII characters RFC 3986 has no place for: the space, `"`, `<`, `>`,
/// `\`, `^`, a backtick, `{`, `|` and `}`. `%` is not validated (`%zz` only
/// fails to open in a viewer), nor is the position of `[` and `]`.
pub(crate) const URI_EXCLUDED: &[u8] = b" \"<>\\^`{|}";

/// Gates one resolved URL: `Ok` carries the trimmed form to emit.
///
/// The checks run in this order: empty, over [`MAX_LINK_URL`] bytes, control
/// character, scheme, non-ASCII character, [`URI_EXCLUDED`] byte (the space
/// included), userinfo. Each check runs after the ones before it, so an input
/// refused earlier keeps its result (an input outside the scheme allowlist
/// still returns `Err(LinkReject::Scheme)`). An accepted URL is trimmed,
/// within the cap, made only of the bytes `0x20..=0x7E` except the
/// [`URI_EXCLUDED`] ones, and, for `http:` and `https:`, has no `@` in its
/// authority.
pub(crate) fn check_link_url(url: &str) -> Result<&str, LinkReject> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err(LinkReject::Empty);
    }
    if trimmed.len() > MAX_LINK_URL {
        return Err(LinkReject::TooLong);
    }
    if trimmed.chars().any(char::is_control) {
        return Err(LinkReject::Control);
    }
    let allowed = ["http:", "https:", "mailto:", "tel:"];
    if !allowed
        .iter()
        .any(|scheme| starts_with_ignore_case(trimmed, scheme))
    {
        return Err(LinkReject::Scheme);
    }
    if !trimmed.is_ascii() {
        return Err(LinkReject::NotAscii);
    }
    if trimmed.bytes().any(|byte| URI_EXCLUDED.contains(&byte)) {
        return Err(LinkReject::InvalidCharacter);
    }
    if http_authority(trimmed).is_some_and(|authority| authority.contains('@')) {
        return Err(LinkReject::Userinfo);
    }
    Ok(trimmed)
}

/// The authority of an `http:` or `https:` URL, `None` for any other
/// scheme. The WHATWG URL parser reads `https:bank@evil` and
/// `https:///bank@evil` as `https://bank@evil`, so every `/` after the colon
/// is skipped; the authority then runs to the next `/`, `?` or `#`.
fn http_authority(url: &str) -> Option<&str> {
    let rest = ["https:", "http:"]
        .iter()
        .find(|scheme| starts_with_ignore_case(url, scheme))
        .map(|scheme| url[scheme.len()..].trim_start_matches('/'))?;
    rest.split(['/', '?', '#']).next()
}

/// ASCII-case-insensitive prefix test (schemes are ASCII; `JaVaScRiPt:`
/// must not slip past a case-sensitive match).
fn starts_with_ignore_case(value: &str, prefix: &str) -> bool {
    value
        .as_bytes()
        .get(..prefix.len())
        .is_some_and(|head| head.eq_ignore_ascii_case(prefix.as_bytes()))
}

impl<'a, 'b> Ctx<'a, 'b> {
    /// Resolves a `link:` to the URL the tree will carry: `{key}`
    /// interpolation against the current scope (per-element inside
    /// `repeat` cells, like text content) through the OWNING item's
    /// `bindings` declarations, then the [`check_link_url`] gate. A
    /// rejected URL warns and drops the link (fail closed); messages
    /// never echo the URL — params control it and its length.
    pub(super) fn resolve_link(
        &mut self,
        link: Option<&Link>,
        bindings: &Bindings,
    ) -> Option<String> {
        let link = link?;
        // `resolve_content` with static text is always `Some`.
        let url = self.resolve_content(Some(&link.url), None, bindings)?;
        match check_link_url(&url) {
            Ok(trimmed) => Some(trimmed.to_string()),
            Err(LinkReject::Empty) => {
                self.diags.push(Diagnostic::new(Code::EmptyLinkUrl));
                None
            }
            Err(LinkReject::TooLong) => {
                self.diags
                    .push(Diagnostic::new(Code::LinkUrlTooLong).arg("max", MAX_LINK_URL));
                None
            }
            Err(LinkReject::Control | LinkReject::Scheme) => {
                self.diags
                    .push(Diagnostic::new(Code::UnsupportedLinkScheme));
                None
            }
            Err(LinkReject::NotAscii) => {
                self.diags.push(Diagnostic::new(Code::LinkUrlNotAscii));
                None
            }
            Err(LinkReject::InvalidCharacter) => {
                self.diags
                    .push(Diagnostic::new(Code::LinkUrlInvalidCharacter));
                None
            }
            Err(LinkReject::Userinfo) => {
                self.diags.push(Diagnostic::new(Code::LinkUrlUserinfo));
                None
            }
        }
    }
}

/// Whether these drawn items carry at least one link — the value of
/// `PlacedBox.linked`, read off what the item actually DREW rather than off
/// what it authored.
///
/// Asking the drawn tree, instead of stamping at each of the five
/// `resolve_link` call sites, is what lets ONE function answer for plain
/// text, rich spans, vertical text, a per-span `link:` and an image: every
/// one of them ends as a `link` on a tree primitive, and a URL
/// [`Ctx::resolve_link`] rejected ends as `None` there. It mirrors
/// `render-pdf`'s `collect_annotations` walk — same items, same recursion
/// into clip groups (a `fit: cover` image is wrapped in one). The walk also
/// cuts each link to its clip groups and writes none for a link that is cut
/// away completely; this flag does not depend on clipping.
///
/// No clip-depth cap, unlike the renderer's walk: this reads an atom
/// layout has just built, whose nesting is bounded by construction, never
/// a deserialized tree a caller handed in.
///
/// Written as explicit loops rather than `any(|…|)`: a closure that never
/// RUNS — the inner one, for a block with no lines — is an uncovered
/// region under `cargo-llvm-cov`, and the metrics builder next door
/// already carries the same note.
pub(super) fn linked(items: &[LayoutItem]) -> bool {
    for item in items {
        let hit = match item {
            LayoutItem::Clip(clip) => linked(&clip.items),
            LayoutItem::Text(block) => text_linked(block),
            LayoutItem::Image(shape) => shape.link.is_some(),
            // Shapes carry no links (a mark is not a hyperlink target) —
            // the same enumeration `collect_annotations` makes.
            LayoutItem::Rect(_) | LayoutItem::Line(_) | LayoutItem::Path(_) => false,
        };
        if hit {
            return true;
        }
    }
    false
}

/// A block is linked by its OWN `link:` (a plain block, or a rich one
/// whose spans inherit it) or by any single run's.
fn text_linked(block: &TextBlock) -> bool {
    if block.link.is_some() {
        return true;
    }
    for line in &block.lines {
        for run in &line.runs {
            if run.link.is_some() {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
mod tests;
