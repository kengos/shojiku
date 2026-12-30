//! One document or more per key with a range: where the value goes, and a
//! value inside the range that is drawn differently from a key left out.

use serde_json::{Value, json};

/// How a value is written: the number itself, or that many entries.
type Fill = fn(&Value) -> String;

pub(super) struct Case {
    pub node: &'static str,
    /// `<` and `>` hold the text that is gone when the key is left out, and
    /// `VALUE` in it is the value.
    pub template: &'static str,
    pub fill: Fill,
    /// `None` for a count: its entries are not drawn one by one here.
    pub middle: Option<Value>,
}

impl Case {
    pub fn at(&self, value: &Value) -> String {
        self.template
            .replace(['<', '>'], "")
            .replace("VALUE", &(self.fill)(value))
    }

    pub fn unset(&self) -> String {
        let (before, rest) = self.template.split_once('<').expect("a key to leave out");
        let (_, after) = rest.split_once('>').expect("where the key ends");
        format!("{before}{after}")
    }
}

fn number(value: &Value) -> String {
    value.to_string()
}

fn count(value: &Value) -> usize {
    usize::try_from(value.as_u64().expect("a count")).expect("a small count")
}

fn entries(value: &Value, entry: impl Fn(usize) -> String) -> String {
    (0..count(value)).map(entry).collect::<Vec<_>>().join(", ")
}

fn letters(value: &Value) -> String {
    "a".repeat(count(value))
}

macro_rules! body {
    ($item:literal) => {
        concat!("sections: { body: { type: flow, items: [", $item, "] } }")
    };
}

/// A node, a value inside its range, and the document.
type Number = (&'static str, f64, &'static str);

