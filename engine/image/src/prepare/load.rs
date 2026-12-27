//! Asset loading: static (template `src:`) and dynamic (params-bound)
//! sources, path confinement, and byte->asset classification.

use crate::error::ImageError;
use crate::policy::{AssetPolicy, check_byte_cap};
use crate::raster::{RasterFormat, check_gif_first_frame, checked_dimensions, sniff};
use crate::source::{DataUriPayload, ImageSource, classify, decode_data_uri};
use crate::store::AssetKind;
use crate::svg::parse_svg;
use serde_json::Value;
use shojiku_core::resolve_path;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector, Echo};
use std::sync::Arc;

use super::Origin;
use super::bundled::{AssetsRoot, load_bytes};

pub(super) fn static_asset(
    src: &str,
    policy: &AssetPolicy,
    root: AssetsRoot<'_>,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    match classify(src) {
        ImageSource::Remote(url) => {
            remote_rejected(&url, path, diags);
            None
        }
        ImageSource::DataUri(uri) => {
            report_inline(data_uri_kind(&uri, policy), Origin::Static, path, diags)
        }
        ImageSource::SvgText(text) => {
            report_inline(svg_text_kind(&text, policy), Origin::Static, path, diags)
        }
        ImageSource::Bundled(rel) => bundled_kind(&rel, policy, root, Origin::Static, path, diags),
    }
}

/// Resolves a params-bound image value under the policy.
pub(super) fn dynamic_asset(
    item_id: Option<&str>,
    key: &str,
    params: &Value,
    policy: &AssetPolicy,
    root: AssetsRoot<'_>,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    if policy.is_denied(item_id) {
        dynamic_denied(" for this item", path, diags);
        return None;
    }
    let Some(value) = resolve_path(params, key) else {
        diags.push(
            Diagnostic::new(Code::MissingData)
                .arg("scope", "")
                .arg("key", key)
                .with_path(path.to_string()),
        );
        return None;
    };
    let Some(raw) = value.as_str() else {
        diags.push(
            Diagnostic::new(Code::InvalidImageData)
                .arg(
                    "detail",
                    format!("params value at `{}` is not a string", Echo::inline(key)),
                )
                .with_path(path.to_string()),
        );
        return None;
    };
    dynamic_value(item_id, raw, policy, root, path, diags)
}

/// Classifies and loads one params-supplied image string (the tail of
/// [`dynamic_asset`], shared with per-element table-cell assets — the
/// caller has already resolved the value and checked the deny list).
pub(super) fn dynamic_value(
    item_id: Option<&str>,
    raw: &str,
    policy: &AssetPolicy,
    root: AssetsRoot<'_>,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    match classify(raw) {
        ImageSource::Remote(url) => {
            remote_rejected(&url, path, diags);
            None
        }
        // Selecting a bundled asset stays within compile-time content, so
        // it is allowed even under BundledOnly (unless the item is denied,
        // checked above).
        ImageSource::Bundled(rel) => bundled_kind(&rel, policy, root, Origin::Dynamic, path, diags),
        ImageSource::DataUri(_) | ImageSource::SvgText(_)
            if !policy.allows_inline_dynamic(item_id) =>
        {
            dynamic_denied(" for this item", path, diags);
            None
        }
        ImageSource::DataUri(uri) => {
            report_inline(data_uri_kind(&uri, policy), Origin::Dynamic, path, diags)
        }
        ImageSource::SvgText(text) => {
            report_inline(svg_text_kind(&text, policy), Origin::Dynamic, path, diags)
        }
    }
}

fn remote_rejected(url: &str, path: &str, diags: &mut DiagnosticCollector) {
    diags.push(
        Diagnostic::new(Code::RemoteAssetUnsupported)
            .arg("url", url)
            .with_path(path.to_string()),
    );
}

/// Pushes `dynamic_image_denied` for a holder whose params-supplied image
/// content the policy refuses. `scope` is the holder wording the message
/// inserts (`" for this item"`, `" for this column"`, `" for this image"`).
pub(super) fn dynamic_denied(scope: &str, path: &str, diags: &mut DiagnosticCollector) {
    diags.push(
        Diagnostic::new(Code::DynamicImageDenied)
            .arg("scope", scope)
            .with_path(path.to_string()),
    );
}

