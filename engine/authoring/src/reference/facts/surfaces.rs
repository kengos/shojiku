//! The nodes of the catalog a `style:` is written on, and what each says
//! about the style keys it takes.

use super::{Extension, ext};
use serde_json::{Map, Value, json};
use shojiku_core::facts::{self, Surface};
use shojiku_core::{ItemKind, StyleKey};

/// Every keyword the style tables put on those nodes.
pub(super) fn extensions() -> Vec<Extension> {
    let mut out = Vec::new();
    for (node, surface) in styled_nodes() {
        let keys: Vec<&str> = facts::keys()
            .filter(|key| facts::takes(surface, *key))
            .map(StyleKey::as_str)
            .collect();
        out.push(ext(&node, "x-shojiku-style-keys", json!(keys)));
        if facts::holds_content(surface) {
            out.push(ext(&node, "x-shojiku-holds-content", json!(true)));
        }
        let overrides: Map<String, Value> = facts::keys()
            .filter_map(|key| {
                let value = facts::surface_initial(surface, key)?;
                Some((key.as_str().to_string(), value.to_json()))
            })
            .collect();
        if !overrides.is_empty() {
            out.push(ext(
                &node,
                "x-shojiku-initial-overrides",
                Value::Object(overrides),
            ));
        }
    }
    out
}

/// The catalog nodes that carry a `style:` the tables cover, and the surface
/// each is. A repeat's cell and a repeat_flow's item are containers in their
/// own shape. A table's own layers (`Column`, `RowSpec`, `HeaderGroup`, …)
/// are not covered yet, so they carry no keyword.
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
        .collect()
}
