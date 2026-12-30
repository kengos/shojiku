//! The limits a host can set (`LayoutLimits`), lowered and raised: exactly
//! the limit passes, one more is cut, and what is reported names the value
//! in effect. The defaults are pinned by the other suites.

use crate::common::*;

/// A body of `count` one-line text items, one to a page.
fn pages(count: usize) -> String {
    let items = "      - { type: text, text: x, box: { h: 25 } }\n".repeat(count);
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 400, h: 30 }}\n    items:\n{items}"
    )
}

/// The page count and `(code, max)` of each diagnostic.
fn outcome(out: &LayoutOutput) -> (usize, Vec<(&'static str, Option<f64>)>) {
    let diags = out.diagnostics.iter();
    let diags = diags
        .map(|d| (d.code.as_str(), arg_num(d, "max")))
        .collect();
    (out.document.pages.len(), diags)
}

#[test]
fn a_flow_has_as_many_pages_as_the_limit_and_no_more() {
    let run = |count, limit| outcome(&run_limited(&pages(count), json!({}), "maxPages", limit));
    let overflow = |max| vec![("page_overflow", Some(max))];
    assert_eq!(run(2, 2), (2, vec![]));
    assert_eq!(run(3, 2), (2, overflow(2.0)));
    assert_eq!(run(1, 1), (1, vec![]));
    assert_eq!(run(2, 1), (1, overflow(1.0)));
    assert_eq!(run(501, 501), (501, vec![]));
    assert_eq!(run(502, 501), (501, overflow(501.0)));
}

/// A 1x1 grid to a page, each cell a character and the mark hanging in it.
fn grid(cells: usize) -> String {
    format!(
        "page: {{ size: {{ w: 100, h: 30 }}, margin: 0 }}\nsections:\n  body:\n    \
         type: flow\n    items:\n      - type: char_grid\n        text: {}\n        \
         grid: {{ charsPerLine: 1, lines: 1, cellSize: 20 }}\n",
        "あ。".repeat(cells)
    )
}

#[test]
fn a_char_grid_has_as_many_sheets_as_the_page_limit_and_no_more() {
    let run = |cells, limit| outcome(&run_limited(&grid(cells), json!({}), "maxPages", limit));
    let overflow = |max| vec![("page_overflow", Some(max))];
    assert_eq!(run(1, 1), (1, vec![]));
    assert_eq!(run(2, 1), (1, overflow(1.0)));
    assert_eq!(run(3, 3), (3, vec![]));
    assert_eq!(run(4, 3), (3, overflow(3.0)));
    assert_eq!(run(501, 501), (501, vec![]));
    assert_eq!(run(502, 501), (501, overflow(501.0)));
}

#[test]
fn a_char_grid_whose_sheets_stack_is_whole_within_the_page_limit() {
    // Six sheets of 20pt on one page of 200pt.
    let yaml = "page: { size: { w: 100, h: 200 }, margin: 0 }\nsections:\n  body:\n    \
         type: flow\n    items:\n      - type: char_grid\n        \
         text: あいうえおかきくけこさし\n        \
         grid: { charsPerLine: 2, lines: 1, cellSize: 20 }\n";
    let out = run_limited(yaml, json!({}), "maxPages", 1);
    assert_eq!(outcome(&out), (1, vec![]));
    let blocks = text_blocks(&out.document.pages[0]);
    assert_eq!(blocks.len(), 6);
    assert_eq!(
        all_text(&out.document.pages[0]).replace('\n', ""),
        "あいうえおかきくけこさし"
    );
}

#[test]
fn a_char_grid_is_drawn_whole_or_the_page_limit_is_reported() {
    for (limit, per_page) in [(1, 1), (1, 2), (1, 3), (2, 1), (2, 3), (3, 2)] {
        for cell in ["あ", "あ。"] {
            for sheets in 1..=limit * per_page + 2 {
                let yaml = format!(
                    "page: {{ size: {{ w: 100, h: {} }}, margin: 0 }}\nsections:\n  \
                     body:\n    type: flow\n    items:\n      - type: char_grid\n        \
                     text: {}\n        \
                     grid: {{ charsPerLine: 1, lines: 1, cellSize: 20 }}\n",
                    per_page * 20 + 10,
                    cell.repeat(sheets)
                );
                let out = run_limited(&yaml, json!({}), "maxPages", limit as u64);
                let drawn: String = out.document.pages.iter().map(all_text).collect();
                let (kept, diags) = match sheets <= limit * per_page {
                    true => (sheets, vec![]),
                    false => (
                        limit * per_page,
                        vec![("page_overflow", Some(limit as f64))],
                    ),
                };
                let case = format!("{limit} pages of {per_page}, {sheets} of {cell}");
                assert_eq!(drawn.replace('\n', ""), cell.repeat(kept), "{case}");
                assert_eq!(outcome(&out), (kept.div_ceil(per_page), diags), "{case}");
            }
        }
    }
}

/// Every kind of content that starts pages, each three pages long on a page
/// 30pt high.
const THREE_PAGES: [(&str, &str); 7] = [
    (
        "repeat",
        "      - type: repeat\n        data: { key: rows }\n        \
         grid: { columns: 1, rows: 1 }\n        cell: { items: [] }\n",
    ),
    (
        "repeat_flow",
        "      - type: repeat_flow\n        data: { key: rows }\n        \
         item:\n          box: { h: 25 }\n          items: []\n",
    ),
    (
        "table",
        "      - type: table\n        data: { key: rows }\n        \
         header: { height: 0 }\n        row: { height: 25 }\n        \
         columns:\n          - { data: { key: n }, label: n }\n",
    ),
    (
        "vertical text",
        "      - type: text\n        text: あいうえおか\n        \
         box: { w: 10, h: 20 }\n        \
         style: { writingMode: vertical_rl, fontSize: 10, lineHeight: 1.0 }\n",
    ),
    (
        "horizontal text",
        "      - type: text\n        text: \"a\\nb\\nc\"\n        \
         style: { fontSize: 25, lineHeight: 1.0 }\n",
    ),
    (
        "page_break",
        "      - { type: text, text: x }\n      - type: page_break\n      \
         - { type: text, text: x }\n      - type: page_break\n      \
         - { type: text, text: x }\n",
    ),
    (
        "items",
        "      - { type: text, text: x, box: { h: 25 } }\n      \
         - { type: text, text: x, box: { h: 25 } }\n      \
         - { type: text, text: x, box: { h: 25 } }\n",
    ),
];

#[test]
fn everything_that_starts_pages_stops_at_the_limit() {
    for (name, items) in THREE_PAGES {
        let yaml = format!(
            "page: {{ size: {{ w: 10, h: 30 }}, margin: 0 }}\nsections:\n  body:\n    \
             type: flow\n    items:\n{items}"
        );
        let params = json!({ "rows": [{ "n": 1 }, { "n": 2 }, { "n": 3 }] });
        let run = |limit| {
            let out = run_limited(&yaml, params.clone(), "maxPages", limit);
            let (pages, diags) = outcome(&out);
            let limits = diags.into_iter().filter(|d| d.0 == "page_overflow");
            (pages, limits.collect::<Vec<_>>())
        };
        assert_eq!(run(3), (3, vec![]), "{name}");
        assert_eq!(run(2), (2, vec![("page_overflow", Some(2.0))]), "{name}");
        assert_eq!(run(1), (1, vec![("page_overflow", Some(1.0))]), "{name}");
    }
}

#[test]
fn a_short_grid_lays_out_under_the_largest_page_limit() {
    let out = run_limited(&grid(3), json!({}), "maxPages", 4_294_967_294);
    assert_eq!(outcome(&out), (3, vec![]));
}

/// The lines of a list of `count` entries, laid out in the writing mode
/// `mode` under `maxListEntries: limit`. No diagnostic is reported.
fn entries(count: usize, limit: u64, mode: &str) -> Vec<String> {
    let template = format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 20000, h: 800 }}\n    items:\n      - type: list\n        \
         data: {{ key: rows }}\n        style: {{ fontSize: 10, lineHeight: 1.0, writingMode: {mode} }}\n"
    );
    let rows: Vec<String> = (1..=count).map(|n| format!("e{n}")).collect();
    let out = run_limited(&template, json!({ "rows": rows }), "maxListEntries", limit);
    assert!(
        out.diagnostics
            .iter()
            .all(|d| d.code == "section_overflow" || d.code == "flow_item_overflow"),
        "{:?}",
        out.diagnostics
    );
    let block = text_blocks(&out.document.pages[0])[0];
    block.lines.iter().map(|line| line.text.clone()).collect()
}

#[test]
fn a_list_draws_as_many_entries_as_the_limit_and_counts_the_rest() {
    for mode in ["horizontal_tb", "vertical_rl"] {
        assert_eq!(entries(2, 2, mode), ["e1", "e2"], "{mode}");
        assert_eq!(entries(3, 2, mode), ["e1", "e2", "+1"], "{mode}");
        assert_eq!(entries(5, 2, mode), ["e1", "e2", "+3"], "{mode}");
        assert_eq!(entries(2, 1, mode), ["e1", "+1"], "{mode}");

        let at = entries(1_001, 1_001, mode);
        assert_eq!(at.len(), 1_001, "{mode}");
        assert_eq!(at[1_000], "e1001", "{mode}");
        let over = entries(1_002, 1_001, mode);
        assert_eq!(over.len(), 1_002, "{mode}");
        assert_eq!(over[1_000..], ["e1001", "+1"], "{mode}");

        assert_eq!(entries(1, 4_294_967_295, mode), ["e1"], "{mode}");
    }
}
