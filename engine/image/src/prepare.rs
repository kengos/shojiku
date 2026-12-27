//! Template + params walk: load every referenced image into an
//! [`AssetStore`], enforcing the [`AssetPolicy`].
//!
//! Severity rules: template-owned (`src`) failures and every
//! policy/security violation (traversal, denied dynamic content, remote
//! URLs) are **errors**; params-owned content problems (bad base64,
//! undecodable bytes, caps) degrade to **warnings** and the item is
//! skipped, matching how `missing_data` behaves for text.

use crate::policy::AssetPolicy;
use crate::store::{Asset, AssetKind, AssetStore};
use serde_json::Value;
use sha2::{Digest, Sha256};
use shojiku_core::{Binding, BindingScope, ImageItem, Item, Template};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector, Diagnostics};
use std::collections::BTreeMap;
use std::fmt::Write;
use std::path::Path;

use bundled::AssetsRoot;

/// Cap on per-element cell images loaded for one template. Table rows ×
/// image columns and repeat elements × image items are params-controlled;
/// this one cap bounds the whole load fan-out across both.
pub const MAX_CELL_IMAGE_ASSETS: usize = 1000;

/// The most errors, and the most warnings, reported of one preparation; one
/// more diagnostic counts the rest.
const MAX_ASSET_FINDINGS: usize = 1000;

/// Store key for one per-element cell image (a `type: image` table column,
/// or an element-scoped `image` item inside a `repeat`/`repeat_flow` cell or
/// a table column's `cell:`): shared with layout so both sides compute the
/// same id.
pub fn cell_asset_key(array_key: &str, index: usize, rel_key: &str) -> String {
    format!("dyn:{array_key}[{index}].{rel_key}")
}

/// Store key for an image loaded once from a params key resolved against
/// the params root (`dyn:<key>`): the `data:` binding of an `image` item
/// with no `src:` outside any per-element cell, a `scope: document` binding
/// of an `image` item with no `src:` inside a `repeat`/`repeat_flow` cell or
/// a table column's `cell:`, and a `scope: document` table image column.
/// Shared with layout so both sides compute the same id.
pub fn document_asset_key(binding_key: &str) -> String {
    format!("dyn:{binding_key}")
}

/// The effective source of an image item (`src` wins over `data`; the
/// conflicting-both case is a validate.rs error, and a best-effort render
/// should still show the static image).
enum ResolvedSource<'a> {
    Static(&'a str),
    Dynamic(&'a Binding),
}

fn source_of(item: &ImageItem) -> Option<ResolvedSource<'_>> {
    match (&item.src, &item.data) {
        (Some(src), _) => Some(ResolvedSource::Static(src)),
        (None, Some(binding)) => Some(ResolvedSource::Dynamic(binding)),
        (None, None) => None,
    }
}

/// The most characters of a `src:` its key holds as they are.
const MAX_SRC_KEY_CHARS: usize = 1000;

/// Store key for a static `src:`: `src:<src>`, or `src-sha256:` and the
/// SHA-256 of the text in lowercase hexadecimal when it is longer than
/// [`MAX_SRC_KEY_CHARS`].
fn src_key(src: &str) -> String {
    if src.chars().nth(MAX_SRC_KEY_CHARS).is_none() {
        return format!("src:{src}");
    }
    let mut key = "src-sha256:".to_string();
    for byte in Sha256::digest(src.as_bytes()) {
        // Writing to a `String` does not fail.
        let _ = write!(key, "{byte:02x}");
    }
    key
}

fn key_of(source: &ResolvedSource<'_>) -> String {
    match source {
        ResolvedSource::Static(src) => src_key(src),
        ResolvedSource::Dynamic(binding) => document_asset_key(&binding.key),
    }
}

/// Store key for an image item's asset, shared with layout so both sides
/// compute the same id (`src:<src>` / `dyn:<params key>`). It reads the whole
/// of a `src:` over 1,000 characters each time, for a digest: a caller that
/// asks for one item many times keeps the answer.
pub fn asset_key(item: &ImageItem) -> Option<String> {
    source_of(item).map(|source| key_of(&source))
}

/// Loads every image the template references, resolving bundled paths
/// against a filesystem directory (the CLI / MCP hosts).
///
/// `assets_root` is the directory bundled assets resolve against (typically
/// the template's own directory); `None` disables bundled sources entirely.
///
/// Each distinct diagnostic is reported once, and at most the first 1,000
/// errors and 1,000 warnings are; `asset_findings_omitted` counts the rest. A
/// problem that several rows share is reported once, and when it is past the
/// limit it is counted once for each row.
pub fn prepare_assets(
    template: &Template,
    params: &Value,
    policy: &AssetPolicy,
    assets_root: Option<&Path>,
) -> (AssetStore, Diagnostics) {
    let root = assets_root.map_or(AssetsRoot::None, AssetsRoot::Dir);
    prepare_with(template, params, policy, root)
}