/// Builds an asset from a `data:` URI carried in the source string: a
/// payload of any MIME type other than `image/svg+xml` is classified by its
/// bytes as a raster or SVG asset; an `image/svg+xml` payload is parsed as
/// an SVG asset. [`decode_data_uri`] checks the byte cap.
fn data_uri_kind(uri: &str, policy: &AssetPolicy) -> Result<AssetKind, ImageError> {
    decode_data_uri(uri, policy.max_asset_bytes).and_then(|payload| match payload {
        DataUriPayload::Bytes(bytes) => kind_from_bytes(bytes, policy),
        DataUriPayload::Svg(text) => svg_kind(&text, policy),
    })
}

/// Builds an SVG asset from SVG markup carried in the source string, after
/// checking the markup's byte length against the policy's byte cap.
fn svg_text_kind(text: &str, policy: &AssetPolicy) -> Result<AssetKind, ImageError> {
    check_byte_cap(text.len() as u64, policy.max_asset_bytes)?;
    svg_kind(text, policy)
}

/// Returns the asset in `result` when loading inline content (a `data:` URI
/// or SVG markup) succeeded. When `result` is an error, pushes it as
/// `invalid_image_asset` (template `src:`) or `invalid_image_data` (params
/// value), chosen by `origin`, and returns `None`.
fn report_inline(
    result: Result<AssetKind, ImageError>,
    origin: Origin,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    match result {
        Ok(kind) => Some(kind),
        Err(err) => {
            diags.push(origin.content_problem(format!("inline image: {err}"), path));
            None
        }
    }
}

fn bundled_kind(
    rel: &str,
    policy: &AssetPolicy,
    root: AssetsRoot<'_>,
    origin: Origin,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    // No configured root is distinct from a load failure — an author with
    // no assets directory gets the actionable `assets_root_missing`.
    if matches!(root, AssetsRoot::None) {
        diags.push(
            Diagnostic::new(Code::AssetsRootMissing)
                .arg("path", rel)
                .with_path(path.to_string()),
        );
        return None;
    }
    match load_bytes(&root, rel, policy).and_then(|bytes| kind_from_bytes(bytes, policy)) {
        Ok(kind) => Some(kind),
        // Escaping the assets root is a security violation regardless of
        // who supplied the path.
        Err(ImageError::Traversal(p)) => {
            diags.push(
                Diagnostic::new(Code::AssetTraversal)
                    .arg("path", p)
                    .with_path(path.to_string()),
            );
            None
        }
        Err(err) => {
            diags.push(
                origin.content_problem(format!("asset `{}`: {err}", Echo::inline(rel)), path),
            );
            None
        }
    }
}

/// Builds an asset from raw bytes: raster by magic bytes, else SVG if it
/// looks like markup. The caller has already enforced the byte cap.
pub(crate) fn kind_from_bytes(
    bytes: Vec<u8>,
    policy: &AssetPolicy,
) -> Result<AssetKind, ImageError> {
    if let Some(format) = sniff(&bytes) {
        let (width_px, height_px) = checked_dimensions(&bytes, policy.max_pixels)?;
        if format == RasterFormat::Gif {
            check_gif_first_frame(&bytes)?;
        }
        return Ok(AssetKind::Raster {
            format,
            bytes: Arc::new(bytes),
            width_px,
            height_px,
        });
    }
    if bytes.iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'<') {
        let text = String::from_utf8(bytes)
            .map_err(|_| ImageError::Bad("markup is not valid UTF-8".to_string()))?;
        return svg_kind(&text, policy);
    }
    Err(ImageError::Bad("unrecognized image format".to_string()))
}

fn svg_kind(text: &str, policy: &AssetPolicy) -> Result<AssetKind, ImageError> {
    Ok(AssetKind::Svg(Arc::new(parse_svg(
        text,
        &policy.svg_limits,
    )?)))
}