const NUMBERS: &[Number] = &[
    (
        "Style.fontSize",
        20.0,
        body!("{ type: text, text: a, style: { <fontSize: VALUE> } }"),
    ),
    (
        "Style.lineHeight",
        3.0,
        body!("{ type: text, text: a, style: { <lineHeight: VALUE> } }"),
    ),
    (
        "Style.letterSpacing",
        5.0,
        body!("{ type: text, text: aa, style: { <letterSpacing: VALUE> } }"),
    ),
    (
        "Style.borderWidth",
        5.0,
        body!("{ type: rect, box: { w: 90, h: 90 }, style: { <borderWidth: VALUE> } }"),
    ),
    (
        "Style.opacity",
        0.5,
        body!(
            "{ type: rect, box: { w: 90, h: 90 }, style: { backgroundColor: '#ff0000', <opacity: VALUE> } }"
        ),
    ),
    // A radius is shrunk to half its box, so in a small box every large radius
    // would be drawn alike.
    (
        "Style.borderRadius",
        5.0,
        body!(
            "{ type: container, box: { h: 9 }, items: [{ type: rect, box: { w: 1000000, h: 1000000 }, style: { borderWidth: 1, <borderRadius: VALUE> } }] }"
        ),
    ),
    (
        "LineStyle.width",
        5.0,
        body!(
            "{ type: container, box: { h: 9 }, items: [{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 }, style: { <width: VALUE> } }] }"
        ),
    ),
    (
        "LineStyle.opacity",
        0.5,
        body!(
            "{ type: container, box: { h: 9 }, items: [{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 0 }, style: { <opacity: VALUE> } }] }"
        ),
    ),
    (
        "GridSpec.columns",
        2.0,
        body!(
            "{ type: repeat, data: { key: few }, grid: { <columns: VALUE> }, cell: { items: [{ type: text, data: { key: a } }] } }"
        ),
    ),
    (
        "GridSpec.rows",
        2.0,
        body!(
            "{ type: repeat, data: { key: few }, grid: { <rows: VALUE> }, cell: { items: [{ type: text, data: { key: a } }] } }"
        ),
    ),
    (
        "GridSpec.gap",
        5.0,
        body!(
            "{ type: repeat, data: { key: few }, grid: { columns: 2, <gap: VALUE> }, cell: { items: [{ type: text, data: { key: a } }] } }"
        ),
    ),
    (
        "GridSpec.columnGap",
        5.0,
        body!(
            "{ type: repeat, data: { key: few }, grid: { columns: 2, <columnGap: VALUE> }, cell: { items: [{ type: text, data: { key: a } }] } }"
        ),
    ),
    (
        "GridSpec.rowGap",
        5.0,
        body!(
            "{ type: repeat, data: { key: few }, grid: { rows: 2, <rowGap: VALUE> }, cell: { items: [{ type: text, data: { key: a } }] } }"
        ),
    ),
    (
        "CharGridSpec.charsPerLine",
        3.0,
        body!("{ type: char_grid, text: aaaa, <grid: { charsPerLine: VALUE, lines: 1 }> }"),
    ),
    (
        "CharGridSpec.lines",
        3.0,
        body!("{ type: char_grid, text: aaaa, <grid: { charsPerLine: 1, lines: VALUE }> }"),
    ),
    (
        "CharGridSpec.cellSize",
        9.0,
        body!(
            "{ type: char_grid, text: aaaa, grid: { charsPerLine: 4, lines: 1, <cellSize: VALUE> } }"
        ),
    ),
    (
        "CharGridSpec.charGap",
        5.0,
        body!(
            "{ type: char_grid, text: aaaa, grid: { charsPerLine: 4, lines: 1, cellSize: 9, <charGap: VALUE> } }"
        ),
    ),
    (
        "CharGridSpec.lineGap",
        5.0,
        body!(
            "{ type: char_grid, text: aaaa, grid: { charsPerLine: 2, lines: 2, cellSize: 9, <lineGap: VALUE> } }"
        ),
    ),
    (
        "Item.char_grid.rubySize",
        3.0,
        body!(
            "{ type: char_grid, text: '猫《ねこ》', markup: aozora, grid: { charsPerLine: 2, lines: 2, cellSize: 20 }, <rubySize: VALUE> }"
        ),
    ),
    (
        "Item.text.rubySize",
        4.5,
        body!("{ type: text, text: 猫猫, ruby: [{ base: 猫猫, text: ねこ }], <rubySize: VALUE> }"),
    ),
    (
        "HeaderGroup.span",
        2.0,
        body!(
            "{ type: table, data: { key: few }, <headerGroups: [{ label: g, span: VALUE }],> columns: [{ label: a, data: { key: a } }, { label: b, data: { key: a } }] }"
        ),
    ),
    (
        "Item.table.cellPadding",
        9.0,
        body!(
            "{ type: table, data: { key: few }, <cellPadding: VALUE,> columns: [{ label: a, data: { key: a } }] }"
        ),
    ),
    (
        "Column.width",
        50.0,
        body!(
            "{ type: table, data: { key: few }, columns: [{ label: a, data: { key: a }, <width: VALUE> }, { label: b, data: { key: a } }] }"
        ),
    ),
    (
        "RowSpec.height",
        50.0,
        body!(
            "{ type: table, data: { key: few }, row: { <height: VALUE> }, columns: [{ label: a, data: { key: a } }] }"
        ),
    ),
    (
        "RowSpec.minHeight",
        50.0,
        body!(
            "{ type: table, data: { key: few }, row: { <minHeight: VALUE> }, columns: [{ label: a, data: { key: a } }] }"
        ),
    ),
    (
        "TableHeaderSpec.height",
        50.0,
        body!(
            "{ type: table, data: { key: few }, header: { <height: VALUE> }, columns: [{ label: a, data: { key: a } }] }"
        ),
    ),
    (
        "Item.repeat_flow.gap",
        5.0,
        body!(
            "{ type: repeat_flow, data: { key: few }, <gap: VALUE,> item: { items: [{ type: text, data: { key: a } }] } }"
        ),
    ),
    (
        "Body.flow.gap",
        5.0,
        "sections: { body: { type: flow, <gap: VALUE,> items: [{ type: text, text: a }, { type: text, text: b }] } }",
    ),
    (
        "OptBox.columnSpan",
        2.0,
        body!(
            "{ type: container, box: { type: grid, columns: 64 }, items: [{ type: text, text: a, box: { <columnSpan: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "OptBox.rowSpan",
        2.0,
        body!(
            "{ type: container, box: { type: grid, columns: 1, rows: [30, 30, 30] }, items: [{ type: text, text: a, box: { <rowSpan: VALUE> } }, { type: text, text: b }] }"
        ),
    ),
    (
        "OptBox.x",
        5.0,
        body!(
            "{ type: container, box: { h: 90 }, items: [{ type: rect, box: { y: 0, w: 9, h: 9, <x: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "OptBox.y",
        5.0,
        body!(
            "{ type: container, box: { h: 90 }, items: [{ type: rect, box: { x: 0, w: 9, h: 9, <y: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "OptBox.w",
        5.0,
        body!(
            "{ type: container, box: { h: 90 }, items: [{ type: rect, box: { x: 0, y: 0, h: 9, <w: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "OptBox.h",
        5.0,
        body!(
            "{ type: container, box: { h: 90 }, items: [{ type: rect, box: { x: 0, y: 0, w: 9, <h: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "OptBox.minWidth",
        90.0,
        body!(
            "{ type: container, box: { direction: row }, items: [{ type: text, text: a, box: { <minWidth: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "OptBox.maxWidth",
        9.0,
        body!("{ type: rect, box: { w: 90, h: 9, <maxWidth: VALUE> }, style: { borderWidth: 1 } }"),
    ),
    (
        "OptBox.minHeight",
        90.0,
        body!(
            "{ type: rect, box: { w: 90, h: 9, <minHeight: VALUE> }, style: { borderWidth: 1 } }"
        ),
    ),
    (
        "OptBox.maxHeight",
        5.0,
        body!(
            "{ type: rect, box: { w: 90, h: 9, <maxHeight: VALUE> }, style: { borderWidth: 1 } }"
        ),
    ),
    (
        "OptBox.gap",
        5.0,
        body!(
            "{ type: container, box: { <gap: VALUE> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "OptBox.gap",
        5.0,
        body!(
            "{ type: container, box: { type: grid, columns: 2, <gap: VALUE> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "OptBox.columnGap",
        5.0,
        body!(
            "{ type: container, box: { type: grid, columns: 2, <columnGap: VALUE> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "OptBox.rowGap",
        5.0,
        body!(
            "{ type: container, box: { type: grid, columns: 1, <rowGap: VALUE> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "OptBox.flexGrow",
        1.0,
        body!(
            "{ type: container, box: { direction: row, w: 90 }, items: [{ type: text, text: a, box: { <flexGrow: VALUE> }, style: { borderWidth: 1 } }] }"
        ),
    ),
    (
        "GridTrack",
        50.0,
        body!(
            "{ type: container, box: { type: grid, <columns: [VALUE, 1fr]> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "GridTrack",
        50.0,
        body!(
            "{ type: container, box: { type: grid, <rows: [VALUE, 9]> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "TrackSpec.@integer",
        2.0,
        body!(
            "{ type: container, box: { type: grid, <columns: VALUE> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "TrackSpec.@integer",
        2.0,
        body!(
            "{ type: container, box: { type: grid, h: 90, <rows: VALUE> }, items: [{ type: text, text: a }, { type: text, text: b }] }"
        ),
    ),
    (
        "EdgeSpec",
        5.0,
        body!("{ type: text, text: a, box: { <margin: VALUE> }, style: { borderWidth: 1 } }"),
    ),
    (
        "EdgeMapRepr.top",
        5.0,
        body!(
            "{ type: text, text: a, box: { margin: { <top: VALUE> } } }, { type: text, text: b }"
        ),
    ),
    (
        "EdgeMapRepr.right",
        5.0,
        body!(
            "{ type: text, text: a, box: { margin: { <right: VALUE> } }, style: { borderWidth: 1 } }"
        ),
    ),
    (
        "EdgeMapRepr.bottom",
        5.0,
        body!(
            "{ type: text, text: a, box: { margin: { <bottom: VALUE> } } }, { type: text, text: b }"
        ),
    ),
    (
        "EdgeMapRepr.left",
        5.0,
        body!(
            "{ type: text, text: a, box: { margin: { <left: VALUE> } }, style: { borderWidth: 1 } }"
        ),
    ),
    (
        "InsetSpec",
        5.0,
        body!("{ type: text, text: a, box: { <padding: VALUE> } }"),
    ),
    (
        "InsetSpec",
        5.0,
        "page: { <margin: VALUE> }\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "InsetSpec.top",
        5.0,
        body!("{ type: text, text: a, box: { padding: { <top: VALUE> } } }"),
    ),
    (
        "InsetSpec.right",
        5.0,
        body!(
            "{ type: text, text: a, box: { padding: { <right: VALUE> } }, style: { textAlign: right } }"
        ),
    ),
    (
        "InsetSpec.bottom",
        5.0,
        body!(
            "{ type: text, text: a, box: { padding: { <bottom: VALUE> } }, style: { borderWidth: 1 } }"
        ),
    ),
    (
        "InsetSpec.left",
        5.0,
        body!("{ type: text, text: a, box: { padding: { <left: VALUE> } } }"),
    ),
    (
        "InsetSpec.top",
        5.0,
        "page: { margin: { <top: VALUE> } }\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "PageSize.w",
        300.0,
        "page: { <size: { w: VALUE, h: 500 }> }\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "PageSize.h",
        300.0,
        "page: { <size: { w: 500, h: VALUE }> }\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "BoxSpec.x",
        5.0,
        "sections: { body: { type: flow, <box: { x: VALUE, y: 0, w: 90, h: 90 },> items: [{ type: text, text: a }] } }",
    ),
    (
        "BoxSpec.y",
        5.0,
        "sections: { body: { type: flow, <box: { x: 0, y: VALUE, w: 90, h: 90 },> items: [{ type: text, text: a }] } }",
    ),
    (
        "BoxSpec.w",
        5.0,
        "sections: { body: { type: flow, <box: { x: 0, y: 0, w: VALUE, h: 90 },> items: [{ type: text, text: a a a }] } }",
    ),
    (
        "BoxSpec.h",
        20.0,
        "sections: { body: { type: flow, <box: { x: 0, y: 0, w: 90, h: VALUE },> items: [{ type: text, text: a }, { type: text, text: a }, { type: text, text: a }] } }",
    ),
    (
        "PointSpec.x",
        5.0,
        body!(
            "{ type: container, box: { h: 9 }, items: [<{ type: line, from: { x: VALUE, y: 0 }, to: { x: 9, y: 0 } }>] }"
        ),
    ),
    (
        "PointSpec.y",
        5.0,
        body!(
            "{ type: container, box: { h: 9 }, items: [<{ type: line, from: { x: 0, y: VALUE }, to: { x: 9, y: 0 } }>] }"
        ),
    ),
    (
        "TextMark.padding",
        9.0,
        body!("{ type: text, text: a, mark: { <padding: VALUE> } }"),
    ),
];

/// The counts: a node, how that many entries are written, and the document.
const COUNTS: &[(&str, Fill, &str)] = &[
    (
        "Item.text.bindings",
        bindings,
        body!("{ type: text, text: a, <bindings: { VALUE }> }"),
    ),
    (
        "Item.image.bindings",
        bindings,
        body!("{ type: image, data: { key: image }, <bindings: { VALUE },> box: { w: 9, h: 9 } }"),
    ),
    (
        "Item.qr_code.bindings",
        bindings,
        body!("{ type: qr_code, text: a, <bindings: { VALUE },> box: { w: 90, h: 90 } }"),
    ),
    (
        "Item.list.bindings",
        bindings,
        body!("{ type: list, data: { key: names }, <bindings: { VALUE }> }"),
    ),
    (
        "Item.char_grid.bindings",
        bindings,
        body!(
            "{ type: char_grid, text: a, <bindings: { VALUE },> grid: { charsPerLine: 2, lines: 2 } }"
        ),
    ),
    (
        "Item.text.spans",
        |n| entries(n, |_| "{ text: a }".into()),
        body!("{ type: text, <spans: [VALUE]> }"),
    ),
    (
        "Item.text.ruby",
        |n| entries(n, |_| "{ base: 猫, text: ねこ }".into()),
        body!("{ type: text, text: 猫, <ruby: [VALUE]> }"),
    ),
    (
        "RubyPair.base",
        letters,
        body!("{ type: text, text: a, <ruby: [{ base: VALUE, text: ねこ }]> }"),
    ),
    (
        "RubyPair.text",
        letters,
        body!("{ type: text, text: 猫, <ruby: [{ base: 猫, text: VALUE }]> }"),
    ),
    (
        "RowSpec.conditionalStyles",
        |n| {
            entries(n, |_| {
                "{ when: { key: a, equals: row }, style: { color: '#ff0000' } }".into()
            })
        },
        body!(
            "{ type: table, data: { key: few }, row: { <conditionalStyles: [VALUE]> }, columns: [{ label: a, data: { key: a } }] }"
        ),
    ),
    (
        "Template.styles",
        |n| entries(n, |i| format!("s{i}: {{ color: '#ff0000' }}")),
        "<styles: { VALUE }>\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "Template.formats",
        |n| entries(n, |i| format!("f{i}: {{ type: date, pattern: yyyy }}")),
        "<formats: { VALUE }>\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "DocumentMeta.keywords",
        |n| entries(n, |i| format!("k{i}")),
        "document: { <keywords: [VALUE]> }\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "DocumentMeta.authors",
        |n| entries(n, |i| format!("k{i}")),
        "document: { <authors: [VALUE]> }\nsections: { body: { type: flow, items: [{ type: text, text: a }] } }",
    ),
    (
        "TrackSpec.@array",
        |n| entries(n, |_| "1fr".into()),
        body!(
            "{ type: container, box: { type: grid, <columns: [VALUE]> }, items: [{ type: text, text: a }] }"
        ),
    ),
    (
        "TrackSpec.@array",
        |n| entries(n, |_| "9".into()),
        body!(
            "{ type: container, box: { type: grid, <rows: [VALUE]> }, items: [{ type: text, text: a }] }"
        ),
    ),
];

fn bindings(value: &Value) -> String {
    entries(value, |i| format!("b{i}: {{ key: a }}"))
}

/// The shifts of an anchored end, which have no range: the engine holds the
/// point they land on, and not the shift.
pub(super) const SHIFTS: &[Number] = &[
    (
        "AnchorOffset.x",
        5.0,
        body!(
            "{ type: rect, id: a, box: { w: 9, h: 9 } }, { type: container, box: { h: 9 }, items: [{ type: line, from: { x: 0, y: 0 }, to: { item: a, edge: left, offset: { <x: VALUE> } } }] }"
        ),
    ),
    (
        "AnchorOffset.y",
        5.0,
        body!(
            "{ type: rect, id: a, box: { w: 9, h: 9 } }, { type: container, box: { h: 9 }, items: [{ type: line, from: { x: 0, y: 0 }, to: { item: a, edge: left, offset: { <y: VALUE> } } }] }"
        ),
    ),
];

pub(super) fn number_case(&(node, middle, template): &Number) -> Case {
    Case {
        node,
        template,
        fill: number,
        middle: Some(if WHOLE.contains(&node) {
            json!(middle as u64)
        } else {
            json!(middle)
        }),
    }
}

pub(super) fn cases() -> Vec<Case> {
    let numbers = NUMBERS.iter().map(number_case);
    let counts = COUNTS.iter().map(|&(node, fill, template)| Case {
        node,
        template,
        fill,
        middle: None,
    });
    numbers.chain(counts).collect()
}

/// The keys of [`NUMBERS`] that take a whole number.
const WHOLE: [&str; 8] = [
    "GridSpec.columns",
    "GridSpec.rows",
    "CharGridSpec.charsPerLine",
    "CharGridSpec.lines",
    "HeaderGroup.span",
    "OptBox.columnSpan",
    "OptBox.rowSpan",
    "TrackSpec.@integer",
];
