//! The defaults of the image limits, as literal numbers.

use super::*;

#[test]
fn the_defaults_are_these_numbers() {
    let limits = ImageLimits::default();
    assert_eq!(limits.max_bytes(), 8_388_608);
    assert_eq!(limits.max_pixels(), 40_000_000);
    assert_eq!(limits.max_svg_nodes(), 10_000);
    assert_eq!(limits.max_cell_images(), 1_000);
    assert_eq!(MAX_CELL_IMAGE_ASSETS, 1_000);
}
