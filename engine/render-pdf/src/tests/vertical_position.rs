//! Where the glyphs of a vertical rich column sit on the page: the `Tm` and
//! `cm` operands in the content stream for an upright glyph and a rotated
//! Latin glyph of the second run, whose offset down the column is greater than 0.

use super::invisible::{content_streams, find};
use super::*;

#[test]
fn the_glyphs_of_a_second_vertical_run_are_placed_in_the_content_stream() {
    let bytes = render_template(
        r#"
page: { size: { w: 200, h: 260 }, margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: text
        box: { x: 0, y: 0, w: 200, h: 260 }
        style: { fontSize: 24, lineHeight: 1.5, writingMode: vertical_rl }
        spans:
          - { text: "吾輩は" }
          - { text: "猫A" }
"#,
        json!({}),
    );
    let streams = content_streams(&bytes);
    // The page is flipped to top-down coordinates by `1 0 0 -1 0 260 cm`.
    // 猫 is upright, so only its Tm is set: x 170 is the column's left edge
    // plus the glyph's offset, y 92.64844 is below the three glyphs of the
    // first run. A is rotated 90 degrees clockwise about its cell, so the
    // glyph sits under that `cm`.
    for expected in [
        "1 0 0 -1 170 92.64844 Tm",
        "0 -1 -1 0 286.64844 337.35156 cm",
        "1 0 0 -1 172.88281 113.765625 Tm",
    ] {
        assert!(
            streams
                .iter()
                .any(|s| find(s, expected.as_bytes()).is_some()),
            "missing `{expected}` in: {:?}",
            streams
                .iter()
                .map(|s| String::from_utf8_lossy(s).into_owned())
                .collect::<Vec<_>>()
        );
    }
}
