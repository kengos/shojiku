//! The object forms a pointer into a document leads to when the catalog is
//! followed beside it from the root of the file: the check that a smallest
//! document points at the form it is listed for.

use super::admits::admits;
use super::places::{all_arms, forms};
use serde_json::{Map, Value};

/// The schema of `token` in a value that `node` takes: a key of a form, an
/// entry of a map of named entries, or an element of a list. Of several forms
/// the one that takes the value is followed.
fn child<'a>(
    defs: &'a Map<String, Value>,
    node: &'a Value,
    value: &Value,
    token: &str,
) -> Option<&'a Value> {
    all_arms(defs, node)
        .into_iter()
        .filter(|arm| admits(defs, arm, value))
        .find_map(|arm| {
            if value.is_array() {
                return arm.get("items");
            }
            arm.get("properties")
                .and_then(|properties| properties.get(token))
                .or_else(|| arm.get("additionalProperties").filter(|e| e.is_object()))
        })
}

/// The names (as in [`forms`]) of the forms that take the value at `pointer`
/// of `document`, a file whose shape is `root`. Empty where the catalog does
/// not lead there.
pub(super) fn reached(
    defs: &Map<String, Value>,
    root: &Value,
    document: &Value,
    pointer: &str,
) -> Vec<String> {
    let (mut node, mut value) = (root, document);
    for token in pointer.split('/').skip(1) {
        let Some(next) = child(defs, node, value, token) else {
            return Vec::new();
        };
        node = next;
        value = value
            .pointer(&format!("/{token}"))
            .expect("the pointer is in the document");
    }
    let arms = all_arms(defs, node);
    defs.iter()
        .flat_map(|(name, schema)| forms(name, schema))
        .filter(|(_, form)| arms.iter().any(|arm| std::ptr::eq(*arm, *form)))
        .filter(|(_, form)| admits(defs, form, value))
        .map(|(name, _)| name)
        .collect()
}
