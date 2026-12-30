//! Each stated value against the engine: a template that leaves the key out
//! is laid out like one that writes the stated value, and differently from one
//! that writes another value. The second half shows that the template reads
//! the key at all.

use super::super::stated;
use crate::inspect::inspect_json;
use crate::test_support::run;
use serde_json::{Value, json};

/// A 2x1 PNG.
const IMAGE: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGP4zwAE/wEHAAH/4iOeWQAAAABJRU5ErkJggg==";

/// A key, a template with `KEY` where it goes in a flow mapping, and a value
/// other than its initial one.
const CASES: [(&str, &str, &str); 69] = [
    (
        "PageSpec.size",
        r##"page: { KEY }
sections: { body: { type: flow,  items: [{ type: text, text: a }] } }"##,
        r##"A5"##,
    ),
    (
        "PageSpec.orientation",
        r##"page: { KEY }
sections: { body: { type: flow,  items: [{ type: text, text: a }] } }"##,
        r##"landscape"##,
    ),
    (
        "PageSpec.margin",
        r##"page: { KEY }
sections: { body: { type: flow,  items: [{ type: text, text: a }] } }"##,
        r##"10"##,
    ),
    (
        "Band.repeat",
        r##"sections: { header: { KEY items: [{ type: text, text: a }] }, body: { type: flow, items: [{ type: text, text: a }, { type: page_break }, { type: text, text: bbb }] } }"##,
        r##"first_page"##,
    ),
    (
        "Body.flow.gap",
        r##"sections: { body: { type: flow, KEY items: [{ type: text, text: a }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "OptBox.type",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY columns: 2, w: 200, h: 100 }, items: [{ type: text, text: a }, { type: text, text: bbb }] }] } }"##,
        r##"grid"##,
    ),
    (
        "OptBox.margin",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, box: { KEY } }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "OptBox.padding",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, box: { KEY } }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "OptBox.gap",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY }, items: [{ type: text, text: a }, { type: text, text: bbb }] }] } }"##,
        r##"5"##,
    ),
    (
        "OptBox.alignItems",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY direction: row, w: 200, h: 100 }, items: [{ type: text, text: a, box: { w: 50 }, style: { borderWidth: 1 } }] }] } }"##,
        r##"center"##,
    ),
    (
        "OptBox.justifyContent",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY direction: row, w: 200 }, items: [{ type: rect, box: { w: 20, h: 20 }, style: { borderWidth: 1 } }, { type: rect, box: { w: 20, h: 20 }, style: { borderWidth: 1 } }] }] } }"##,
        r##"end"##,
    ),
    (
        "OptBox.flexBasis",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { direction: row, w: 200 }, items: [{ type: text, text: a, box: { flexGrow: 1, KEY } }, { type: text, text: bbb, box: { flexGrow: 1 } }] }] } }"##,
        r##"0"##,
    ),
    (
        "OptBox.columns",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { type: grid, KEY w: 200 }, items: [{ type: text, text: a }, { type: text, text: bbb }] }] } }"##,
        r##"2"##,
    ),
    (
        "OptBox.columnSpan",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { type: grid, columns: 2, w: 200 }, items: [{ type: text, text: a, box: { KEY } }, { type: text, text: bbb }] }] } }"##,
        r##"2"##,
    ),
    (
        "OptBox.rowSpan",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { type: grid, columns: 2, w: 200 }, items: [{ type: text, text: a, box: { KEY } }, { type: text, text: bbb }, { type: text, text: bbb }] }] } }"##,
        r##"2"##,
    ),
    (
        "Binding.scope",
        r##"sections: { body: { type: flow,  items: [{ type: repeat_flow, data: { key: few }, item: { items: [{ type: text, data: { key: a, KEY } }] } }] } }"##,
        r##"document"##,
    ),
    (
        "MarkBinding.scope",
        r##"sections: { body: { type: flow,  items: [{ type: repeat_flow, data: { key: few }, item: { items: [{ type: checkbox, data: { key: on, KEY } }] } }] } }"##,
        r##"document"##,
    ),
    (
        "VisibleBinding.scope",
        r##"sections: { body: { type: flow,  items: [{ type: repeat_flow, data: { key: few }, item: { items: [{ type: text, text: x, visible: { key: on, KEY } }] } }] } }"##,
        r##"document"##,
    ),
    (
        "VisibleBinding.collapse",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: x, visible: { key: on, KEY } }, { type: text, text: bbb }] } }"##,
        r##"true"##,
    ),
    (
        "Item.image.fit",
        r##"sections: { body: { type: flow,  items: [{ type: image, data: { key: image }, box: { w: 100, h: 30 }, KEY }] } }"##,
        r##"stretch"##,
    ),
    (
        "Item.qr_code.errorCorrection",
        r##"sections: { body: { type: flow,  items: [{ type: qr_code, text: "a text long enough that the level decides how large the code is", box: { w: 60, h: 60 }, KEY }] } }"##,
        r##"high"##,
    ),
    (
        "Item.page_number.format",
        r##"sections: { footer: { items: [{ type: page_number, KEY }] }, body: { type: flow, items: [{ type: text, text: a }] } }"##,
        r##""{page}""##,
    ),
    (
        "Item.list.overflowText",
        r##"sections: { body: { type: flow,  items: [{ type: list, data: { key: names }, box: { h: 30 }, KEY }] } }"##,
        r##"more"##,
    ),
    (
        "Item.checkbox.checked",
        r##"sections: { body: { type: flow,  items: [{ type: checkbox, KEY }] } }"##,
        r##"true"##,
    ),
    (
        "Item.table.autoPageBreak",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: many }, KEY columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"false"##,
    ),
    (
        "Item.table.repeatHeader",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: many }, KEY columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"false"##,
    ),
    (
        "Item.table.keepTogether",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 10, h: 740 } }, { type: table, data: { key: few }, KEY columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"true"##,
    ),
    (
        "Item.table.mergeEmptyCells",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: few }, KEY columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"true"##,
    ),
    (
        "Item.table.emptyBehavior",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: none }, KEY columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"reserve"##,
    ),
    (
        "Item.table.cellPadding",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: few }, KEY columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"2"##,
    ),
    (
        "RowSpec.minHeight",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: few }, row: { KEY }, columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"40"##,
    ),
    (
        "TableHeaderSpec.visuallyHidden",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: few }, header: { KEY }, columns: [{ label: A, data: { key: a } }, { label: B, data: { key: b } }] }] } }"##,
        r##"true"##,
    ),
    (
        "Column.type",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: few }, row: { height: 60 }, columns: [{ label: A, KEY data: { key: a } }] }] } }"##,
        r##"qr_code"##,
    ),
    (
        "Column.fit",
        r##"sections: { body: { type: flow,  items: [{ type: table, data: { key: few }, row: { height: 30 }, columns: [{ label: A, type: image, KEY data: { key: image } }] }] } }"##,
        r##"stretch"##,
    ),
    (
        "Item.repeat.breakBefore",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a }, { type: repeat, data: { key: few }, KEY grid: { rows: 3 }, cell: { items: [{ type: text, data: { key: a } }] } }] } }"##,
        r##"auto"##,
    ),
    (
        "Item.repeat.cutMarks",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a }, { type: repeat, data: { key: few }, KEY grid: { rows: 3 }, cell: { items: [{ type: text, data: { key: a } }] } }] } }"##,
        r##"true"##,
    ),
    (
        "GridSpec.columns",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a }, { type: repeat, data: { key: few },  grid: { KEY rows: 3 }, cell: { items: [{ type: text, data: { key: a } }] } }] } }"##,
        r##"2"##,
    ),
    (
        "GridSpec.rows",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a }, { type: repeat, data: { key: few },  grid: { KEY columns: 1 }, cell: { items: [{ type: text, data: { key: a } }] } }] } }"##,
        r##"3"##,
    ),
    (
        "GridSpec.direction",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a }, { type: repeat, data: { key: few },  grid: { KEY rows: 2, columns: 2 }, cell: { items: [{ type: text, data: { key: a } }] } }] } }"##,
        r##"column"##,
    ),
    (
        "GridSpec.gap",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a }, { type: repeat, data: { key: few },  grid: { KEY rows: 2, columns: 2 }, cell: { items: [{ type: text, data: { key: a } }] } }] } }"##,
        r##"9"##,
    ),
    (
        "Item.repeat_flow.gap",
        r##"sections: { body: { type: flow,  items: [{ type: repeat_flow, KEY data: { key: few }, item: { items: [{ type: text, text: a }] } }] } }"##,
        r##"5"##,
    ),
    (
        "Item.char_grid.writingMode",
        r##"sections: { body: { type: flow,  items: [{ type: char_grid, text: "あいう。え", KEY grid: { charsPerLine: 3, lines: 2,  } }] } }"##,
        r##"vertical_rl"##,
    ),
    (
        "Item.char_grid.kinsoku",
        r##"sections: { body: { type: flow,  items: [{ type: char_grid, text: "あいう。え", KEY grid: { charsPerLine: 3, lines: 2,  } }] } }"##,
        r##"none"##,
    ),
    (
        "CharGridSpec.charGap",
        r##"sections: { body: { type: flow,  items: [{ type: char_grid, text: "あいう。え",  grid: { charsPerLine: 3, lines: 2, KEY } }] } }"##,
        r##"5"##,
    ),
    (
        "CharGridSpec.lineGap",
        r##"sections: { body: { type: flow,  items: [{ type: char_grid, text: "あいう。え",  grid: { charsPerLine: 3, lines: 2, KEY } }] } }"##,
        r##"5"##,
    ),
    (
        "PointSpec.edge",
        r##"sections: { body: { type: absolute, items: [{ type: rect, id: box, box: { x: 10, y: 10, w: 40, h: 20 } }, { type: line, from: { item: box, KEY }, to: { x: 200, y: 90 } }] } }"##,
        r##"top"##,
    ),
    (
        "AnchorOffset.x",
        r##"sections: { body: { type: absolute, items: [{ type: rect, id: box, box: { x: 10, y: 10, w: 40, h: 20 } }, { type: line, from: { item: box, offset: { KEY } }, to: { x: 200, y: 90 } }] } }"##,
        r##"5"##,
    ),
    (
        "AnchorOffset.y",
        r##"sections: { body: { type: absolute, items: [{ type: rect, id: box, box: { x: 10, y: 10, w: 40, h: 20 } }, { type: line, from: { item: box, offset: { KEY } }, to: { x: 200, y: 90 } }] } }"##,
        r##"5"##,
    ),
    (
        "TextMark.padding",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, style: { fontSize: 20 }, mark: { KEY } }] } }"##,
        r##"1em"##,
    ),
    (
        "EdgeMapRepr.top",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { direction: row }, items: [{ type: text, text: a, box: { w: 60, margin: { KEY } } }, { type: text, text: bbb }] }, { type: text, text: ccc }] } }"##,
        r##"5"##,
    ),
    (
        "EdgeMapRepr.right",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { direction: row }, items: [{ type: text, text: a, box: { w: 60, margin: { KEY } } }, { type: text, text: bbb }] }, { type: text, text: ccc }] } }"##,
        r##"5"##,
    ),
    (
        "EdgeMapRepr.bottom",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { direction: row }, items: [{ type: text, text: a, box: { w: 60, margin: { KEY } } }, { type: text, text: bbb }] }, { type: text, text: ccc }] } }"##,
        r##"5"##,
    ),
    (
        "EdgeMapRepr.left",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { direction: row }, items: [{ type: text, text: a, box: { w: 60, margin: { KEY } } }, { type: text, text: bbb }] }, { type: text, text: ccc }] } }"##,
        r##"5"##,
    ),
    (
        "InsetSpec.top",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, box: { w: 60, padding: { KEY } }, style: { textAlign: center } }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "InsetSpec.right",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, box: { w: 60, padding: { KEY } }, style: { textAlign: center } }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "InsetSpec.bottom",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, box: { w: 60, padding: { KEY } }, style: { textAlign: center } }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "InsetSpec.left",
        r##"sections: { body: { type: flow,  items: [{ type: text, text: a, box: { w: 60, padding: { KEY } }, style: { textAlign: center } }, { type: text, text: bbb }] } }"##,
        r##"5"##,
    ),
    (
        "BorderWidth.top",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: { left: 1, KEY } } }] } }"##,
        r##"2"##,
    ),
    (
        "BorderColor.top",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderColor: { left: "#ff0000", KEY } } }] } }"##,
        r##""#00ff00""##,
    ),
    (
        "BorderStyle.top",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderStyle: { left: double, KEY } } }] } }"##,
        r##"dashed"##,
    ),
    (
        "BorderWidth.right",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: { left: 1, KEY } } }] } }"##,
        r##"2"##,
    ),
    (
        "BorderColor.right",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderColor: { left: "#ff0000", KEY } } }] } }"##,
        r##""#00ff00""##,
    ),
    (
        "BorderStyle.right",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderStyle: { left: double, KEY } } }] } }"##,
        r##"dashed"##,
    ),
    (
        "BorderWidth.bottom",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: { left: 1, KEY } } }] } }"##,
        r##"2"##,
    ),
    (
        "BorderColor.bottom",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderColor: { left: "#ff0000", KEY } } }] } }"##,
        r##""#00ff00""##,
    ),
    (
        "BorderStyle.bottom",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderStyle: { left: double, KEY } } }] } }"##,
        r##"dashed"##,
    ),
    (
        "BorderWidth.left",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: { top: 1, KEY } } }] } }"##,
        r##"2"##,
    ),
    (
        "BorderColor.left",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderColor: { top: "#ff0000", KEY } } }] } }"##,
        r##""#00ff00""##,
    ),
    (
        "BorderStyle.left",
        r##"sections: { body: { type: flow,  items: [{ type: rect, box: { w: 40, h: 20 }, style: { borderWidth: 1, borderStyle: { top: double, KEY } } }] } }"##,
        r##"dashed"##,
    ),
];

