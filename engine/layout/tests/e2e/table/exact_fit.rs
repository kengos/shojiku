//! A table whose rows end exactly at the bottom of the flow region: the
//! rows stay on the page, also within the engine's 0.01pt overflow slack,
//! and `keepTogether` treats such a table as one that fits a page.

use crate::common::*;

/// A header row and body rows, 14.4pt each, in a `h`pt flow region, after
/// the flow items of `lead`.
fn table(h: f64, lead: &str, extra: &str) -> String {
    format!(
        r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 400, h: {h} }}
    items:
{lead}      - type: table
        data: {{ key: items }}
        cellPadding: 0
        header: {{ height: 14.4 }}
        row: {{ height: 14.4 }}
{extra}        columns:
          - label: H
            data: {{ key: n }}
            width: 100
"#
    )
}

fn body_rows(n: usize) -> Value {
    json!({ "items": (1..=n).map(|i| json!({"n": i.to_string()})).collect::<Vec<_>>() })
}

/// The text of every cell, page by page.
fn cells(doc: &LayoutDocument) -> Vec<Vec<String>> {
    doc.pages
        .iter()
        .map(|p| text_blocks(p).iter().flat_map(|b| line_texts(b)).collect())
        .collect()
}

fn codes(diags: &Diagnostics) -> Vec<String> {
    diags.iter().map(|d| d.code.to_string()).collect()
}

fn strings(rows: &[&str]) -> Vec<String> {
    rows.iter().map(|r| r.to_string()).collect()
}

/// The header and 8, 9 or 10 body rows, with the region height they fill.
const FULL_PAGES: [(usize, f64); 3] = [(8, 129.6), (9, 144.0), (10, 158.4)];

/// The cells of a page holding the header and body rows `1..=n`.
fn one_page(n: usize) -> Vec<String> {
    std::iter::once("H".to_string())
        .chain((1..=n).map(|i| i.to_string()))
        .collect()
}

#[test]
fn rows_that_exactly_fill_the_region_stay_on_one_page() {
    for (n, h) in FULL_PAGES {
        for region in [h, h - 0.005] {
            let (doc, diags) = run(&table(region, "", ""), body_rows(n));
            assert_eq!(codes(&diags), strings(&[]), "{region}");
            assert_eq!(cells(&doc), vec![one_page(n)], "{region}");
        }
        let (doc, diags) = run(&table(h - 0.02, "", ""), body_rows(n));
        assert_eq!(codes(&diags), strings(&[]), "{h}");
        let last = n.to_string();
        assert_eq!(
            cells(&doc),
            vec![one_page(n - 1), strings(&["H", &last])],
            "{h}"
        );
    }
}

#[test]
fn without_auto_page_break_the_exactly_fitting_last_row_is_kept() {
    let off = "        autoPageBreak: false\n";
    for (n, h) in FULL_PAGES {
        for region in [h, h - 0.005] {
            let (doc, diags) = run(&table(region, "", off), body_rows(n));
            assert_eq!(codes(&diags), strings(&[]), "{region}");
            assert_eq!(cells(&doc), vec![one_page(n)], "{region}");
        }
        let (doc, diags) = run(&table(h - 0.02, "", off), body_rows(n));
        assert_eq!(codes(&diags), strings(&["row_overflow"]), "{h}");
        assert_eq!(cells(&doc), vec![one_page(n - 1)], "{h}");
    }
}

#[test]
fn keep_together_moves_an_exactly_page_high_table_to_the_next_page() {
    let lead = "      - { type: rect, box: { w: 10, h: 30 } }\n";
    let keep = "        keepTogether: true\n";
    for region in [129.6, 129.595] {
        let (doc, diags) = run(&table(region, lead, keep), body_rows(8));
        assert_eq!(codes(&diags), strings(&[]), "{region}");
        assert_eq!(cells(&doc), vec![strings(&[]), one_page(8)], "{region}");
    }
    // Taller than a page: it starts under the rect and splits.
    let (doc, diags) = run(&table(129.58, lead, keep), body_rows(8));
    assert_eq!(codes(&diags), strings(&[]));
    assert_eq!(
        cells(&doc),
        vec![one_page(5), strings(&["H", "6", "7", "8"])]
    );
}
