//! `shojiku_core::facts::below` as a keyword: for each style key, what reads a
//! value the surface's own style does not have, and where it looks next.

use super::capabilities::partial;
use serde_json::{Map, Value, json};
use shojiku_core::StyleKey;
use shojiku_core::facts::{self, Below, Surface};

#[cfg(test)]
mod tests;

/// The value of `x-shojiku-style-below` for `surface`: a list of rows for each
/// key that has any. `None` where none has, so the surface's own style is the
/// last one looked at before the initial value.
pub(super) fn word(surface: Surface) -> Option<Value> {
    let rows: Map<String, Value> = facts::keys()
        .map(|key| (key, facts::below(surface, key)))
        .filter(|(_, rows)| !rows.is_empty())
        .map(|(key, rows)| {
            let rows: Vec<Value> = rows.iter().map(|below| row(key, *below)).collect();
            (key.as_str().to_string(), json!(rows))
        })
        .collect();
    (!rows.is_empty()).then_some(Value::Object(rows))
}

/// One row. `needs` has a layer only where an engine can lack it.
fn row(key: StyleKey, below: Below) -> Value {
    let layers: Vec<&str> = below.layers.iter().map(|layer| layer.as_str()).collect();
    let needs: Map<String, Value> = below
        .layers
        .iter()
        .filter_map(|layer| {
            let needs = partial::layer_needs(*layer, key)?;
            Some((layer.as_str().to_string(), json!(needs)))
        })
        .collect();
    let mut row = json!({ "part": below.part.as_str(), "layers": layers });
    if !needs.is_empty() {
        row["needs"] = Value::Object(needs);
    }
    row
}

/// The value of `x-shojiku-not-inherited` for `surface`: the inherited keys it
/// takes and reads from its own style alone, those with no row in
/// [`facts::below`]. `None` where there is none, and for the document's style,
/// which has nothing outside it.
pub(super) fn not_inherited(surface: Surface) -> Option<Value> {
    let alone: Vec<&str> = facts::keys()
        .filter(|key| facts::inherits(*key) && facts::takes(surface, *key))
        .filter(|key| facts::below(surface, *key).is_empty())
        .map(StyleKey::as_str)
        .collect();
    (surface != Surface::Document && !alone.is_empty()).then(|| json!(alone))
}
