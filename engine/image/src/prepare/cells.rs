//! Scoped per-element cell asset preparation: `type: image` table
//! columns and `image` items inside a per-element cell — a
//! `repeat`/`repeat_flow` cell or a table column's `cell:` — each load
//! one asset per bound array element (`dyn:<array>[<i>].<key>`), all
//! sharing one load-fanout cap. Cell images with a static `src:` or a
//! `scope: document` binding load once, through the shared walk in
//! `prepare.rs`.

use serde_json::Value;
use shojiku_core::{BindingScope, ColumnType, TableItem, Template, resolve_path};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector};

mod walk;

use super::assets::Assets;
use super::load::{Answer, Loader, dynamic_denied};
use super::{cell_asset_key, document_asset_key};
use crate::limits::cell_images_setting;
use walk::{element_cell_images, tables};

/// The most array elements looked at for an image, over all image columns
/// and cell images of a template: an element without an image, or with one
/// that is refused before `check_decodes`, does not count against
/// `maxCellImages`. It is also the most `maxCellImages` can be (`limits.rs`).
pub(crate) const MAX_CHECKED_ELEMENTS: usize = 1_000_000;

/// The shared load-fanout cap: rows × image columns (and repeat elements ×
/// image items) are params-controlled, so one pair of counters bounds every
/// per-element asset load across tables AND repeat cells. Reaching the cap
/// reports it and stops the whole walk, so it is reported at most once.
struct Cap {
    /// The most images counted.
    max_counted: usize,
    /// Images inserted, or that their decoder refused when it was asked.
    counted: usize,
    /// Elements looked at, whether or not they loaded an image.
    checked: usize,
}

impl Cap {
    fn new(max_counted: usize) -> Self {
        Self {
            max_counted,
            counted: 0,
            checked: 0,
        }
    }

    /// Takes one more element to look at, counts it and returns `true`. When
    /// a cap is reached, warns with that cap and returns `false`: the caller
    /// stops. The cap on the elements looked at is fixed, so the number in
    /// that warning is not the value of `maxCellImages` and it names no
    /// setting.
    fn take(&mut self, path: &str, diags: &mut DiagnosticCollector) -> bool {
        let (max, setting) = if self.counted >= self.max_counted {
            (self.max_counted, cell_images_setting(self.max_counted))
        } else if self.checked >= MAX_CHECKED_ELEMENTS {
            (MAX_CHECKED_ELEMENTS, None)
        } else {
            self.checked += 1;
            return true;
        };
        diags.push(
            Diagnostic::new(Code::CellImageAssetsCapped)
                .arg("max", max)
                .with_setting(setting)
                .with_path(path.to_string()),
        );
        false
    }

    fn record(&mut self) {
        self.counted += 1;
    }
}

/// Prepares every per-element cell image — `type: image` table columns and
/// element-scoped `image` items inside `repeat`/`repeat_flow` cells and
/// table column `cell:`s — under one shared cap.
pub(super) fn prepare_cell_assets<'a>(
    template: &Template,
    params: &'a Value,
    loader: &mut Loader<'a>,
    assets: &mut Assets,
    diags: &mut DiagnosticCollector,
) {
    let mut cap = Cap::new(loader.limits.max_cell_images());
    for (path, table) in tables(template) {
        if table_column_assets(table, &path, params, loader, assets, diags, &mut cap) {
            return;
        }
    }
    for cell in element_cell_images(template) {
        if load_cell_image(&cell, params, loader, assets, diags, &mut cap) {
            return;
        }
    }
}

/// Loads each row's per-element asset for every `type: image` column of one
/// table. Returns `true` once the shared cap is hit (caller stops).
fn table_column_assets<'a>(
    table: &TableItem,
    path: &str,
    params: &'a Value,
    loader: &mut Loader<'a>,
    assets: &mut Assets,
    diags: &mut DiagnosticCollector,
    cap: &mut Cap,
) -> bool {
    for column in &table.columns {
        if column.column_type() != ColumnType::Image {
            continue;
        }
        let Some(binding) = &column.data else {
            continue;
        };
        let ident = column.id.as_deref();
        if loader.policy.is_denied(ident) {
            dynamic_denied(" for this column", path, diags);
            continue;
        }
        // A `scope: document` column shows ONE image in every row, so it
        // loads once off top-level params under the shared `dyn:<key>`
        // id — matching what layout asks for — and never consumes the
        // per-element cap.
        if binding.scope() == BindingScope::Document {
            let key = document_asset_key(&binding.key);
            let value = resolve_path(params, &binding.key).and_then(Value::as_str);
            load_element(&key, ident, value, loader, assets, diags, path);
            continue;
        }
        let cell = CellImage {
            array_key: &table.data.key,
            binding_key: &binding.key,
            ident,
            path: path.to_string(),
        };
        if load_per_element(&cell, params, loader, assets, diags, cap) {
            return true;
        }
    }
    false
}

