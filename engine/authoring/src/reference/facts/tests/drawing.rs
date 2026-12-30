//! One item per surface that takes a `style:`, laid out for the tests that
//! hold a fact row to what the engine draws.

use crate::test_support::run;
use serde_json::{Value, json};

/// Four characters to a line of a 40pt box, then a comma that can hang, two
/// brackets whose space can be trimmed, a Latin pair that can turn, and two
/// digits that can combine.
pub const TEXT: &str = "ああああ、い」「AB12";

/// A 2x1 PNG.
pub const IMAGE: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGP4zwAE/wEHAAH/4iOeWQAAAABJRU5ErkJggg==";

/// Each surface as one item. `BOX` goes in its box, `STYLE` in its style and
/// `MODE` where its writing mode is written.
pub const ITEMS: [(&str, &str); 15] = [
    (
        "Item.text",
        "{ type: text, text: TEXT, box: { w: 40, h: 40, BOX }, style: { MODE STYLE } }",
    ),
    (
        "Item.text.spans",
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
pub struct Written<'a> {
    pub in_box: &'a str,
    pub style: &'a str,
    pub vertical: bool,
    pub outer: &'a str,
}

pub fn item(node: &str, written: Written<'_>) -> String {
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
pub fn drawn(node: &str, written: Written<'_>) -> Value {
    shapes(node, &item(node, written), written.outer)
}

/// A page number is drawn in a band only; every other item goes in the body.
pub fn shapes(node: &str, item: &str, outer: &str) -> Value {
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

/// The shapes of a document of one page.
pub fn items_of(source: &str, params: &Value) -> Vec<Value> {
    let prepared = run(source, &params.to_string()).unwrap_or_else(|e| panic!("{source}: {e:?}"));
    let pages = &prepared.document.pages;
    assert_eq!(pages.len(), 1, "{source}");
    let items = json!(pages[0].items);
    items.as_array().expect("a list").clone()
}
