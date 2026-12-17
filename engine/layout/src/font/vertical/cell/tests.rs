//! Tests for the page positions `VGlyph` derives from a column: the cell
//! top, the pen origin, the rotation center, and the draw matrix.

use super::*;

fn glyph(rotated: bool, scale: f64) -> VGlyph {
    VGlyph {
        glyph_id: 7,
        face_index: 0,
        down: 40.0,
        advance: 24.0,
        rotated,
        dx: 1.5,
        dy: 9.0,
        source: 0..1,
        scale,
    }
}

#[test]
fn cell_top_is_the_column_down_base_plus_the_glyph_down_offset() {
    assert_eq!(glyph(false, 1.0).cell_top(200.0), 240.0);
}

#[test]
fn pen_is_the_column_left_plus_dx_and_the_cell_top_plus_dy() {
    assert_eq!(glyph(false, 1.0).pen(100.0, 200.0), (101.5, 249.0));
}

#[test]
fn rotation_center_is_the_middle_of_the_column_width_and_of_the_cell_advance() {
    assert_eq!(
        glyph(true, 1.0).rotation_center(100.0, 30.0, 200.0),
        (115.0, 252.0)
    );
}

#[test]
fn draw_affine_of_a_rotated_glyph_rotates_about_the_rotation_center() {
    assert_eq!(
        glyph(true, 1.0).draw_affine(100.0, 30.0, 200.0),
        Some([0.0, 1.0, -1.0, 0.0, 367.0, 137.0])
    );
}

#[test]
fn draw_affine_of_a_scaled_glyph_scales_about_the_pen_origin() {
    assert_eq!(
        glyph(false, 0.5).draw_affine(100.0, 30.0, 200.0),
        Some([0.5, 0.0, 0.0, 0.5, 50.75, 124.5])
    );
}

#[test]
fn draw_affine_of_a_rotated_and_scaled_glyph_rotates_and_does_not_scale() {
    assert_eq!(
        glyph(true, 0.5).draw_affine(100.0, 30.0, 200.0),
        Some([0.0, 1.0, -1.0, 0.0, 367.0, 137.0])
    );
}

#[test]
fn draw_affine_of_an_upright_unscaled_glyph_is_none() {
    assert_eq!(glyph(false, 1.0).draw_affine(100.0, 30.0, 200.0), None);
}
