//! Hostile / boundary guards for vertical rich `spans` (the security
//! cases the coverage bar mandates): degenerate style values must degrade
//! to diagnostics, never panic or hang, the column-overflow warning must not
//! fire at the exact-fit boundary, and a flow block no page can hold a column
//! of is placed whole.

use crate::common::*;

/// A one-span vertical block with the given box, font size, and style tail.
fn tmpl(text: &str, box_kv: &str, size: &str, style_extra: &str) -> String {
    format!(
        r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 400, h: 400 }}
    items:
      - type: text
        box: {{ {box_kv} }}
        style: {{ fontFamily: biz-ud-gothic, fontSize: {size}, lineHeight: 1.0, writingMode: vertical_rl{style_extra} }}
        spans:
          - text: "{text}"
"#
    )
}

#[test]
fn a_hostile_huge_font_size_degrades_without_panicking() {
    // `sane_font_size` caps at 1000pt, so 1e300 never reaches the column
    // math: it warns and falls back to the 10pt default, and the block
    // then fits the box with no overflow.
    let (doc, diags) = run(&tmpl("あいう", "w: 200, h: 100", "1e300", ""), json!({}));
    assert_eq!(doc.pages.len(), 1);
    assert!(
        diags.iter().any(|d| d.code == "font_size_out_of_range"),
        "{diags:?}"
    );
    assert!(!diags.iter().any(|d| d.code == "vertical_text_overflow"));
}

#[test]
fn the_largest_admitted_font_size_still_reaches_the_column_math() {
    // The boundary the cap creates: 1000pt passes clean, the column goes
    // far wider than the 200pt box, and the overflow check must warn
    // (∞-safe f64 math) rather than panic.
    let (doc, diags) = run(&tmpl("あいう", "w: 200, h: 100", "1000", ""), json!({}));
    assert_eq!(doc.pages.len(), 1);
    assert!(diags.iter().any(|d| d.code == "vertical_text_overflow"));
}

#[test]
fn a_negative_letter_spacing_never_panics() {
    // −1000pt (the admitted magnitude cap) dwarfs every 10pt advance, so
    // extents go negative; the block must still build — alignment slack
    // is clamped ≥ 0 and nothing panics.
    let (doc, diags) = run(
        &tmpl(
            "あいうえお",
            "w: 200, h: 100",
            "10",
            ", letterSpacing: -1000",
        ),
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.lines.len(), 1, "everything collapses into one column");
    assert!(block.lines[0].y >= 0.0, "alignment slack stays clamped");
}

#[test]
fn columns_exactly_filling_the_box_do_not_warn() {
    // Twelve 10pt cells in a 100pt-tall box → two 10pt columns; a 20pt
    // box width holds them EXACTLY. The boundary must not warn
    // `vertical_text_overflow` (the +1 side is pinned in the parent module).
    let (_doc, diags) = run(
        &tmpl("あいうえおかきくけこさし", "w: 20, h: 100", "10", ""),
        json!({}),
    );
    assert!(
        diags.iter().all(|d| d.code != "vertical_text_overflow"),
        "spurious overflow at the exact-fit boundary"
    );
}

#[test]
fn shrink_on_a_vertical_rich_flow_block_warns_unsupported_and_paginates_without_the_overflow_warning()
 {
    // In a direct flow region a column overflow is paginated at column
    // boundaries, so the policy `shrink` (not modelled for spans) warns
    // `span_overflow_unsupported` and the separate `vertical_text_overflow`
    // warning is left out.
    let (_doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 400, h: 400 }
    items:
      - type: text
        box: { w: 25, h: 30 }
        style: { fontFamily: biz-ud-gothic, fontSize: 10, lineHeight: 1.0, writingMode: vertical_rl, textOverflow: shrink }
        spans:
          - text: "あいうえおかきくけこ"
"#,
        json!({}),
    );
    let count = |code: &str| diags.iter().filter(|d| d.code == code).count();
    assert_eq!(count("span_overflow_unsupported"), 1, "{diags:?}");
    assert_eq!(count("vertical_text_overflow"), 0, "{diags:?}");
}

