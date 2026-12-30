//! Asset loading: static (template `src:`) and dynamic (params-bound)
//! sources, path confinement, and byte->asset classification.

use crate::error::ImageError;
use crate::limits::ImageLimits;
use crate::policy::{AssetPolicy, check_byte_cap};
use crate::raster::{RasterFormat, check_gif_first_frame, checked_dimensions, sniff};
use crate::source::{DataUriPayload, SourceForm, decode_data_uri, form_of};
use crate::store::AssetKind;
use crate::svg::parse_svg;
use serde_json::Value;
use shojiku_core::resolve_path;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector, Echo};
use std::rc::Rc;
use std::sync::Arc;

use super::Origin;
use super::bundled::{AssetsRoot, locate};
use super::loaded::Loaded;

/// Loads the images of one preparation from their source strings.
pub(super) struct Loader<'a> {
    pub policy: &'a AssetPolicy,
    pub limits: &'a ImageLimits,
    pub assets_root: AssetsRoot<'a>,
    /// What the sources so far loaded to.
    pub loaded: Loaded<'a>,
}

impl<'a> Loader<'a> {
    /// Loads a template's `src:`.
    pub(super) fn static_asset(
        &mut self,
        src: &'a str,
        path: &str,
        diags: &mut DiagnosticCollector,
    ) -> Option<AssetKind> {
        let (form, text) = form_of(src);
        self.load(form, text, Origin::Static, path, diags)
    }

    /// Resolves a params-bound image value under the policy.
    pub(super) fn dynamic_asset(
        &mut self,
        item_id: Option<&str>,
        key: &str,
        params: &'a Value,
        path: &str,
        diags: &mut DiagnosticCollector,
    ) -> Option<AssetKind> {
        if self.policy.is_denied(item_id) {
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
        self.dynamic_value(item_id, raw, path, diags)
    }

    /// Loads one params-supplied image string (the tail of
    /// [`dynamic_asset`](Self::dynamic_asset), shared with per-element
    /// table-cell assets — the caller has already resolved the value and
    /// checked the deny list).
    pub(super) fn dynamic_value(
        &mut self,
        item_id: Option<&str>,
        raw: &'a str,
        path: &str,
        diags: &mut DiagnosticCollector,
    ) -> Option<AssetKind> {
        let (form, text) = form_of(raw);
        // Selecting a bundled asset stays within compile-time content, so
        // it is allowed even under BundledOnly (unless the item is denied,
        // which the caller checked).
        let inline = matches!(form, SourceForm::DataUri | SourceForm::SvgText);
        if inline && !self.policy.allows_inline_dynamic(item_id) {
            dynamic_denied(" for this item", path, diags);
            return None;
        }
        self.load(form, text, Origin::Dynamic, path, diags)
    }

    /// Loads a source the policy accepts from this user, or takes what the
    /// same source loaded to before, and reports a failure at the user's
    /// `path`.
    fn load(
        &mut self,
        form: SourceForm,
        text: &'a str,
        origin: Origin,
        path: &str,
        diags: &mut DiagnosticCollector,
    ) -> Option<AssetKind> {
        let limits = self.limits;
        let load: fn(&str, &ImageLimits) -> Result<AssetKind, ImageError> = match form {
            SourceForm::Remote => {
                remote_rejected(text, path, diags);
                return None;
            }
            SourceForm::Bundled => return self.bundled_asset(text, origin, path, diags),
            SourceForm::DataUri => data_uri_kind,
            SourceForm::SvgText => svg_text_kind,
        };
        let outcome = self.loaded.text(text, |_| Rc::new(load(text, limits)));
        report_inline(&outcome, origin, path, diags)
    }

    fn bundled_asset(
        &mut self,
        rel: &'a str,
        origin: Origin,
        path: &str,
        diags: &mut DiagnosticCollector,
    ) -> Option<AssetKind> {
        let (root, limits) = (self.assets_root, self.limits);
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
        let outcome = self.loaded.text(rel, |loaded| match locate(root, rel) {
            Ok(file) => loaded.file(file.name(), || {
                file.read(limits)
                    .and_then(|bytes| kind_from_bytes(bytes, limits))
            }),
            Err(err) => Rc::new(Err(err)),
        });
        report_bundled(&outcome, rel, origin, path, diags)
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
fn data_uri_kind(uri: &str, limits: &ImageLimits) -> Result<AssetKind, ImageError> {
    decode_data_uri(uri, limits.max_bytes()).and_then(|payload| match payload {
        DataUriPayload::Bytes(bytes) => kind_from_bytes(bytes, limits),
        DataUriPayload::Svg(text) => svg_kind(&text, limits),
    })
}

/// Builds an SVG asset from SVG markup carried in the source string, after
/// checking the markup's byte length against the byte cap.
fn svg_text_kind(text: &str, limits: &ImageLimits) -> Result<AssetKind, ImageError> {
    check_byte_cap(text.len() as u64, limits.max_bytes())?;
    svg_kind(text, limits)
}

/// Returns the asset in `result` when loading inline content (a `data:` URI
/// or SVG markup) succeeded. When `result` is an error, pushes it as
/// `invalid_image_asset` (template `src:`) or `invalid_image_data` (params
/// value), chosen by `origin`, and returns `None`.
fn report_inline(
    result: &Result<AssetKind, ImageError>,
    origin: Origin,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    match result {
        Ok(kind) => Some(kind.clone()),
        Err(err) => {
            diags.push(origin.content_problem(format!("inline image: {err}"), path));
            None
        }
    }
}

/// Returns the asset in `result` when loading the bundled path `rel`
/// succeeded, and reports the error in it otherwise.
fn report_bundled(
    result: &Result<AssetKind, ImageError>,
    rel: &str,
    origin: Origin,
    path: &str,
    diags: &mut DiagnosticCollector,
) -> Option<AssetKind> {
    let diagnostic = match result {
        Ok(kind) => return Some(kind.clone()),
        // Escaping the assets root is a security violation regardless of
        // who supplied the path.
        Err(ImageError::Traversal(p)) => Diagnostic::new(Code::AssetTraversal)
            .arg("path", p.as_str())
            .with_path(path.to_string()),
        Err(err) => origin.content_problem(format!("asset `{}`: {err}", Echo::inline(rel)), path),
    };
    diags.push(diagnostic);
    None
}

/// Builds an asset from raw bytes: raster by magic bytes, else SVG if it
/// looks like markup. The caller has already enforced the byte cap.
pub(crate) fn kind_from_bytes(
    bytes: Vec<u8>,
    limits: &ImageLimits,
) -> Result<AssetKind, ImageError> {
    if let Some(format) = sniff(&bytes) {
        let (width_px, height_px) = checked_dimensions(&bytes, limits)?;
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
        return svg_kind(&text, limits);
    }
    Err(ImageError::Bad("unrecognized image format".to_string()))
}

fn svg_kind(text: &str, limits: &ImageLimits) -> Result<AssetKind, ImageError> {
    Ok(AssetKind::Svg(Arc::new(parse_svg(text, limits)?)))
}
