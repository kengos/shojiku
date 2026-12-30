//! The places of the catalog that take a number or a length: a key of an
//! object form, a side of a key that takes one number or a map of sides, and
//! the elements of a key that takes a list.

use super::admits::{arms, target, types};
use serde_json::{Map, Value, json};

/// Where in a key's value the number or the length is.
pub(super) enum Within {
    /// The value is it.
    Whole,
    /// Each element of the list.
    Element,
    /// This key of the map. A map is a shape of its own and is walked as one
    /// too, but two keys can share it and read it by different parsers
    /// (`margin` takes an `auto` side, `padding` does not), so it is also
    /// read through each key.
    Side(String),
}

/// One place a value is written.
pub(super) struct Place<'a> {
    /// The object form that has the key: a `$defs` name, `Shape.<type>` for a
    /// branch told apart by `type:`, and `Shape.@<key>` for one of several
    /// forms with no `type:`.
    pub form: String,
    pub key: String,
    pub within: Within,
    /// The schema of the key.
    pub node: &'a Value,
}

impl Place<'_> {
    pub fn name(&self) -> String {
        let within = match &self.within {
            Within::Whole => String::new(),
            Within::Element => "[]".to_string(),
            Within::Side(side) => format!(".{side}"),
        };
        format!("{}.{}{within}", self.form, self.key)
    }

    /// What is written at the key to put `value` at this place.
    pub fn entry(&self, value: &Value) -> Value {
        match &self.within {
            Within::Whole => value.clone(),
            Within::Element => json!([value]),
            Within::Side(side) => json!({ side.as_str(): value }),
        }
    }
}

/// The object forms of a shape with the name each is addressed by.
pub(super) fn forms<'a>(name: &str, schema: &'a Value) -> Vec<(String, &'a Value)> {
    let mut out = Vec::new();
    if schema.get("properties").is_some() {
        out.push((name.to_string(), schema));
    }
    let branches: Vec<&Value> = arms(schema, "oneOf")
        .iter()
        .filter(|arm| arm.get("properties").is_some())
        .collect();
    for branch in &branches {
        let label = match branch.pointer("/properties/type/const") {
            Some(kind) => format!("{name}.{}", kind.as_str().expect("a type is a string")),
            None if branches.len() == 1 => name.to_string(),
            None => format!(
                "{name}.@{}",
                branch["required"][0]
                    .as_str()
                    .expect("a form among several requires a key")
            ),
        };
        out.push((label, *branch));
    }
    out
}

/// The forms a node's value can have: itself, and what its `$ref`, `anyOf`
/// and `oneOf` lead to.
fn value_arms<'a>(defs: &'a Map<String, Value>, node: &'a Value, out: &mut Vec<&'a Value>) {
    out.push(node);
    if let Some(reference) = node.get("$ref") {
        value_arms(defs, target(defs, reference), out);
    }
    for arm in arms(node, "anyOf").iter().chain(arms(node, "oneOf")) {
        value_arms(defs, arm, out);
    }
}

pub(super) fn all_arms<'a>(defs: &'a Map<String, Value>, node: &'a Value) -> Vec<&'a Value> {
    let mut out = Vec::new();
    value_arms(defs, node, &mut out);
    out
}

fn takes_number(defs: &Map<String, Value>, node: &Value) -> bool {
    all_arms(defs, node).iter().any(|arm| {
        types(arm)
            .iter()
            .any(|name| matches!(*name, "number" | "integer"))
    })
}

/// The places in the value of a key whose schema is `node`.
fn within(defs: &Map<String, Value>, node: &Value) -> Vec<Within> {
    let arms = all_arms(defs, node);
    let mut out = Vec::new();
    if takes_number(defs, node) {
        out.push(Within::Whole);
        let sides = arms
            .iter()
            .filter_map(|arm| arm.get("properties").and_then(Value::as_object))
            .flatten()
            .filter(|(_, side)| takes_number(defs, side));
        out.extend(sides.map(|(side, _)| Within::Side(side.clone())));
    }
    let lists = arms.iter().filter_map(|arm| arm.get("items"));
    if lists.into_iter().any(|element| takes_number(defs, element)) {
        out.push(Within::Element);
    }
    out
}

/// Every place that takes a number or a length, in catalog order.
pub(super) fn places(defs: &Map<String, Value>) -> Vec<Place<'_>> {
    let mut out = Vec::new();
    for (name, schema) in defs {
        for (form, object) in forms(name, schema) {
            let properties = object["properties"].as_object().expect("an object form");
            for (key, node) in properties {
                out.extend(within(defs, node).into_iter().map(|within| Place {
                    form: form.clone(),
                    key: key.clone(),
                    within,
                    node,
                }));
            }
        }
    }
    out
}
