//! Hostile / boundary guards for vertical rich `spans` (the security
//! cases the coverage bar mandates): degenerate style values must degrade
//! to diagnostics, never panic or hang, and the column-overflow warning
//! must not fire at the exact-fit boundary.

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
