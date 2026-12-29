//! The nodes of the catalog a `style:` is written on, and what each says
//! about the style keys it takes.

use super::capabilities::partial;
use super::{Extension, below, effects, ext};
use serde_json::{Map, Value, json};
use shojiku_core::facts::{self, ColumnContent, Surface};
use shojiku_core::{ColumnType, ItemKind, StyleKey};

#[cfg(test)]
mod tests;

/// Every keyword the style tables put on those nodes.
pub(super) fn extensions() -> Vec<Extension> {
    let mut out: Vec<Extension> = styled_nodes()
        .into_iter()
        .flat_map(|(node, surface)| {
            let words = words(surface).into_iter();
            words.map(move |(keyword, value)| ext(&node, keyword, value))
        })
        .collect();
    out.push(ext("Column.type", "x-shojiku-style-when", by_column_type()));
    out
}

/// What the tables say about the style keys of `surface`, by keyword.
pub(super) fn words(surface: Surface) -> Vec<(&'static str, Value)> {
    let keys: Vec<&str> = facts::keys()
        .filter(|key| facts::takes(surface, *key))
        .map(StyleKey::as_str)
        .collect();
    let overrides: Map<String, Value> = facts::keys()
        .filter_map(|key| {
            let value = facts::surface_initial(surface, key)?;
            Some((key.as_str().to_string(), value.to_json()))
        })
        .collect();
    let mut out = vec![("x-shojiku-style-keys", json!(keys))];
    if facts::holds_content(surface) {
        out.push(("x-shojiku-holds-content", json!(true)));
    }
    if !overrides.is_empty() {
        out.push(("x-shojiku-initial-overrides", Value::Object(overrides)));
    }
    if let Some(below) = below::word(surface) {
        out.push(("x-shojiku-style-below", below));
    }
    if let Some(alone) = below::not_inherited(surface) {
        out.push(("x-shojiku-not-inherited", alone));
    }
    let decoration: Vec<&str> = effects::decoration_only(surface)
        .iter()
        .map(|key| key.as_str())
        .collect();
    if !decoration.is_empty() {
        out.push(("x-shojiku-decoration-only", json!(decoration)));
    }
    out
}

/// Every `type` of a column. A test holds the list to the catalog's
/// `ColumnType`.
const COLUMN_TYPES: [ColumnType; 3] = [ColumnType::Text, ColumnType::QrCode, ColumnType::Image];

/// The same keywords for a column whose `type` is not `text`, by that `type`.
/// They are about the column's `style:`, whose own node is about a column of
/// text.
fn by_column_type() -> Value {
    let by_type: Map<String, Value> = COLUMN_TYPES
        .into_iter()
        .map(|column_type| (json!(column_type), ColumnContent::from(column_type)))
        .filter(|(_, content)| *content != ColumnContent::Text)
        .filter_map(|(name, content)| {
            let mut about: Map<String, Value> = words(Surface::Column(content))
                .into_iter()
                .map(|(keyword, value)| (keyword.to_string(), value))
                .collect();
            let needs = partial::by_key(partial::column_needs(content));
            about.insert(partial::KEY_CAPABILITIES.to_string(), needs);
            Some((name.as_str()?.to_string(), Value::Object(about)))
        })
        .collect();
    Value::Object(by_type)
}

/// The catalog nodes that carry a `style:` the tables cover, and the surface
/// each is. A repeat's cell and a repeat_flow's item are containers in their
/// own shape. In a table the node is the `style` key itself, as a body row has
/// two of them. `Column.cell` is about the column's style where the column has
/// a `cell:`; that `cell`'s own style is `ContainerItem`'s.
pub(super) fn styled_nodes() -> Vec<(String, Surface)> {
    let items = ItemKind::ALL
        .into_iter()
        .filter(|kind| facts::keys().any(|key| facts::takes(Surface::Item(*kind), key)))
        .map(|kind| (format!("Item.{}", kind.as_str()), Surface::Item(kind)));
    items
        .chain([
            (
                "ContainerItem".to_string(),
                Surface::Item(ItemKind::Container),
            ),
            ("Span".to_string(), Surface::Span),
            ("TextMark".to_string(), Surface::Mark),
            ("TemplateDefaults.style".to_string(), Surface::Document),
        ])
        .chain(TABLE_LAYERS.map(|(node, surface)| (node.to_string(), surface)))
        .collect()
}

/// A table's own layers.
const TABLE_LAYERS: [(&str, Surface); 7] = [
    ("TableHeaderSpec.style", Surface::Header),
    ("HeaderGroup.style", Surface::HeaderGroup),
    ("RowSpec.style", Surface::Row),
    ("RowSpec.alternateStyle", Surface::RowLayer),
    ("RowConditionalStyle.style", Surface::RowLayer),
    ("Column.style", Surface::Column(ColumnContent::Text)),
    ("Column.cell", Surface::Column(ColumnContent::Cell)),
];
