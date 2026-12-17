//! Page positions of an arranged vertical glyph ([`VGlyph`]) inside its
//! column: where its advance cell starts, where its pen origin sits, the
//! point a rotated glyph turns about, and the matrix to apply before the
//! glyph is drawn.

use super::VGlyph;
use crate::tree::{rotate_cw90_about, scale_about};
use shojiku_image::Affine;

impl VGlyph {
    /// Page y of the top of this glyph's advance cell, where the column's
    /// top (`down_base`) is shifted down by [`VGlyph::down`].
    pub fn cell_top(&self, down_base: f64) -> f64 {
        down_base + self.down
    }

    /// Page position of the pen origin the glyph is drawn at:
    /// `(col_left + dx, cell_top + dy)`, in the glyph's draw frame (before
    /// any rotation or scale).
    pub fn pen(&self, col_left: f64, down_base: f64) -> (f64, f64) {
        (col_left + self.dx, self.cell_top(down_base) + self.dy)
    }

    /// The point a rotated glyph turns about: the middle of the column
    /// width (`col_w`) across, and the middle of the advance cell down.
    pub fn rotation_center(&self, col_left: f64, col_w: f64, down_base: f64) -> (f64, f64) {
        (
            col_left + col_w / 2.0,
            self.cell_top(down_base) + self.advance / 2.0,
        )
    }

    /// The matrix to apply before drawing the glyph at [`VGlyph::pen`]:
    /// a rotated glyph turns 90 degrees clockwise about its
    /// [`VGlyph::rotation_center`]; otherwise a glyph whose
    /// [`VGlyph::scale`] is not `1.0` scales about its pen origin; any
    /// other glyph needs no matrix (`None`). A rotated glyph is checked
    /// first, so its `scale` is not applied.
    pub fn draw_affine(&self, col_left: f64, col_w: f64, down_base: f64) -> Option<Affine> {
        if self.rotated {
            let (cx, cy) = self.rotation_center(col_left, col_w, down_base);
            Some(rotate_cw90_about(cx, cy))
        } else if self.scale != 1.0 {
            let (px, py) = self.pen(col_left, down_base);
            Some(scale_about(self.scale, px, py))
        } else {
            None
        }
    }
}

#[cfg(test)]
mod tests;
