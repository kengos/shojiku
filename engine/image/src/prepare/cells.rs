//! Scoped per-element cell asset preparation: `type: image` table
//! columns and `image` items inside a per-element cell — a
//! `repeat`/`repeat_flow` cell or a table column's `cell:` — each load
//! one asset per bound array element (`dyn:<array>[<i>].<key>`), all
//! sharing one load-fanout cap. Cell images with a static `src:` or a
//! `scope: document` binding load once, through the shared walk in
//! `prepare.rs`.

use crate::policy::AssetPolicy;
use crate::store::AssetStore;
use serde_json::Value;
use shojiku_core::{BindingScope, ColumnType, TableItem, Template, resolve_path};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector};

mod walk;

use super::bundled::AssetsRoot;
use super::load::{dynamic_denied, dynamic_value};
use super::{MAX_CELL_IMAGE_ASSETS, cell_asset_key, document_asset_key, insert_asset};
use walk::{element_cell_images, tables};

/// The bindings a per-element cell walk shares: the policy, the assets
/// root, and the growing store/diagnostics — bundled so the two cell
/// walks (table columns, repeat cells) keep signatures under the limit.
pub(super) struct CellCtx<'a> {
    pub policy: &'a AssetPolicy,
    pub assets_root: AssetsRoot<'a>,
}

/// The shared load-fanout cap: rows × image columns (and repeat elements ×
/// image items) are params-controlled, so one counter bounds every
/// per-element asset load across tables AND repeat cells. Reaching the cap
/// reports it and stops the whole walk, so it is reported at most once.
#[derive(Default)]
struct Cap {
    loaded: usize,
}

impl Cap {
    /// Whether the cap is reached; warns and stops the caller when it is.
    /// Only successful loads count, so skips don't consume it.
    fn full(&mut self, path: &str, diags: &mut DiagnosticCollector) -> bool {
        if self.loaded >= MAX_CELL_IMAGE_ASSETS {
            diags.push(
                Diagnostic::new(Code::CellImageAssetsCapped)
                    .arg("max", MAX_CELL_IMAGE_ASSETS)
                    .with_path(path.to_string()),
            );
            return true;
        }
        false
    }

    fn record(&mut self) {
        self.loaded += 1;
    }
}

/// Prepares every per-element cell image — `type: image` table columns and
/// element-scoped `image` items inside `repeat`/`repeat_flow` cells and
/// table column `cell:`s — under one shared cap.
pub(super) fn prepare_cell_assets(
    template: &Template,
    params: &Value,
    ctx: &CellCtx<'_>,
    store: &mut AssetStore,
    diags: &mut DiagnosticCollector,
) {
    let mut cap = Cap::default();
    for (path, table) in tables(template) {
        if table_column_assets(table, &path, params, ctx, store, diags, &mut cap) {
            return;
        }
    }
    for cell in element_cell_images(template) {
        if load_cell_image(&cell, params, ctx, store, diags, &mut cap) {
            return;
        }
    }
}

/// Loads each row's per-element asset for every `type: image` column of one
/// table. Returns `true` once the shared cap is hit (caller stops).
fn table_column_assets(
    table: &TableItem,
    path: &str,
    params: &Value,
    ctx: &CellCtx<'_>,
    store: &mut AssetStore,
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
        if ctx.policy.is_denied(ident) {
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
            load_element(&key, ident, value, ctx, store, diags, path);
            continue;
        }
        let cell = CellImage {
            array_key: &table.data.key,
            binding_key: &binding.key,
            ident,
            path: path.to_string(),
        };
        if load_per_element(&cell, params, ctx, store, diags, cap) {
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
fn load_cell_image(
    cell: &CellImage<'_>,
    params: &Value,
    ctx: &CellCtx<'_>,
    store: &mut AssetStore,
    diags: &mut DiagnosticCollector,
    cap: &mut Cap,
) -> bool {
    if ctx.policy.is_denied(cell.ident) {
        dynamic_denied(" for this image", &cell.path, diags);
        return false;
    }
    load_per_element(cell, params, ctx, store, diags, cap)
}

/// Loads one asset per element of the array at `cell.array_key`
/// (`dyn:<array>[<i>].<key>`) under the shared cap: the cap is checked
/// before each element and counts only a successful insert. Returns `true`
/// once the cap is hit; `prepare_cell_assets` then loads no further cell
/// asset. The caller must check the deny list before calling this function.
fn load_per_element(
    cell: &CellImage<'_>,
    params: &Value,
    ctx: &CellCtx<'_>,
    store: &mut AssetStore,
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
        if cap.full(path, diags) {
            return true;
        }
        let key = cell_asset_key(cell.array_key, index, cell.binding_key);
        // A missing/non-string element degrades like missing text
        // (the cell renders empty; layout warns missing_asset).
        let value = resolve_path(elem, cell.binding_key).and_then(Value::as_str);
        if load_element(&key, cell.ident, value, ctx, store, diags, path) {
            cap.record();
        }
    }
    false
}

/// Loads one already-keyed element asset. Returns `true` on a successful
/// insert (so the caller counts it against the cap); a duplicate key,
/// missing/non-string value, or load failure loads nothing and returns
/// `false` (uncounted, matching the pre-cap semantics).
fn load_element(
    key: &str,
    ident: Option<&str>,
    value: Option<&str>,
    ctx: &CellCtx<'_>,
    store: &mut AssetStore,
    diags: &mut DiagnosticCollector,
    path: &str,
) -> bool {
    if store.contains(key) {
        return false;
    }
    let Some(raw) = value else {
        return false;
    };
    let Some(kind) = dynamic_value(ident, raw, ctx.policy, ctx.assets_root, path, diags) else {
        return false;
    };
    insert_asset(store, diags, key.to_string(), kind, path);
    true
}
