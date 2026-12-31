//! The layout limits through `prepare`: `maxPages` and `maxListEntries`,
//! lowered and raised. A document of exactly the limit passes; one over it
//! is refused (pages) or cut with an overflow line and no diagnostic (list
//! entries), under the value in effect; and two documents prepared in one
//! thread do not affect each other.

use super::*;
use crate::prepare::Prepared;
use crate::test_support::{run_under, wire};
use serde_json::json;
use shojiku_diagnostics::Diagnostics;
use shojiku_layout::LayoutItem;

/// A body of `count` text items, one to a page.
fn pages(count: usize) -> String {
    let items = "      - { type: text, text: x, box: { h: 25 } }\n".repeat(count);
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 400, h: 30 }}\n    items:\n{items}"
    )
}

fn prepare_pages(count: usize, limits: &Limits) -> Result<Prepared, Diagnostics> {
    run_under(&pages(count), "{}", limits)
}

fn max_pages(limit: u64) -> Limits {
    Limits::from_pairs([("maxPages", limit)]).expect("limits")
}

/// The document has `count` pages and nothing to report.
fn assert_pages(prepared: Result<Prepared, Diagnostics>, count: usize) {
    let prepared = prepared.expect("prepare");
    assert_eq!(prepared.document.pages.len(), count);
    assert_eq!(wire(&prepared.diagnostics), json!([]));
}

/// The document is refused, and this is all that is reported.
fn assert_refused(prepared: Result<Prepared, Diagnostics>, expected: Value) {
    let refused = prepared.expect_err("one page over the limit");
    assert_eq!(wire(&refused), expected);
}

#[test]
fn a_document_of_exactly_the_page_limit_passes_and_one_page_more_is_refused() {
    assert_pages(prepare_pages(2, &max_pages(2)), 2);
    assert_refused(
        prepare_pages(3, &max_pages(2)),
        json!([{
            "severity": "error",
            "code": "page_overflow",
            "category": "limits",
            "message": "layout exceeded 2 pages; output truncated",
            "path": "sections.body.items[2]",
            "args": { "max": 2.0, "setting": "maxPages" },
        }]),
    );
}

#[test]
fn a_raised_page_limit_passes_a_document_the_default_refuses() {
    assert_pages(prepare_pages(500, &Limits::default()), 500);
    assert_refused(
        prepare_pages(501, &Limits::default()),
        json!([{
            "severity": "error",
            "code": "page_overflow",
            "category": "limits",
            "message": "layout exceeded 500 pages; output truncated",
            "path": "sections.body.items[500]",
            "args": { "max": 500.0, "setting": "maxPages" },
        }]),
    );
    assert_pages(prepare_pages(501, &max_pages(501)), 501);
    assert_refused(
        prepare_pages(502, &max_pages(501)),
        json!([{
            "severity": "error",
            "code": "page_overflow",
            "category": "limits",
            "message": "layout exceeded 501 pages; output truncated",
            "path": "sections.body.items[501]",
            "args": { "max": 501.0, "setting": "maxPages" },
        }]),
    );
}

#[test]
fn a_document_does_not_keep_the_page_limit_of_the_one_before() {
    let two = max_pages(2);
    assert!(prepare_pages(3, &two).is_err());
    assert_pages(prepare_pages(3, &Limits::default()), 3);
    assert!(prepare_pages(3, &two).is_err());
    assert_pages(prepare_pages(3, &max_pages(3)), 3);
}

/// The lines of a list of `count` entries. Preparing it reports nothing.
fn list_lines(count: usize, limits: &Limits) -> Vec<String> {
    let template = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    \
         box: { x: 0, y: 0, w: 200, h: 20000 }\n    items:\n      - type: list\n        \
         data: { key: rows }\n        style: { fontSize: 10, lineHeight: 1.0 }\n";
    let rows: Vec<String> = (1..=count).map(|n| format!("e{n}")).collect();
    let params = json!({ "rows": rows }).to_string();
    let prepared = run_under(template, &params, limits).expect("prepare");
    assert_eq!(wire(&prepared.diagnostics), json!([]));
    let items = prepared.document.pages[0].items.iter();
    let lines = items.filter_map(|item| match item {
        LayoutItem::Text(block) => Some(block.lines.iter().map(|line| line.text.clone())),
        _ => None,
    });
    lines.flatten().collect()
}

fn max_list_entries(limit: u64) -> Limits {
    Limits::from_pairs([("maxListEntries", limit)]).expect("limits")
}

#[test]
fn a_list_of_exactly_the_limit_is_whole_and_one_entry_more_is_counted() {
    assert_eq!(list_lines(2, &max_list_entries(2)), ["e1", "e2"]);
    assert_eq!(list_lines(3, &max_list_entries(2)), ["e1", "e2", "+1"]);
}

#[test]
fn a_raised_limit_draws_the_entries_the_default_counts() {
    let default = list_lines(1_001, &Limits::default());
    assert_eq!(default.len(), 1_001);
    assert_eq!(default[999..], ["e1000", "+1"]);
    let at = list_lines(1_001, &max_list_entries(1_001));
    assert_eq!(at.len(), 1_001);
    assert_eq!(at[999..], ["e1000", "e1001"]);
    let over = list_lines(1_002, &max_list_entries(1_001));
    assert_eq!(over.len(), 1_002);
    assert_eq!(over[1_000..], ["e1001", "+1"]);
}

#[test]
fn a_list_does_not_keep_the_limit_of_the_document_before() {
    assert_eq!(list_lines(3, &max_list_entries(1)), ["e1", "+2"]);
    assert_eq!(list_lines(3, &Limits::default()), ["e1", "e2", "e3"]);
    assert_eq!(list_lines(3, &max_list_entries(2)), ["e1", "e2", "+1"]);
}
