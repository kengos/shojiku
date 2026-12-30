//! The nodes of the catalog whose number is a length's, found by what each
//! refers to, so a new key that takes a length is one of them.

use crate::reference::{address, annotations};
use serde_json::{Map, Value};

/// The shapes whose own number is a length's: a fixed track, which is an
/// element of a list, and the one number for all four sides, which
/// the walk sees as a number of points.
const LENGTH_SHAPES: [&str; 3] = ["GridTrack", "EdgeSpec", "InsetSpec"];

/// Every node the catalog gives a length: the keys, and [`LENGTH_SHAPES`].
pub(super) fn nodes(catalog: &Value) -> Vec<String> {
    let mut defs: Map<String, Value> = catalog["$defs"].as_object().cloned().unwrap_or_default();
    annotations::nodes(catalog)
        .into_iter()
        .filter(|node| node.contains('.'))
        .filter(|node| {
            address::locate(&mut defs, node).is_some_and(|node| is_length(catalog, node))
        })
        .chain(LENGTH_SHAPES.map(str::to_string))
        .collect()
}

/// Whether a value of `node` can be a length: it is one, or what it refers to
/// or one of its forms is. A key of a map or an element of a list is not the
/// value itself.
fn is_length(catalog: &Value, node: &Value) -> bool {
    let target = node["$ref"]
        .as_str()
        .and_then(|reference| catalog.pointer(reference.trim_start_matches('#')));
    let forms = ["anyOf", "oneOf"]
        .iter()
        .filter_map(|word| node[*word].as_array())
        .flatten();
    node.get("x-shojiku-units").is_some()
        || target
            .into_iter()
            .chain(forms)
            .any(|arm| is_length(catalog, arm))
}
