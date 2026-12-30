//! Unit tests for the flow region's height and the height left below
//! the cursor.

use super::*;
use shojiku_core::FontRel;

fn layouter(region_top: f64, region_bottom: f64) -> FlowLayouter {
    let region = Basis {
        x: 0.0,
        w: 200.0,
        h: Some(region_bottom - region_top),
        font: FontRel::default(),
        pct_w: None,
        fill_h: None,
    };
    FlowLayouter::new(&region, region_top, region_bottom, 500)
}

#[test]
fn region_h_is_the_distance_from_the_region_top_to_the_region_bottom() {
    assert_eq!(layouter(30.0, 130.0).region_h(), 100.0);
}

#[test]
fn remaining_is_the_distance_from_the_cursor_to_the_region_bottom() {
    let mut flow = layouter(30.0, 130.0);
    assert_eq!(flow.remaining(), 100.0);
    flow.cursor = 80.0;
    assert_eq!(flow.remaining(), 50.0);
    assert_eq!(flow.region_h(), 100.0);
}
