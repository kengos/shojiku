//! Every number of the catalog that is not a whole one says what it
//! measures: points, a fraction of one, or (by name, with the reason) no
//! unit at all. The number inside a length is the length's own.

use super::super::{catalog, defs};
use super::admits::{arms, types};
use serde_json::{Value, json};
use std::collections::BTreeSet;

/// The numbers with no unit, and why each has none.
const NO_UNIT: [(&str, &str); 7] = [
    ("EnumEntry", "a value of the data, kept as it is written"),
    (
        "EqualsValue",
        "a value of the data, compared as it is written",
    ),
    (
        "OptBox.flexGrow",
        "a share of the free space among siblings",
    ),
    (
        "Schema.maximum",
        "a bound in the unit of the data it is about",
    ),
    (
        "Schema.minimum",
        "a bound in the unit of the data it is about",
    ),
    ("Style.lineHeight", "a multiple of the font size"),
    (
        "Version",
        "a marker the author owns, which the engine does not read",
    ),
];

/// One node of a shape under the name its place is told by.
struct Named<'a> {
    name: String,
    node: &'a Value,
}

/// Every node of `node`, itself included. A key is `<name>.<key>`, a branch
/// told apart by `type:` is `<name>.<type>`, any other arm keeps the name, an
/// element is `<name>[]` and an entry of a map is `<name>.*`. A `$ref` is not
/// followed: each shape is walked under its own name. What is inside a
/// length (a node that lists its units) is left out.
fn walk<'a>(name: String, node: &'a Value, out: &mut Vec<Named<'a>>) {
    if node.get("x-shojiku-units").is_some() {
        return;
    }
    for arm in arms(node, "anyOf").iter().chain(arms(node, "oneOf")) {
        let arm_name = match arm
            .pointer("/properties/type/const")
            .and_then(Value::as_str)
        {
            Some(kind) => format!("{name}.{kind}"),
            None => name.clone(),
        };
        walk(arm_name, arm, out);
    }
    if let Some(properties) = node.get("properties").and_then(Value::as_object) {
        for (key, child) in properties {
            walk(format!("{name}.{key}"), child, out);
        }
    }
    if let Some(items) = node.get("items") {
        walk(format!("{name}[]"), items, out);
    }
    if let Some(entry) = node.get("additionalProperties").filter(|e| e.is_object()) {
        walk(format!("{name}.*"), entry, out);
    }
    out.push(Named { name, node });
}

fn all_nodes(catalog: &Value) -> Vec<Named<'_>> {
    let mut out = Vec::new();
    for (name, schema) in defs(catalog) {
        walk(name.clone(), schema, &mut out);
    }
    out
}

fn kind(node: &Value) -> Option<&str> {
    node.get("x-shojiku-value-kind").and_then(Value::as_str)
}

/// The names of the nodes `test` holds for, sorted, each once.
fn names(catalog: &Value, test: impl Fn(&Value) -> bool) -> Vec<String> {
    let found: BTreeSet<String> = all_nodes(catalog)
        .into_iter()
        .filter(|named| test(named.node))
        .map(|named| named.name)
        .collect();
    found.into_iter().collect()
}

#[test]
fn every_number_that_is_not_whole_is_in_exactly_one_group() {
    let catalog = catalog();
    let numbers = all_nodes(&catalog)
        .into_iter()
        .filter(|named| types(named.node).contains(&"number"));
    let mut seen = BTreeSet::new();
    for Named { name, node } in numbers {
        let groups = [
            kind(node) == Some("points"),
            kind(node) == Some("fraction"),
            NO_UNIT.iter().any(|(listed, _)| *listed == name),
        ];
        assert_eq!(
            groups.iter().filter(|member| **member).count(),
            1,
            "`{name}` is a number in {groups:?} of [points, fraction, no unit]"
        );
        seen.insert(name);
    }
    for (listed, reason) in NO_UNIT {
        assert!(seen.contains(listed), "`{listed}` is not a number");
        assert!(!reason.is_empty());
    }
}

/// The one shape that is a number of points, and every place that takes it.
#[test]
fn points_is_one_shape_and_these_places_take_it() {
    let catalog = catalog();
    assert_eq!(
        defs(&catalog)["Points"]
            .as_object()
            .expect("a shape")
            .iter()
            .filter(|(keyword, _)| *keyword != "description")
            .collect::<Vec<_>>(),
        [
            (&"type".to_string(), &json!("number")),
            (&"x-shojiku-value-kind".to_string(), &json!("points")),
        ]
    );
    assert_eq!(
        names(&catalog, |node| kind(node) == Some("points")),
        ["Points"]
    );
    assert_eq!(
        names(&catalog, |node| node.get("$ref")
            == Some(&json!("#/$defs/Points"))),
        [
            "AnchorOffset.x",
            "AnchorOffset.y",
            "Band.height",
            "BorderWidth",
            "BorderWidth.bottom",
            "BorderWidth.left",
            "BorderWidth.right",
            "BorderWidth.top",
            "EdgeSpec",
            "InsetSpec",
            "Item.table.cellPadding",
            "LineStyle.width",
        ]
    );
}

#[test]
fn the_fractions_are_the_two_opacities() {
    let catalog = catalog();
    assert_eq!(
        names(&catalog, |node| kind(node) == Some("fraction")),
        ["LineStyle.opacity", "Style.opacity"]
    );
}
