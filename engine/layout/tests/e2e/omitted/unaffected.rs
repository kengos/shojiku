//! What more diagnostics than the limit must not change: how a vertical text
//! block is placed, which errors are reported, and that a measure pass is
//! not heard.

use super::{ITEM, all_missing, flow_body, missing, omitted, records, text_missing};
use crate::common::*;

/// The laid-out pages and placements of `items`, after a text with `count`
/// missing keys that itself always draws `x`.
fn placed_after(count: usize, items: &str) -> (usize, Value) {
    let yaml = flow_body(&format!("{}{items}", text_missing(count)));
    let out = run_full(&yaml, json!({}));
    let last = out.diagnostics.iter().last().expect("a diagnostic");
    assert_eq!(
        last.code.as_str(),
        if count > 1000 {
            "layout_findings_omitted"
        } else {
            "vertical_text_overflow"
        }
    );
    (out.document.pages.len(), json!([out.document, out.boxes]))
}

#[test]
fn a_vertical_block_no_column_of_which_fits_is_still_placed_whole() {
    let style = "style: { writingMode: vertical_rl }";
    for text in [
        "text: あいうえおか",
        "spans: [{ text: あいう }, { text: えおか }]",
    ] {
        let items = format!("      - {{ type: text, box: {{ w: 5, h: 30 }}, {style}, {text} }}\n");
        let (pages, placed) = placed_after(0, &items);
        assert_eq!(pages, 1, "{text}");
        assert_eq!(placed_after(1001, &items), (1, placed), "{text}");
    }
}

#[test]
fn errors_found_after_a_thousand_warnings_are_listed() {
    let table = |extra: &str| {
        format!(
            "      - type: table\n        data: {{ key: rows }}\n{extra}        row: {{ height: 400 }}\n        columns: [{{ data: {{ key: n }}, width: 100 }}]\n"
        )
    };
    let items = format!(
        "{}{}{}",
        text_missing(1001),
        table("        autoPageBreak: false\n"),
        table("")
    );
    let rows: Vec<Value> = (0..600).map(|n| json!({ "n": n })).collect();
    let (doc, diags) = run(&flow_body(&items), json!({ "rows": rows }));
    assert_eq!(doc.pages.len(), MAX_PAGES);
    assert!(diags.has_errors());
    let mut expected = all_missing(ITEM, 1000);
    expected.push(json!([
        "row_overflow",
        "error",
        "sections.body.items[1]",
        "table `rows` overflows and autoPageBreak is disabled",
    ]));
    expected.push(json!([
        "page_overflow",
        "error",
        "sections.body.items[2]",
        "layout exceeded 500 pages; output truncated",
    ]));
    expected.push(omitted(1));
    assert_eq!(records(&diags), expected);
}

#[test]
fn what_a_measure_pass_finds_is_not_counted() {
    // The row's height comes from its cell, which is laid out to measure it
    // and again to draw it.
    let items = |count: usize| {
        let text = text_missing(count);
        let text = text.trim().trim_start_matches("- ");
        format!(
            "      - type: table\n        data: {{ key: rows }}\n        row: {{ minHeight: 20 }}\n        columns: [{{ width: 200, cell: {{ items: [{text}] }} }}]\n"
        )
    };
    let path = "sections.body.items[0].columns[0].cell.items[0]";
    let row = json!({ "rows": [{}] });
    let (_, diags) = run(&flow_body(&items(1)), row.clone());
    assert_eq!(records(&diags), [missing(path, 0)]);
    let (_, diags) = run(&flow_body(&items(1001)), row);
    let mut expected = all_missing(path, 1000);
    expected.push(omitted(1));
    assert_eq!(records(&diags), expected);
}
