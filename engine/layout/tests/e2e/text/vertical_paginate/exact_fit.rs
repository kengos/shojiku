//! A vertical block whose columns end exactly at the left edge of its
//! box: a page takes every column that fits, also within the engine's
//! 0.01pt overflow slack. A 12pt column at 1.6 is 19.2pt wide.

use crate::common::*;

/// The columns, page by page, of seven one-letter columns in a box `w`pt
/// wide.
fn columns(w: f64) -> Vec<Vec<String>> {
    let (doc, diags) = run(
        &format!(
            r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 300, h: 300 }}
    items:
      - type: text
        text: "a\nb\nc\nd\ne\nf\ng"
        box: {{ w: {w}, h: 100 }}
        style: {{ fontSize: 12, lineHeight: 1.6, writingMode: vertical_rl }}
"#
        ),
        json!({}),
    );
    assert!(diags.items.is_empty(), "{w}: {diags:?}");
    doc.pages
        .iter()
        .map(|p| text_blocks(p).iter().flat_map(|b| line_texts(b)).collect())
        .collect()
}

#[test]
fn a_page_takes_the_columns_that_exactly_fill_the_box() {
    for w in [57.6, 57.595] {
        assert_eq!(
            columns(w),
            [vec!["a", "b", "c"], vec!["d", "e", "f"], vec!["g"]],
            "{w}"
        );
    }
    assert_eq!(
        columns(57.58),
        [vec!["a", "b"], vec!["c", "d"], vec!["e", "f"], vec!["g"]]
    );
}
