//! Where a horizontal text run's glyphs sit vertically on the page: the
//! text placement in the content stream is at the run's baseline.

use super::invisible::{content_streams, find};
use super::*;

#[test]
fn a_horizontal_run_is_placed_at_its_baseline_in_the_content_stream() {
    let bytes = render_template(
        r##"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: text
        box: { x: 50, y: 100, w: 400, h: 40 }
        text: "Quantity"
        style: { fontSize: 20 }
"##,
        json!({}),
    );
    let streams = content_streams(&bytes);
    // The page is flipped to top-down coordinates by `1 0 0 -1 0 841.89 cm`,
    // so the Tm y operand is the baseline measured from the page top: the
    // box y (100) plus the primary font's ascent at 20pt (17.59766), which
    // is a plain block's `baseline_offset`.
    assert!(
        streams
            .iter()
            .any(|s| find(s, b"1 0 0 -1 50 117.59766 Tm").is_some()),
        "no text matrix at the baseline: {:?}",
        streams
            .iter()
            .map(|s| String::from_utf8_lossy(s).into_owned())
            .collect::<Vec<_>>()
    );
}