/// Loads every image the template references, resolving bundled paths against
/// host-injected bytes (the WASM host — no filesystem). `injected` is keyed by
/// the same relative path the template references (`.` segments dropped,
/// `/`-joined); the confinement, the caps and the limit on the diagnostics
/// match the filesystem path exactly.
pub fn prepare_assets_injected(
    template: &Template,
    params: &Value,
    policy: &AssetPolicy,
    injected: &BTreeMap<String, Vec<u8>>,
) -> (AssetStore, Diagnostics) {
    prepare_with(template, params, policy, AssetsRoot::Injected(injected))
}

/// The shared walk over both roots: the FS and injected entry points differ
/// only in the [`AssetsRoot`] they thread through.
fn prepare_with<'a>(
    template: &'a Template,
    params: &'a Value,
    policy: &'a AssetPolicy,
    assets_root: AssetsRoot<'a>,
) -> (AssetStore, Diagnostics) {
    let mut store = AssetStore::empty();
    let mut diags = DiagnosticCollector::new(MAX_ASSET_FINDINGS);
    let mut loader = Loader {
        policy,
        assets_root,
        loaded: Loaded::default(),
    };
    for (path, item) in image_items(template) {
        // Sourceless items are a validate.rs error (image_source_missing).
        let Some(source) = source_of(item) else { continue };
        let key = key_of(&source);
        if store.contains(&key) {
            continue;
        }
        let kind = match source {
            ResolvedSource::Static(src) => loader.static_asset(src, &path, &mut diags),
            ResolvedSource::Dynamic(binding) => {
                loader.dynamic_asset(item.id.as_deref(), &binding.key, params, &path, &mut diags)
            }
        };
        let Some(kind) = kind else { continue };
        insert_asset(&mut store, &mut diags, key, kind, &path);
    }
    cells::prepare_cell_assets(template, params, &mut loader, &mut store, &mut diags);
    (store, diags.finish(Code::AssetFindingsOmitted))
}

/// Records an asset, surfacing any SVG parse warnings under its path.
pub(super) fn insert_asset(
    store: &mut AssetStore,
    diags: &mut DiagnosticCollector,
    key: String,
    kind: AssetKind,
    path: &str,
) {
    if let AssetKind::Svg(tree) = &kind {
        for warning in &tree.warnings {
            diags.push(
                Diagnostic::new(Code::SvgUnsupported)
                    .arg("detail", warning.to_string())
                    .with_path(path.to_string()),
            );
        }
    }
    store.insert(Asset { id: key, kind });
}

/// Collects the image items loaded through the shared (non-scoped) path:
/// every top-level image, plus the images inside a per-element cell whose
/// source is SHARED across the elements — a static `src:`, or a `data:`
/// binding at `scope: document`. A cell's element-scoped `data:` image is
/// loaded once per element by the cell walk instead.
fn image_items(template: &Template) -> Vec<(String, &ImageItem)> {
    let mut out = Vec::new();
    for (prefix, items) in template.sections.item_lists() {
        push_images(items, prefix, false, &mut out);
    }
    out
}

/// `in_cell` is set once the walk descends into a per-element cell (a
/// `repeat`/`repeat_flow` cell or a table column's `cell:`): there only a
/// static `src:` image and a `scope: document` binding are collected
/// (shared, loaded once); an element-scoped `data:` cell image is loaded
/// per element by the cell walk instead.
fn push_images<'a>(
    items: &'a [Item],
    prefix: &str,
    in_cell: bool,
    out: &mut Vec<(String, &'a ImageItem)>,
) {
    for (index, item) in items.iter().enumerate() {
        let path = format!("{prefix}[{index}]");
        if let Item::Image(image) = item
            && (!in_cell || !is_element_scoped(image))
        {
            out.push((path.clone(), image));
        }
        // Every box but a container is a per-element cell — a `repeat`
        // cell, a `repeat_flow` card, a table column's `cell:` — whose
        // shared images (`src:`, `scope: document`) load here, its
        // element-scoped ones through the cell walk.
        for list in item.child_lists() {
            let in_cell = in_cell || list.array_key.is_some();
            push_images(&list.container.items, &list.items_path(&path), in_cell, out);
        }
    }
}

/// Whether an image's source is bound PER ELEMENT inside a cell — a
/// `data:` binding at the default `scope: element`, with no static `src:`
/// to win over it. The shared and per-element walks split on exactly this
/// predicate, so they can never both claim (or both skip) an item.
pub(super) fn is_element_scoped(image: &ImageItem) -> bool {
    image.src.is_none()
        && image
            .data
            .as_ref()
            .is_some_and(|binding| binding.scope() == BindingScope::Element)
}

/// Whether a load failure came from template content (error) or params
/// content (warning + skip).
#[derive(Clone, Copy)]
enum Origin {
    Static,
    Dynamic,
}

impl Origin {
    fn content_problem(self, message: String, path: &str) -> Diagnostic {
        let code = match self {
            Origin::Static => Code::InvalidImageAsset,
            Origin::Dynamic => Code::InvalidImageData,
        };
        Diagnostic::new(code)
            .arg("detail", message)
            .with_path(path.to_string())
    }
}

mod bundled;
mod cells;
mod load;
mod loaded;
#[cfg(test)]
mod tests;

use load::Loader;
pub(crate) use load::kind_from_bytes;
use loaded::Loaded;
