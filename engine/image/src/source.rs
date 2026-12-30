//! Classification and decoding of raw image source strings.
//!
//! A source string arrives from a template `src` or a params value. It is
//! classified *before* any policy decision so `prepare_assets` can apply
//! different rules per form (bundled selection vs. inline content vs.
//! remote URL).

use crate::error::ImageError;
use crate::policy::check_byte_cap;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use shojiku_diagnostics::Echo;

/// Where an image's bytes come from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImageSource {
    /// Relative path of an asset bundled with the template.
    Bundled(String),
    /// `data:<mime>;base64,<payload>` — content carried inline.
    DataUri(String),
    /// Inline SVG markup.
    SvgText(String),
    /// http(s) URL. Recognized so policy can reject it explicitly — the
    /// engine never fetches over the network.
    Remote(String),
}

/// The form of a source string: [`ImageSource`] without the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum SourceForm {
    Bundled,
    DataUri,
    SvgText,
    Remote,
}

/// The form of a raw source string, and its text without the white space
/// around it.
pub(crate) fn form_of(raw: &str) -> (SourceForm, &str) {
    let text = raw.trim();
    let form = if text.starts_with("data:") {
        SourceForm::DataUri
    } else if text.starts_with('<') {
        SourceForm::SvgText
    } else if text.starts_with("http://") || text.starts_with("https://") {
        SourceForm::Remote
    } else {
        SourceForm::Bundled
    };
    (form, text)
}

/// Classifies a raw source string by shape.
pub fn classify(raw: &str) -> ImageSource {
    let (form, text) = form_of(raw);
    let text = text.to_string();
    match form {
        SourceForm::Bundled => ImageSource::Bundled(text),
        SourceForm::DataUri => ImageSource::DataUri(text),
        SourceForm::SvgText => ImageSource::SvgText(text),
        SourceForm::Remote => ImageSource::Remote(text),
    }
}

/// Decoded payload of a data URI.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DataUriPayload {
    /// Raster bytes (format still to be sniffed — the MIME is not trusted).
    Bytes(Vec<u8>),
    /// SVG markup (`image/svg+xml`).
    Svg(String),
}

/// Decodes a base64 `data:` URI.
///
/// `max_bytes` caps the decoded size, which the encoded length and its
/// padding give *before* decoding, so an oversized payload is rejected
/// without allocating for it.
pub fn decode_data_uri(uri: &str, max_bytes: usize) -> Result<DataUriPayload, ImageError> {
    let rest = uri
        .strip_prefix("data:")
        .ok_or_else(|| ImageError::Bad("not a data URI".to_string()))?;
    let (header, payload) = rest
        .split_once(',')
        .ok_or_else(|| ImageError::Bad("data URI has no `,` separator".to_string()))?;
    let mime = header
        .strip_suffix(";base64")
        .ok_or_else(|| ImageError::Bad("only base64 data URIs are supported".to_string()))?;
    // Every 4 base64 chars decode to 3 bytes, less one for each `=` that
    // pads the last 4. A payload of another shape fails to decode below.
    let padding = payload.bytes().rev().take(2).filter(|b| *b == b'=');
    let decoded = (payload.len() / 4 * 3).saturating_sub(padding.count());
    check_byte_cap(decoded as u64, max_bytes)?;
    let bytes = STANDARD.decode(payload).map_err(|e| {
        ImageError::Bad(format!(
            "invalid base64 payload: {}",
            Echo::inline(&e.to_string())
        ))
    })?;
    if mime.eq_ignore_ascii_case("image/svg+xml") {
        let text = String::from_utf8(bytes)
            .map_err(|_| ImageError::Bad("svg payload is not valid UTF-8".to_string()))?;
        Ok(DataUriPayload::Svg(text))
    } else {
        Ok(DataUriPayload::Bytes(bytes))
    }
}

#[cfg(test)]
mod tests;