/// A per-element image binding with the bound array key it is
/// element-scoped to, its policy id and its diagnostics path: either an
/// element-scoped `data:`-bound `image` item inside a `repeat`/`repeat_flow`
/// cell or a table column's `cell:`, or a `type: image` table column (array
/// key = the table's `data:` key, binding key = the column's `data:` key).
/// Cell images with a static `src:` or a `scope: document` binding load once
/// through the shared walk in `prepare.rs` instead.
pub(super) struct CellImage<'a> {
    pub(super) array_key: &'a str,
    pub(super) binding_key: &'a str,
    pub(super) ident: Option<&'a str>,
    pub(super) path: String,
}

/// Loads one element-scoped `image` item inside a `repeat`/`repeat_flow`
/// cell or a table column's `cell:`: unless the deny list names the item's
/// id, its `data:` binding loads one asset per bound element
/// (`dyn:<array>[<i>].<key>`) under the shared cap. Returns `true` once the
/// cap is hit.
fn load_cell_image<'a>(
    cell: &CellImage<'_>,
    params: &'a Value,
    loader: &mut Loader<'a>,
    assets: &mut Assets,
    diags: &mut DiagnosticCollector,
    cap: &mut Cap,
) -> bool {
    if loader.policy.is_denied(cell.ident) {
        dynamic_denied(" for this image", &cell.path, diags);
        return false;
    }
    load_per_element(cell, params, loader, assets, diags, cap)
}

/// Loads one asset per element of the array at `cell.array_key`
/// (`dyn:<array>[<i>].<key>`) under the shared cap, which is checked
/// before each element and counts it, and counts an image that was inserted,
/// or that its decoder refused in this call.
/// Returns `true` once the cap is hit; `prepare_cell_assets` then loads no
/// further cell asset. The caller must check the deny list before calling
/// this function.
fn load_per_element<'a>(
    cell: &CellImage<'_>,
    params: &'a Value,
    loader: &mut Loader<'a>,
    assets: &mut Assets,
    diags: &mut DiagnosticCollector,
    cap: &mut Cap,
) -> bool {
    let path = cell.path.as_str();
    // A missing or non-array value at `cell.array_key` loads no asset;
    // layout reports it (`missing_data` / `not_an_array`) when it places
    // the table, `repeat` or `repeat_flow`.
    let Some(Value::Array(elems)) = resolve_path(params, cell.array_key) else {
        return false;
    };
    for (index, elem) in elems.iter().enumerate() {
        if !cap.take(path, diags) {
            return true;
        }
        let key = cell_asset_key(cell.array_key, index, cell.binding_key);
        // A missing/non-string element degrades like missing text
        // (the cell renders empty; layout warns missing_asset).
        let value = resolve_path(elem, cell.binding_key).and_then(Value::as_str);
        if load_element(&key, cell.ident, value, loader, assets, diags, path) {
            cap.record();
        }
    }
    false
}

/// Loads one already-keyed element asset. Returns `true` when the image was
/// inserted, or when its decoder refused it in this call (the caller counts it
/// against the cap); a duplicate key, a missing/non-string value, a refusal
/// without the decoder and one that was known load nothing and return `false`.
fn load_element<'a>(
    key: &str,
    ident: Option<&str>,
    value: Option<&'a str>,
    loader: &mut Loader<'a>,
    assets: &mut Assets,
    diags: &mut DiagnosticCollector,
    path: &str,
) -> bool {
    if assets.contains(key) {
        return false;
    }
    let Some(raw) = value else {
        return false;
    };
    match loader.dynamic_value(ident, raw, path, diags) {
        Answer::Asset(kind) => {
            assets.insert(key.to_string(), kind, path, diags);
            true
        }
        Answer::RefusedByDecoder => true,
        Answer::Refused => false,
    }
}
