//! Vertical text drawing for the PNG backend: one column per
//! [`TextLine`], each glyph placed by the shared `arrange_vertical` home so
//! drawing matches what layout measured. The runs come from
//! `TextBlock::column_runs` (a plain column is one implicit run, a rich
//! column one run per span, each at its own down-offset). Each glyph is
//! drawn at `VGlyph::pen`, under `VGlyph::draw_affine` when layout gives a
//! matrix. Mirrors the PDF backend's placement exactly.

use shojiku_layout::{FontFace, RunOptions, TextBlock, TextOrientation, VGlyph, arrange_vertical};
use tiny_skia::{FillRule, Mask, Paint, Pixmap};

use super::super::{Painter, affine_transform, build_path, rect_path, solid_paint};
use super::build_chain;
use crate::RenderPngError;

/// One column's draw inputs: the face chain (with ids for the glyph cache),
/// its measurement style, the column left / width, and the page-y the
/// column's first cell sits at.
struct Column<'a> {
    chain: Vec<(&'a FontFace, &'a str)>,
    size: f64,
    /// The shaping options layout measured with (`RunView::options`), so
    /// drawing matches the reserved extents.
    opts: RunOptions,
    col_left: f64,
    col_w: f64,
    down_base: f64,
    orient: TextOrientation,
}

impl Painter<'_> {
    /// Draws a vertical block column by column: each run of
    /// `TextBlock::column_runs` is one `Column` in its own font, size, and
    /// paint, followed by its decoration side bands.
    pub(super) fn draw_text_vertical(
        &mut self,
        pixmap: &mut Pixmap,
        block: &TextBlock,
        orient: TextOrientation,
        mask: Option<&Mask>,
    ) -> Result<(), RenderPngError> {
        for line in &block.lines {
            for run in block.column_runs(line) {
                let chain = build_chain(self.fonts, run.font_id, run.fallback_ids)?;
                let mut paint = solid_paint(run.color, block.opacity);
                let col = Column {
                    chain,
                    size: run.font_size,
                    opts: run.options(),
                    col_left: run.x,
                    col_w: block.line_height,
                    down_base: run.y,
                    orient,
                };
                self.draw_column(pixmap, &col, run.text, &mut paint, mask);
                // `textDecoration` as side bands: one filled rect per
                // decoration at the layout-resolved x offset, running the
                // run's down-extent (mirrors the PDF backend).
                for d in run.decorations {
                    let b = block.band(&run, d);
                    if let Some(path) = rect_path(b.x, b.y, b.w, b.h) {
                        pixmap.fill_path(&path, &paint, FillRule::Winding, self.transform, mask);
                    }
                }
            }
        }
        Ok(())
    }

    /// Arranges `text` down `col` and fills each glyph's outline.
    fn draw_column(
        &mut self,
        pixmap: &mut Pixmap,
        col: &Column,
        text: &str,
        paint: &mut Paint,
        mask: Option<&Mask>,
    ) {
        let faces: Vec<&FontFace> = col.chain.iter().map(|(f, _)| *f).collect();
        let glyphs = arrange_vertical(&faces, text, col.size, col.orient, col.opts, col.col_w);
        for g in &glyphs {
            let face = col.chain[g.face_index];
            self.draw_vglyph(pixmap, col, g, face, paint, mask);
        }
    }

    /// Fills one arranged glyph's outline at its pen position
    /// (`VGlyph::pen`). A glyph that `VGlyph::draw_affine` gives a matrix
    /// for (a rotated cell, or a combined glyph compressed to its cell) is
    /// filled under that matrix, mirroring the PDF backend exactly.
    fn draw_vglyph(
        &mut self,
        pixmap: &mut Pixmap,
        col: &Column,
        g: &VGlyph,
        face: (&FontFace, &str),
        paint: &Paint,
        mask: Option<&Mask>,
    ) {
        let (gface, gid) = face;
        let Some(cmds) = self.glyph_outline(gface, gid, g.glyph_id, col.size) else {
            return;
        };
        let (px, py) = g.pen(col.col_left, col.down_base);
        let path = build_path(&cmds, px, py);
        let transform = match g.draw_affine(col.col_left, col.col_w, col.down_base) {
            Some(m) => self.transform.pre_concat(affine_transform(&m)),
            None => self.transform,
        };
        if let Some(path) = path {
            pixmap.fill_path(&path, paint, FillRule::Winding, transform, mask);
        }
    }
}
