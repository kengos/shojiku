//! The effect rows against the engine: a template per surface, laid out with
//! and without a key, and what each layout draws. `conditions` covers the
//! keys and values that act only in some text, `reach` the padding, the
//! opacity and the inherited values.

use super::super::styled_nodes;
use super::*;
use crate::reference::CATALOG;
use crate::reference::address::locate;
use crate::test_support::run;
use shojiku_core::facts;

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

/// Four characters to a line of a 40pt box, then a comma that can hang, two
/// brackets whose space can be trimmed, a Latin pair that can turn, and two
/// digits that can combine.
const TEXT: &str = "ああああ、い」「AB12";

/// A 2x1 PNG.
const IMAGE: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGP4zwAE/wEHAAH/4iOeWQAAAABJRU5ErkJggg==";

/// Each surface as one item. `BOX` goes in its box, `STYLE` in its style and
/// `MODE` where its writing mode is written.
const ITEMS: [(&str, &str); 15] = [
    (
        "Item.text",
        "{ type: text, text: TEXT, box: { w: 40, h: 40, BOX }, style: { MODE STYLE } }",
    ),
    (
        SPANS,
        "{ type: text, spans: [{ text: TEXT }], box: { w: 40, h: 40, BOX }, style: { MODE STYLE } }",
    ),
    (
        "Span",
        "{ type: text, spans: [{ text: TEXT, style: { STYLE } }], box: { w: 40, h: 40, BOX }, style: { MODE } }",
    ),
    (
        "Item.page_number",
        "{ type: page_number, format: TEXT, box: { w: 40, h: 40, BOX }, style: { MODE STYLE } }",
    ),
    (
        "Item.list",
        "{ type: list, data: { key: names }, box: { w: 40, h: 40, BOX }, style: { MODE STYLE } }",
    ),
    (
        "Item.table",
        "{ type: container, items: [{ type: table, data: { key: rows }, box: { w: 160, BOX }, columns: [{ label: x, data: { key: a } }, { label: x, cell: { items: [{ type: text, text: TEXT, box: { w: 40, h: 40 } }] } }], style: { MODE STYLE } }] }",
    ),
    (
        "Item.char_grid",
        "{ type: char_grid, text: あ12い, grid: { charsPerLine: 5, lines: 2, cellSize: 20 }, box: { BOX }, MODE style: { STYLE } }",
    ),
    (
        "Item.container",
        "{ type: container, box: { w: 60, BOX }, style: { MODE STYLE }, items: [{ type: text, text: TEXT, box: { w: 40, h: 40 } }] }",
    ),
    (
        "ContainerItem",
        "{ type: repeat_flow, data: { key: rows }, item: { box: { w: 60, BOX }, style: { MODE STYLE }, items: [{ type: text, text: TEXT, box: { w: 40, h: 40 } }] } }",
    ),
    (
        "Item.rect",
        "{ type: rect, box: { w: 40, h: 40, BOX }, style: { STYLE } }",
    ),
    (
        "Item.image",
        "{ type: image, data: { key: image }, box: { w: 40, h: 40, BOX }, style: { STYLE } }",
    ),
    (
        "Item.qr_code",
        "{ type: qr_code, text: a, box: { w: 40, h: 40, BOX }, style: { STYLE } }",
    ),
    (
        "Item.ellipse",
        "{ type: ellipse, box: { w: 40, h: 40, BOX }, style: { STYLE } }",
    ),
    (
        "Item.checkbox",
        "{ type: checkbox, checked: true, box: { w: 40, h: 40, BOX }, style: { STYLE } }",
    ),
    (
        "TextMark",
        "{ type: text, text: TEXT, mark: { style: { STYLE } }, box: { w: 40, h: 40, BOX } }",
    ),
];

/// What goes into one surface's item, and into the document's style.
#[derive(Default, Clone, Copy)]
struct Written<'a> {
    in_box: &'a str,
    style: &'a str,
    vertical: bool,
    outer: &'a str,
}

fn item(node: &str, written: Written<'_>) -> String {
    let (_, template) = ITEMS
        .iter()
        .find(|(name, _)| *name == node)
        .unwrap_or_else(|| panic!("`{node}` has no item here"));
    let mode = if written.vertical {
        "writingMode: vertical_rl,"
    } else {
        ""
    };
    template
        .replace("BOX", written.in_box)
        .replace("STYLE", written.style)
        .replace("MODE", mode)
        .replace("TEXT", TEXT)
}

/// The shapes laid out for `node`'s item, without the box index: a box that
/// moves only what an editor reads of it changes nothing that is drawn.
fn drawn(node: &str, written: Written<'_>) -> Value {
    shapes(node, &item(node, written), written.outer)
}

/// A page number is drawn in a band only; every other item goes in the body.
fn shapes(node: &str, item: &str, outer: &str) -> Value {
    let (band, body) = match node {
        "Item.page_number" => (item, ""),
        _ => ("", item),
    };
    let source = format!(
        "defaults: {{ style: {{ {outer} }} }}\nsections: {{ header: {{ height: 90, items: [{band}] }}, body: {{ type: flow, items: [{body}] }} }}"
    );
    let params = json!({
        "image": IMAGE, "names": [TEXT, TEXT], "rows": [{ "a": TEXT }],
    });
    let prepared = run(&source, &params.to_string()).unwrap_or_else(|e| panic!("{item}: {e:?}"));
    json!(prepared.document.pages)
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

/// The surfaces that carry a `style:` and take `key`, `spans` beside `text`.
fn surfaces_taking(key: StyleKey) -> Vec<String> {
    let mut nodes: Vec<String> = styled_nodes()
        .into_iter()
        .filter(|(node, surface)| node != "TemplateDefaults.style" && facts::takes(*surface, key))
        .map(|(node, _)| node)
        .collect();
    if nodes.iter().any(|node| node == "Item.text") {
        nodes.push(SPANS.to_string());
    }
    nodes
}