/// Keys whose unset value a grid box sets in its own code, apart from the
/// flex box's. `alignItems` needs two heights in one row, `justifyContent`
/// tracks that leave width over, and `gap` two rows and two columns.
const GRID_CASES: [(&str, &str, &str); 3] = [
    (
        "OptBox.alignItems",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY type: grid, columns: 2, w: 200 }, items: [{ type: text, text: a, style: { borderWidth: 1 } }, { type: rect, box: { w: 20, h: 40 } }] }] } }"##,
        r##"center"##,
    ),
    (
        "OptBox.justifyContent",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY type: grid, columns: [50, 50], w: 200 }, items: [{ type: text, text: a }, { type: text, text: bbb }] }] } }"##,
        r##"end"##,
    ),
    (
        "OptBox.gap",
        r##"sections: { body: { type: flow,  items: [{ type: container, box: { KEY type: grid, columns: 2, w: 200 }, items: [{ type: text, text: a }, { type: text, text: bbb }, { type: text, text: a }] }] } }"##,
        r##"5"##,
    ),
];

/// The one key whose other value stops the drawing here: a table longer than
/// the page that may not break is refused with `RowOverflow`.
const REFUSED: &str = "Item.table.autoPageBreak";

fn params() -> String {
    let row = |i: usize| {
        let b = if i.is_multiple_of(2) { "" } else { "b" };
        json!({ "a": format!("row {i}"), "b": b, "on": true, "image": IMAGE })
    };
    let rows = |n: usize| (0..n).map(row).collect::<Vec<Value>>();
    json!({
        "a": "document", "on": false, "image": IMAGE, "none": [],
        "names": ["n1", "n2", "n3", "n4", "n5"], "few": rows(3), "many": rows(60),
    })
    .to_string()
}

