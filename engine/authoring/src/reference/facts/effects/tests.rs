//! The effect rows against the engine: a template per surface, laid out with
//! and without a key, and what each layout draws. `conditions` covers the
//! keys and values that act only in some text, `reach` the padding, the
//! opacity and the inherited values.

use super::super::surfaces::styled_nodes;
use super::super::tests::drawing::{TEXT, Written, drawn, shapes};
use super::*;
use crate::reference::CATALOG;
use crate::reference::address::locate;
use shojiku_core::facts::{self, Surface};

mod conditions;
mod reach;

/// The suites check that the rows are true and that none is missing for the
/// keys and values they walk; a row about anything else would pass them, so
/// the whole list is written out here.
#[test]
fn the_rows_are_these() {
    let rows: Vec<(String, &str, String)> = extensions()
        .into_iter()
        .map(|e| (e.node, e.keyword, e.value.to_string()))
        .collect();
    let expected = [
        (
            "Style.textOrientation",
            "x-shojiku-effective-when",
            r#"{"writingMode":"vertical_rl"}"#,
        ),
        (
            "Style.textCombineUpright",
            "x-shojiku-effective-when",
            r#"{"writingMode":"vertical_rl"}"#,
        ),
        (
            "Item.text.spans",
            "x-shojiku-style-effective-when",
            r#"{"hangingPunctuation":{"writingMode":"vertical_rl"}}"#,
        ),
        (
            "TableHeaderSpec.style",
            "x-shojiku-style-effective-when",
            r#"{"verticalAlign":{"writingMode":"horizontal_tb"}}"#,
        ),
        (
            "HeaderGroup.style",
            "x-shojiku-style-effective-when",
            r#"{"verticalAlign":{"writingMode":"horizontal_tb"}}"#,
        ),
        ("Item.rect", "x-shojiku-ignores-padding", "true"),
        ("Item.ellipse", "x-shojiku-ignores-padding", "true"),
        ("Item.checkbox", "x-shojiku-ignores-padding", "true"),
        (
            "Item.char_grid",
            "x-shojiku-not-inherited",
            r#"["fontSize","textAlign"]"#,
        ),
        (
            "Item.qr_code",
            "x-shojiku-decoration-only",
            r#"["opacity"]"#,
        ),
        (
            "Item.container",
            "x-shojiku-decoration-only",
            r#"["opacity"]"#,
        ),
        (
            "ContainerItem",
            "x-shojiku-decoration-only",
            r#"["opacity"]"#,
        ),
        (
            "Item.char_grid",
            "x-shojiku-inert-values",
            r#"{"textCombineUpright":["all"]}"#,
        ),
        (
            "Item.text.spans",
            "x-shojiku-inert-values",
            r#"{"textOverflow":["shrink","ellipsis"]}"#,
        ),
    ]
    .map(|(node, keyword, value)| (node.to_string(), keyword, value.to_string()));
    assert_eq!(rows, expected);
}

/// The keyword on `node` in the catalog these rows are merged into, `null`
/// when it carries none.
fn keyword(node: &str, keyword: &str) -> Value {
    let mut catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let defs = catalog["$defs"].as_object_mut().expect("$defs");
    assert!(locate(defs, node).is_some(), "no node `{node}`");
    extensions()
        .into_iter()
        .find(|e| e.node == node && e.keyword == keyword)
        .map_or(Value::Null, |e| e.value)
}

/// The surfaces that carry a `style:` and take `key`, `spans` beside `text`. A
/// table's own layers are not among them: they have no item of their own to lay
/// out, and `below`'s tests cover the one row they have.
fn surfaces_taking(key: StyleKey) -> Vec<String> {
    let mut nodes: Vec<String> = styled_nodes()
        .into_iter()
        .filter(|(_, surface)| matches!(surface, Surface::Item(_) | Surface::Span | Surface::Mark))
        .filter(|(_, surface)| facts::takes(*surface, key))
        .map(|(node, _)| node)
        .collect();
    if nodes.iter().any(|node| node == "Item.text") {
        nodes.push(SPANS.to_string());
    }
    nodes
}
