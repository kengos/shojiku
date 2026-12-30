//! Whether a catalog node takes a value, worked out the way a reader of the
//! artifact does: `$ref`, `anyOf`, `oneOf`, `type`, `const`, `enum`,
//! `pattern`, for a list `items`, and for a map `properties`, `required` and
//! `additionalProperties: false`. The range keywords are not read.

use serde_json::{Map, Value};

/// The `$defs` node a `$ref` names.
pub(super) fn target<'a>(defs: &'a Map<String, Value>, reference: &Value) -> &'a Value {
    let name = reference
        .as_str()
        .and_then(|text| text.strip_prefix("#/$defs/"))
        .expect("a reference into $defs");
    defs.get(name).expect("a reference names a shape")
}

/// The entries of the list at `keyword`, none where it is absent.
pub(super) fn arms<'a>(node: &'a Value, keyword: &str) -> &'a [Value] {
    node.get(keyword)
        .and_then(Value::as_array)
        .map_or(&[], Vec::as_slice)
}

/// The names a `type` keyword lists, none where it is absent.
pub(super) fn types(node: &Value) -> Vec<&str> {
    match node.get("type") {
        Some(Value::String(one)) => vec![one.as_str()],
        Some(Value::Array(many)) => many.iter().filter_map(Value::as_str).collect(),
        _ => Vec::new(),
    }
}

fn is_type(name: &str, value: &Value) -> bool {
    match name {
        "number" => value.is_number(),
        "integer" => value.is_i64() || value.is_u64(),
        "string" => value.is_string(),
        "boolean" => value.is_boolean(),
        "null" => value.is_null(),
        "array" => value.is_array(),
        "object" => value.is_object(),
        other => panic!("the catalog names the type `{other}`"),
    }
}

fn matches(pattern: &str, value: &Value) -> bool {
    value.as_str().is_none_or(|text| {
        regex_lite::Regex::new(pattern)
            .expect("a catalog pattern compiles")
            .is_match(text)
    })
}

/// Whether a map has every key the node requires, no key a closed node does
/// not list, and a value the node takes at each key it lists.
fn keys_agree(defs: &Map<String, Value>, node: &Value, value: &Value) -> bool {
    let Some(map) = value.as_object() else {
        return true;
    };
    let listed = node.get("properties").and_then(Value::as_object);
    let closed = node.get("additionalProperties") == Some(&Value::Bool(false));
    let required = arms(node, "required")
        .iter()
        .filter_map(Value::as_str)
        .all(|key| map.contains_key(key));
    required
        && map
            .iter()
            .all(|(key, entry)| match listed.and_then(|keys| keys.get(key)) {
                Some(schema) => admits(defs, schema, entry),
                None => !closed,
            })
}

/// Whether a node with `items` takes every element of a list.
fn elements_agree(defs: &Map<String, Value>, node: &Value, value: &Value) -> bool {
    let (Some(items), Some(list)) = (node.get("items"), value.as_array()) else {
        return true;
    };
    list.iter().all(|element| admits(defs, items, element))
}

/// Whether `node` takes `value`. Every keyword the node carries must agree.
pub(super) fn admits(defs: &Map<String, Value>, node: &Value, value: &Value) -> bool {
    let reference = node
        .get("$ref")
        .is_none_or(|reference| admits(defs, target(defs, reference), value));
    let any = node.get("anyOf").is_none()
        || arms(node, "anyOf")
            .iter()
            .any(|arm| admits(defs, arm, value));
    let one = node.get("oneOf").is_none()
        || arms(node, "oneOf")
            .iter()
            .filter(|arm| admits(defs, arm, value))
            .count()
            == 1;
    let typed = node.get("type").is_none() || types(node).iter().any(|name| is_type(name, value));
    let constant = node.get("const").is_none_or(|constant| constant == value);
    let listed = node
        .get("enum")
        .and_then(Value::as_array)
        .is_none_or(|values| values.contains(value));
    let patterned = node
        .get("pattern")
        .and_then(Value::as_str)
        .is_none_or(|pattern| matches(pattern, value));
    let keyed = keys_agree(defs, node, value);
    let elements = elements_agree(defs, node, value);
    reference && any && one && typed && constant && listed && patterned && keyed && elements
}