/// What the engine lays out for `template` with `KEY` replaced by `entry`, or
/// the diagnostics it refuses to draw with.
fn drawn(template: &str, entry: &str) -> Result<String, String> {
    let source = template.replace("KEY", entry);
    let prepared = run(&source, &params()).map_err(|e| format!("{e:?}"))?;
    Ok(inspect_json(&prepared).expect("the layout serializes"))
}

/// Lays out one case with its key unset, at its stated value and at the
/// other one, and pushes what disagrees into `wrong`.
fn compare(
    stated: &[(&str, Value)],
    (node, template, other): (&str, &str, &str),
    wrong: &mut Vec<String>,
) {
    let (_, value) = stated
        .iter()
        .find(|(name, _)| *name == node)
        .unwrap_or_else(|| panic!("`{node}` is not stated"));
    let key = node.rsplit('.').next().expect("a key");
    let unset = drawn(template, "");
    let initial = drawn(template, &format!("{key}: {value},"));
    for refused in [&unset, &initial]
        .into_iter()
        .filter_map(|r| r.as_ref().err())
    {
        wrong.push(format!("`{node}` is refused: {refused}"));
    }
    if unset != initial {
        wrong.push(format!("`{node}`: unset is not {value}"));
    }
    let changed = drawn(template, &format!("{key}: {other},"));
    if let Err(refused) = &changed {
        assert_eq!(node, REFUSED, "{refused}");
        assert!(refused.contains("RowOverflow"), "{refused}");
    }
    if unset == changed {
        wrong.push(format!("`{node}`: {other} changes nothing"));
    }
}

#[test]
fn leaving_a_key_out_draws_what_its_stated_value_draws() {
    let stated = stated();
    let covered: Vec<&str> = CASES.iter().map(|(node, _, _)| *node).collect();
    for (node, _) in &stated {
        assert!(covered.contains(node), "`{node}` has no template here");
    }
    assert_eq!(covered.len(), stated.len());
    let mut wrong = Vec::new();
    for case in CASES {
        compare(&stated, case, &mut wrong);
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

#[test]
fn leaving_a_key_out_of_a_grid_box_draws_what_its_stated_value_draws() {
    let stated = stated();
    let mut wrong = Vec::new();
    for case in GRID_CASES {
        compare(&stated, case, &mut wrong);
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}