#[test]
fn a_rich_column_too_wide_for_the_box_warns_instead_of_paginating_under_every_unclipped_policy() {
    // A 5pt box cannot hold one 10pt column, so no page can take over:
    // the three columns stay on one page, as for a plain vertical block.
    for (policy, unsupported) in [("visible", 0), ("shrink", 1), ("ellipsis", 1)] {
        let (doc, diags) = run(
            &tmpl(
                "あいうえおかきくけ",
                "w: 5, h: 30",
                "10",
                &format!(", textOverflow: {policy}"),
            ),
            json!({}),
        );
        let count = |code: &str| diags.iter().filter(|d| d.code == code).count();
        assert_eq!(doc.pages.len(), 1, "{policy}");
        assert_eq!(text_blocks(&doc.pages[0])[0].lines.len(), 3, "{policy}");
        assert_eq!(count("vertical_text_overflow"), 1, "{policy}: {diags:?}");
        assert_eq!(count("span_overflow_unsupported"), unsupported, "{policy}");
    }
}

/// The unclipped policies, each with the `span_overflow_unsupported` count
/// it adds on a `spans` block that overflows.
const UNCLIPPED: [(&str, usize); 3] = [("visible", 0), ("shrink", 1), ("ellipsis", 1)];

/// Runs a flow `spans` block of `text` in a 30pt-tall box (three 10pt cells
/// per column) under `policy`; returns the page count and the counts of
/// `vertical_text_overflow` and `span_overflow_unsupported`.
fn flow_counts(text: &str, box_kv: &str, policy: &str) -> (usize, usize, usize) {
    let (doc, diags) = run(
        &tmpl(text, box_kv, "10", &format!(", textOverflow: {policy}")),
        json!({}),
    );
    let count = |code: &str| diags.iter().filter(|d| d.code == code).count();
    (
        doc.pages.len(),
        count("vertical_text_overflow"),
        count("span_overflow_unsupported"),
    )
}

#[test]
fn a_single_rich_column_wider_than_the_box_warns_once() {
    for (policy, unsupported) in UNCLIPPED {
        assert_eq!(
            flow_counts("あいう", "w: 5, h: 30", policy),
            (1, 1, unsupported),
            "{policy}"
        );
    }
}

#[test]
fn a_rich_column_counts_as_fitting_up_to_the_slack() {
    // One 10pt column against the content width: exactly equal and 0.005pt
    // short both hold it, so three columns take three pages; 0.02pt short
    // does not, so the block stays on one page and warns.
    for (policy, unsupported) in UNCLIPPED {
        for w in ["w: 10, h: 30", "w: 9.995, h: 30"] {
            assert_eq!(
                flow_counts("あいうえおかきくけ", w, policy),
                (3, 0, unsupported),
                "{policy} {w}"
            );
            // A single fitting column overflows nothing at all.
            assert_eq!(flow_counts("あいう", w, policy), (1, 0, 0), "{policy} {w}");
        }
        assert_eq!(
            flow_counts("あいうえおかきくけ", "w: 9.98, h: 30", policy),
            (1, 1, unsupported),
            "{policy}"
        );
    }
}

#[test]
fn a_padded_rich_block_decides_on_its_content_width() {
    // The 20pt border box would hold a 10pt column; its 8pt content box
    // (6pt padding a side) does not.
    for (policy, unsupported) in UNCLIPPED {
        assert_eq!(
            flow_counts("あいうえおかきくけ", "w: 20, h: 42, padding: 6", policy),
            (1, 1, unsupported),
            "{policy}"
        );
    }
}

#[test]
fn an_unpaginated_rich_block_extends_its_columns_left_of_the_box() {
    // Columns step left from the box's right edge (x 5) one 10pt width at a
    // time, so all three reach past its left edge (x 0).
    for (policy, _) in UNCLIPPED {
        let (doc, _diags) = run(
            &tmpl(
                "あいうえおかきくけ",
                "w: 5, h: 30",
                "10",
                &format!(", textOverflow: {policy}"),
            ),
            json!({}),
        );
        let columns: Vec<(&str, f64)> = text_blocks(&doc.pages[0])[0]
            .lines
            .iter()
            .map(|l| (l.text.as_str(), l.x))
            .collect();
        assert_eq!(
            columns,
            [("あいう", -5.0), ("えおか", -15.0), ("きくけ", -25.0)],
            "{policy}"
        );
    }
}
