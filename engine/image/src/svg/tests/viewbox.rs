//! Tests for `SvgTree::viewbox_to_box`: the matrix that maps a parsed
//! viewBox onto the box an SVG image is drawn into.

use super::parse;

#[test]
fn viewbox_to_box_scales_each_axis_by_box_over_viewbox_and_translates_to_the_box_origin() {
    let tree = parse(r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 40"/>"#);
    assert_eq!(
        tree.viewbox_to_box(5.0, 7.0, 100.0, 60.0),
        [5.0, 0.0, 0.0, 1.5, 5.0, 7.0]
    );
}
