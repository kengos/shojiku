//! Long flow text whose lines end exactly at the bottom of the region:
//! a page takes every line that fits, also within the engine's 0.01pt
//! overflow slack. A 12pt line at 1.6 is 19.2pt.

use crate::common::*;

/// A text of the lines `L1..Ln` in a `h`pt flow region, after the flow
/// items of `lead`.
fn text(h: f64, lines: usize, lead: &str, box_kv: &str) -> String {
    format!(
        r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 200, h: {h} }}
    items:
{lead}      - type: text
        text: "{}"
        box: {{ {box_kv} }}
        style: {{ fontSize: 12, lineHeight: 1.6 }}
"#,
        super::numbered_lines(lines)
    )
}

/// The lines of text, page by page.
fn pages(doc: &LayoutDocument) -> Vec<Vec<String>> {
    doc.pages
        .iter()
        .map(|p| text_blocks(p).iter().flat_map(|b| line_texts(b)).collect())
        .collect()
}

fn lines(of: &[&[u8]]) -> Vec<Vec<String>> {
    of.iter()
        .map(|p| p.iter().map(|i| format!("L{i}")).collect())
        .collect()
}

#[test]
fn a_page_takes_the_lines_that_exactly_fill_it() {
    // Without padding, and with 5pt of it above and below the lines.
    for (pad, box_kv) in [(0.0, "x: 0"), (10.0, "padding: 5")] {
        for h in [57.6, 57.595] {
            let (doc, diags) = run(&text(h + pad, 6, "", box_kv), json!({}));
            assert!(diags.items.is_empty(), "{h} {box_kv}: {diags:?}");
            assert_eq!(
                pages(&doc),
                lines(&[&[1, 2, 3], &[4, 5, 6]]),
                "{h} {box_kv}"
            );
        }
        let (doc, diags) = run(&text(57.58 + pad, 6, "", box_kv), json!({}));
        assert!(diags.items.is_empty(), "{box_kv}: {diags:?}");
        assert_eq!(pages(&doc), lines(&[&[1, 2], &[3, 4], &[5, 6]]), "{box_kv}");
    }
}

#[test]
fn a_started_page_takes_a_line_that_exactly_fills_the_rest_of_it() {
    // A 38.4pt rect leaves one line of the 57.6pt region.
    let lead = "      - { type: rect, box: { w: 10, h: 38.4 } }\n";
    for h in [57.6, 57.595] {
        let (doc, diags) = run(&text(h, 4, lead, "x: 0"), json!({}));
        assert!(diags.items.is_empty(), "{h}: {diags:?}");
        assert_eq!(pages(&doc), lines(&[&[1], &[2, 3, 4]]), "{h}");
    }
    // 0.02pt short of the line: the text starts on the next page.
    let (doc, diags) = run(&text(57.58, 4, lead, "x: 0"), json!({}));
    assert!(diags.items.is_empty(), "{diags:?}");
    assert_eq!(pages(&doc), lines(&[&[], &[1, 2], &[3, 4]]));
}
