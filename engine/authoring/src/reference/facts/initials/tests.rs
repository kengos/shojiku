//! The initial-value table against the catalog (every key a template may
//! leave out is stated, or listed with why it has no value) and against the
//! engine (`drawn`: leaving a key out draws what writing its value draws).

mod drawn;

use super::*;
use crate::reference::CATALOG;
use crate::reference::annotations::{anonymous, branches};
use std::collections::BTreeSet;

/// Every key the catalog does not require, as a node name.
fn optional_keys() -> BTreeSet<String> {
    let catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let mut out = BTreeSet::new();
    for (shape, schema) in catalog["$defs"].as_object().expect("$defs") {
        collect(shape, schema, &mut out);
        for (kind, branch) in branches(schema) {
            collect(&format!("{shape}.{kind}"), branch, &mut out);
        }
        for branch in anonymous(schema) {
            collect(shape, branch, &mut out);
        }
    }
    out
}

fn collect(prefix: &str, schema: &Value, out: &mut BTreeSet<String>) {
    let required: Vec<&str> = schema["required"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect();
    for key in schema["properties"].as_object().into_iter().flatten() {
        if !required.contains(&key.0.as_str()) {
            out.insert(format!("{prefix}.{}", key.0));
        }
    }
}

fn shape_of(node: &str) -> &str {
    node.split('.').next().expect("a shape")
}

#[test]
fn every_key_that_may_be_left_out_is_stated_or_listed_as_having_no_value() {
    let optional = optional_keys();
    assert!(optional.contains("Item.table.cellPadding"));
    assert!(optional.contains("PointSpec.edge"));
    let stated: BTreeSet<&str> = stated().iter().map(|(node, _)| *node).collect();
    let unstated: BTreeSet<&str> = UNSTATED.iter().map(|(node, _)| *node).collect();
    for node in stated.iter().chain(&unstated) {
        assert!(optional.contains(*node), "`{node}` is not an optional key");
    }
    let anywhere: Vec<&str> = UNSTATED_ANYWHERE.iter().map(|(key, _)| *key).collect();
    let shapes: Vec<&str> = UNSTATED_SHAPES.iter().map(|(shape, _)| *shape).collect();
    for node in &optional {
        let last = node.rsplit('.').next().expect("a key");
        let named = [
            stated.contains(node.as_str()),
            unstated.contains(node.as_str()),
            shapes.contains(&shape_of(node)),
        ];
        let named = named.iter().filter(|home| **home).count();
        assert!(
            named == 1 || (named == 0 && anywhere.contains(&last)),
            "`{node}` must be stated or listed as having no value, in one place"
        );
    }
}

#[test]
fn no_list_holds_an_entry_twice_or_one_the_catalog_lacks() {
    let optional = optional_keys();
    let rows = stated();
    let distinct: BTreeSet<&str> = rows.iter().map(|(node, _)| *node).collect();
    assert_eq!(distinct.len(), rows.len());
    let distinct: BTreeSet<&str> = UNSTATED.iter().map(|(node, _)| *node).collect();
    assert_eq!(distinct.len(), UNSTATED.len());
    let distinct: BTreeSet<&str> = UNSTATED_SHAPES.iter().map(|(shape, _)| *shape).collect();
    assert_eq!(distinct.len(), UNSTATED_SHAPES.len());
    let distinct: BTreeSet<&str> = UNSTATED_ANYWHERE.iter().map(|(key, _)| *key).collect();
    assert_eq!(distinct.len(), UNSTATED_ANYWHERE.len());
    for (shape, _) in UNSTATED_SHAPES {
        assert!(
            optional.iter().any(|node| shape_of(node) == shape),
            "{shape}"
        );
    }
    for (key, _) in UNSTATED_ANYWHERE {
        let suffix = format!(".{key}");
        assert!(optional.iter().any(|node| node.ends_with(&suffix)), "{key}");
    }
}

#[test]
fn the_values_are_in_wire_form() {
    let rows = stated();
    let value = |node: &str| {
        let row = rows.iter().find(|(name, _)| *name == node);
        row.expect("a row").1.clone()
    };
    assert_eq!(value("PageSpec.size"), json!("A4"));
    assert_eq!(value("PageSpec.margin"), json!(25.0));
    assert_eq!(value("Band.repeat"), json!("every_page"));
    assert_eq!(value("Item.table.cellPadding"), json!(4.0));
    assert_eq!(value("RowSpec.minHeight"), json!(24.0));
    assert_eq!(value("Item.page_number.format"), json!("{page} / {pages}"));
    assert_eq!(value("Item.list.overflowText"), json!("+{count}"));
    assert_eq!(value("TextMark.padding"), json!("0.4em"));
    assert_eq!(value("OptBox.flexBasis"), json!("content"));
}
