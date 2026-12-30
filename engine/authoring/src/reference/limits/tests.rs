//! The table over a small page, and the committed page against the rows.

use super::*;
use crate::reference::tables::CLOSE;

/// A page with the table's markers and nothing between them.
fn empty() -> String {
    format!("Before.\n<!-- rf:table:start limits#settable (a note) -->\n{CLOSE}\nAfter.\n")
}

#[test]
fn the_table_has_a_row_for_each_limit_between_its_markers() {
    let page = page(&empty()).expect("the markers are there");
    let lines: Vec<&str> = page.lines().collect();
    assert_eq!(
        lines[..5],
        [
            "Before.",
            "<!-- rf:table:start limits#settable (a note) -->",
            "| Key | Default | Largest value | What it limits |",
            "| --- | --- | --- | --- |",
            "| `maxTemplateBytes` | 16,777,216 | 4,294,967,295 | The largest template, in bytes. \
             Its text with aliases expanded may be as many bytes. |",
        ]
    );
    assert_eq!(
        lines[lines.len() - 3..],
        [
            "| `maxPreviewPixels` | 64,000,000 | 536,870,911 | The most pixels one page of a \
             preview may have: its width times its height, each the page size in points times \
             the scale, rounded up. |",
            CLOSE,
            "After.",
        ]
    );
    assert_eq!(lines.len(), 6 + 18);
}

/// A `|` in a description would be a column of its own.
#[test]
fn every_row_has_four_cells() {
    for line in table().lines() {
        assert_eq!(line.matches('|').count(), 5, "{line}");
    }
}

#[test]
fn a_page_without_the_markers_is_refused() {
    let refused = page("# Limits\n").expect_err("no markers");
    assert!(refused.to_string().contains("limits#settable"), "{refused}");
}

#[test]
fn a_number_has_a_comma_between_each_three_digits() {
    for (number, text) in [
        (1, "1"),
        (120, "120"),
        (1_000, "1,000"),
        (16_777_216, "16,777,216"),
        (178_956_970, "178,956,970"),
    ] {
        assert_eq!(grouped(number), text);
    }
}

/// `make reference:generate` writes exactly this.
#[test]
fn the_committed_page_is_what_the_generator_would_write() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/engine/limits.md");
    let text = std::fs::read_to_string(path).expect("limits.md");
    assert_eq!(page(&text).expect("the markers are there"), text);
}
