//! The length limit of the names in a template: which fields have it, what a
//! template over it is refused with, and where the refusal points. The JSON
//! Schema side of the same table is `names/schema.rs`.

use super::*;
use crate::error::CoreError;

#[cfg(feature = "schema")]
mod schema;

/// Where a row's fragment goes. `@` in it stands for the name.
enum In {
    /// The keys of the one item of a flow body. A refusal names the item.
    Item(&'static str),
    /// The keys of the template beside `sections:`, and the path a refusal
    /// names.
    Root(&'static str, &'static str),
}
use In::{Item as I, Root as R};

/// Every field with the limit. The first column names it as the JSON Schema
/// does: the type (an item by its `type:`) and the key, `[]` for an element
/// of a list, `{}` for a key of a map.
const NAMES: &[(&str, In)] = &[
    ("Version", R("version: @", "version")),
    ("Template.name", R("name: @", "name")),
    ("Template.styles{}", R("styles: { @: {} }", "styles")),
    (
        "Template.formats{}",
        R("formats: { @: { type: date, pattern: y } }", "formats"),
    ),
    (
        "NamedFormat.pattern",
        R(
            "formats: { f: { type: date, pattern: @ } }",
            "formats.f.pattern",
        ),
    ),
    (
        "TemplateDefaults.locale",
        R("defaults: { locale: @ }", "defaults.locale"),
    ),
    (
        "TemplateDefaults.currency",
        R("defaults: { currency: @ }", "defaults.currency"),
    ),
    (
        "FormatRef",
        R(
            "defaults: { formats: { date: @ } }",
            "defaults.formats.date",
        ),
    ),
    (
        "FormatRef",
        R(
            "defaults: { formats: { datetime: @ } }",
            "defaults.formats.datetime",
        ),
    ),
    (
        "FormatRef",
        R(
            "defaults: { formats: { number: @ } }",
            "defaults.formats.number",
        ),
    ),
    (
        "FormatRef",
        R(
            "defaults: { formats: { currency: @ } }",
            "defaults.formats.currency",
        ),
    ),
    (
        "FormatRef",
        R(
            "defaults: { formats: { percentage: @ } }",
            "defaults.formats.percentage",
        ),
    ),
    (
        "FormatRef",
        R(
            "defaults: { formats: { quantity: @ } }",
            "defaults.formats.quantity",
        ),
    ),
    (
        "InlineFormat.pattern",
        R(
            "defaults: { formats: { date: { pattern: @ } } }",
            "defaults.formats.date",
        ),
    ),
    (
        "Style.fontFamily",
        R("styles: { s: { fontFamily: @ } }", "styles.s.fontFamily"),
    ),
    (
        "Style.color",
        R("styles: { s: { color: @ } }", "styles.s.color"),
    ),
    (
        "Style.backgroundColor",
        R(
            "defaults: { style: { backgroundColor: @ } }",
            "defaults.style.backgroundColor",
        ),
    ),
    (
        "BorderColor",
        R("styles: { s: { borderColor: @ } }", "styles.s.borderColor"),
    ),
    (
        "BorderColor.top",
        R(
            "styles: { s: { borderColor: { top: @ } } }",
            "styles.s.borderColor",
        ),
    ),
    (
        "BorderColor.right",
        R(
            "styles: { s: { borderColor: { right: @ } } }",
            "styles.s.borderColor",
        ),
    ),
    (
        "BorderColor.bottom",
        R(
            "styles: { s: { borderColor: { bottom: @ } } }",
            "styles.s.borderColor",
        ),
    ),
    (
        "BorderColor.left",
        R(
            "styles: { s: { borderColor: { left: @ } } }",
            "styles.s.borderColor",
        ),
    ),
    ("Binding.key", I("type: text, data: { key: @ }")),
    (
        "Binding.format",
        I("type: text, bindings: { n: { key: a, format: @ } }"),
    ),
    (
        "VisibleBinding.key",
        I("type: rect, box: {}, visible: { key: @ }"),
    ),
    ("MarkBinding.key", I("type: checkbox, data: { key: @ }")),
    ("text.id", I("type: text, id: @")),
    (
        "text.bindings{}",
        I("type: text, bindings: { @: { key: a } }"),
    ),
    ("text.styleNames[]", I("type: text, styleNames: [a, @]")),
    (
        "Span.styleNames[]",
        I("type: text, spans: [{ styleNames: [@] }]"),
    ),
    (
        "TextMark.styleNames[]",
        I("type: text, mark: { styleNames: [@] }"),
    ),
    ("rect.id", I("type: rect, box: {}, id: @")),
    (
        "rect.styleNames[]",
        I("type: rect, box: {}, styleNames: [@]"),
    ),
    (
        "line.id",
        I("type: line, id: @, from: { x: 0, y: 0 }, to: { x: 1, y: 1 }"),
    ),
    (
        "LineStyle.color",
        I("type: line, from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, style: { color: @ }"),
    ),
    (
        "PointSpec.item",
        I("type: line, from: { x: 0, y: 0 }, to: { item: @ }"),
    ),
    (
        "table.id",
        I("type: table, data: { key: a }, columns: [], id: @"),
    ),
    (
        "table.styleNames[]",
        I("type: table, data: { key: a }, columns: [], styleNames: [@]"),
    ),
    (
        "TableHeaderSpec.styleNames[]",
        I("type: table, data: { key: a }, columns: [], header: { styleNames: [@] }"),
    ),
    (
        "HeaderGroup.styleNames[]",
        I(
            "type: table, data: { key: a }, columns: [], headerGroups: [{ span: 1, styleNames: [@] }]",
        ),
    ),
    (
        "RowSpec.styleNames[]",
        I("type: table, data: { key: a }, columns: [], row: { styleNames: [@] }"),
    ),
    (
        "RowSpec.alternateStyleNames[]",
        I("type: table, data: { key: a }, columns: [], row: { alternateStyleNames: [@] }"),
    ),
    (
        "RowConditionalStyle.styleNames[]",
        I(
            "type: table, data: { key: a }, columns: [], row: { conditionalStyles: [{ when: { key: a }, styleNames: [@] }] }",
        ),
    ),
    (
        "Column.id",
        I("type: table, data: { key: a }, columns: [{ id: @ }]"),
    ),
    (
        "Column.styleNames[]",
        I("type: table, data: { key: a }, columns: [{ styleNames: [@] }]"),
    ),
    ("page_number.id", I("type: page_number, id: @")),
    (
        "page_number.styleNames[]",
        I("type: page_number, styleNames: [@]"),
    ),
    ("image.id", I("type: image, id: @")),
    (
        "image.bindings{}",
        I("type: image, bindings: { @: { key: a } }"),
    ),
    ("image.styleNames[]", I("type: image, styleNames: [@]")),
    ("container.id", I("type: container, id: @")),
    (
        "container.styleNames[]",
        I("type: container, styleNames: [@]"),
    ),
    (
        "ContainerItem.id",
        I("type: repeat, data: { key: a }, cell: { id: @ }"),
    ),
    (
        "ContainerItem.styleNames[]",
        I("type: repeat_flow, data: { key: a }, item: { styleNames: [@] }"),
    ),
    (
        "repeat.id",
        I("type: repeat, data: { key: a }, cell: {}, id: @"),
    ),
    (
        "repeat_flow.id",
        I("type: repeat_flow, data: { key: a }, item: {}, id: @"),
    ),
    ("qr_code.id", I("type: qr_code, id: @")),
    (
        "qr_code.bindings{}",
        I("type: qr_code, bindings: { @: { key: a } }"),
    ),
    ("qr_code.styleNames[]", I("type: qr_code, styleNames: [@]")),
    ("list.id", I("type: list, data: { key: a }, id: @")),
    (
        "list.bindings{}",
        I("type: list, data: { key: a }, bindings: { @: { key: a } }"),
    ),
    (
        "list.styleNames[]",
        I("type: list, data: { key: a }, styleNames: [@]"),
    ),
    ("page_break.id", I("type: page_break, id: @")),
    (
        "char_grid.id",
        I("type: char_grid, grid: { charsPerLine: 1, lines: 1 }, id: @"),
    ),
    (
        "char_grid.bindings{}",
        I("type: char_grid, grid: { charsPerLine: 1, lines: 1 }, bindings: { @: { key: a } }"),
    ),
    (
        "char_grid.styleNames[]",
        I("type: char_grid, grid: { charsPerLine: 1, lines: 1 }, styleNames: [@]"),
    ),
    ("ellipse.id", I("type: ellipse, id: @")),
    ("ellipse.anchor", I("type: ellipse, anchor: @")),
    ("ellipse.styleNames[]", I("type: ellipse, styleNames: [@]")),
    ("checkbox.id", I("type: checkbox, id: @")),
    (
        "checkbox.styleNames[]",
        I("type: checkbox, styleNames: [@]"),
    ),
];

/// The template of a row with `name` in it, and the path a refusal names.
fn document(at: &In, name: &str) -> (String, &'static str) {
    let name = format!("\"{name}\"");
    match at {
        I(keys) => {
            let item = keys.replace('@', &name);
            let body = format!("sections: {{ body: {{ type: flow, items: [{{ {item} }}] }} }}\n");
            (body, "sections.body.items[0]")
        }
        R(keys, path) => {
            let keys = keys.replace('@', &name);
            let text = format!("{keys}\nsections: {{ body: {{ type: flow }} }}\n");
            (text, path)
        }
    }
}

/// Reads every field with a name of 1000 times `c`, and then of one more. The
/// end of a long message is clipped, so the reason and the start of the
/// quotation are what a refusal must keep.
fn assert_limited(c: &str) {
    let quoted = c.repeat(60);
    let refusal = format!(
        "a name, a color or a pattern may have at most 1000 characters, and this one \
         is longer: `{quoted}"
    );
    for (field, at) in NAMES {
        let (text, _) = document(at, &c.repeat(1000));
        parse_template(&text).unwrap_or_else(|err| panic!("{field}: {err}"));
        let (text, expected) = document(at, &c.repeat(1001));
        let err = parse_template(&text).expect_err(field);
        let CoreError::Located { path, message, .. } = err else { panic!("{field}: {err:?}") };
        assert_eq!(path, expected, "{field}");
        assert!(message.contains(&refusal), "{field}: {message}");
    }
}

#[test]
fn a_name_may_have_1000_characters_and_no_more() {
    assert_limited("n");
}

#[test]
fn the_limit_counts_characters_and_not_bytes() {
    assert_limited("名");
}

#[test]
fn a_refusal_is_a_parse_error_diagnostic_at_the_deepest_item() {
    let id = "n".repeat(1001);
    let text = format!(
        "sections:\n  header:\n    items:\n      - {{ type: text }}\n      - type: container\n\
         \x20       items: [{{ type: text }}, {{ type: text, id: {id} }}]\n\
         \x20 body: {{ type: flow }}\n"
    );
    let err = parse_template(&text).expect_err("a long id");
    let diag = err.to_diagnostic();
    assert_eq!(diag.code, "parse_error");
    assert_eq!(
        diag.path.as_deref(),
        Some("sections.header.items[1].items[1]")
    );
    let CoreError::Located {
        key, line, column, ..
    } = err
    else {
        panic!("{err:?}")
    };
    assert_eq!((key, line, column), (None, 0, 0));
}

/// Text an author may well write long has no limit of its own.
#[test]
fn content_longer_than_1000_characters_parses() {
    let long = format!("\"{}\"", "n".repeat(5000));
    for keys in [
        "type: text, text: @",
        "type: text, data: { key: a, placeholder: @ }",
        "type: text, spans: [{ text: @ }]",
        "type: text, text: a, link: { url: @ }",
        "type: image, src: @",
        "type: list, data: { key: a }, text: @, overflowText: @",
        "type: table, data: { key: a }, columns: [{ label: @ }], headerGroups: [{ span: 1, label: @ }]",
        "type: page_number, format: @",
        "type: checkbox, data: { key: a, equals: @ }",
    ] {
        let item = keys.replace('@', &long);
        let text = format!("sections: {{ body: {{ type: flow, items: [{{ {item} }}] }} }}\n");
        parse_template(&text).unwrap_or_else(|err| panic!("{keys}: {err}"));
    }
}

/// A `{key}` inside a text is part of the text, not a name of its own.
#[test]
fn a_key_inside_a_text_has_no_limit() {
    let text = format!("{{{}}}", "k".repeat(1001));
    let (text, _) = document(&I("type: text, text: @"), &text);
    parse_template(&text).expect("a text with a long key in it");
}

/// A value that is neither form is refused under the name of the public type.
#[test]
fn a_value_of_neither_form_names_the_type() {
    for (keys, name) in [
        ("version: [1]", "Version"),
        ("defaults: { formats: { date: [1] } }", "FormatRef"),
    ] {
        let text = format!("{keys}\nsections: {{ body: {{ type: flow }} }}\n");
        let message = parse_template(&text).expect_err(keys).to_string();
        let expected = format!("data did not match any variant of untagged enum {name}");
        assert!(message.contains(&expected), "{message}");
        assert!(!message.contains("Repr"), "{message}");
    }
}
