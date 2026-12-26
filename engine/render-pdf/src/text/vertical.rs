//! Vertical text drawing for the PDF backend. Each [`TextLine`] is
//! a column; `arrange_vertical` (the shared layout home) decides every
//! glyph's substitution, cell, and cell-relative draw position, so drawing
//! reproduces exactly what layout measured. The runs come from
//! `TextBlock::column_runs` (a plain column is one implicit run, a rich
//! column one run per span, each at its own down-offset). This backend
//! draws each glyph at `VGlyph::pen`, under `VGlyph::draw_affine` when
//! layout gives a matrix.

use super::{Embedded, build_chain, em_advance};
use crate::RenderError;
use crate::draw::{rect_path, solid_fill};
use crate::paint::affine_transform;
use krilla::geom::Point;
use krilla::surface::Surface;
use krilla::text::{Font, GlyphId, KrillaGlyph};
use shojiku_layout::{FontFace, RunOptions, TextBlock, TextOrientation, VGlyph, arrange_vertical};

/// One column's draw inputs: the font chain, its measurement style, the
/// column left / width, and the page-y the column's first cell sits at.
struct Column<'a> {
    chain: Vec<&'a (&'a FontFace, Font)>,
    size: f64,
    /// The shaping options layout measured with (`RunView::options`), so
    /// drawing matches the reserved extents.
    opts: RunOptions,
    col_left: f64,
    col_w: f64,
    down_base: f64,
    orient: TextOrientation,
}

/// Draws a vertical block column by column: each run of
/// `TextBlock::column_runs` (the implicit run of a plain column, or each
/// span run of a rich column) is one `Column` in its own font, size, and
/// fill and no stroke, followed by its decoration side bands.
pub(crate) fn draw_text_vertical(
    surface: &mut Surface,
    block: &TextBlock,
    orient: TextOrientation,
    embedded: &Embedded,
) -> Result<(), RenderError> {
    for line in &block.lines {
        for run in block.column_runs(line) {
            let chain = build_chain(run.font_id, run.fallback_ids, embedded)?;
            surface.set_fill(Some(solid_fill(run.color, block.opacity)));
            // The surface keeps the stroke of what was drawn before.
            surface.set_stroke(None);
            let col = Column {
                chain,
                size: run.font_size,
                opts: run.options(),
                col_left: run.x,
                col_w: block.line_height,
                down_base: run.y,
                orient,
            };
            draw_column(surface, &col, run.text);
            // `textDecoration` as side bands: one filled rect per
            // decoration at the layout-resolved x offset, running the run's
            // down-extent.
            for d in run.decorations {
                let b = block.band(&run, d);
                if let Some(path) = rect_path(b.x, b.y, b.w, b.h) {
                    surface.draw_path(&path);
                }
            }
        }
    }
    Ok(())
}

/// Arranges `text` down `col` and draws each glyph at its cell.
fn draw_column(surface: &mut Surface, col: &Column, text: &str) {
    let faces: Vec<&FontFace> = col.chain.iter().map(|(f, _)| *f).collect();
    let glyphs = arrange_vertical(&faces, text, col.size, col.orient, col.opts, col.col_w);
    for g in &glyphs {
        let (_, font) = col.chain[g.face_index];
        draw_glyph(surface, col, text, g, font.clone());
    }
}

/// Draws one arranged glyph at its pen position (`VGlyph::pen`). A glyph
/// that `VGlyph::draw_affine` gives a matrix for (a rotated cell, or a
/// combined glyph compressed to its cell) is drawn under that matrix.
fn draw_glyph(surface: &mut Surface, col: &Column, text: &str, g: &VGlyph, font: Font) {
    let size = col.size;
    let kg = KrillaGlyph::new(
        GlyphId::new(g.glyph_id),
        em_advance(g.advance, size) as f32,
        0.0,
        0.0,
        0.0,
        g.source.clone(),
        None,
    );
    let (px, py) = g.pen(col.col_left, col.down_base);
    let matrix = g.draw_affine(col.col_left, col.col_w, col.down_base);
    if let Some(m) = &matrix {
        surface.push_transform(&affine_transform(m));
    }
    surface.draw_glyphs(
        Point::from_xy(px as f32, py as f32),
        std::slice::from_ref(&kg),
        font,
        text,
        size as f32,
        false,
    );
    if matrix.is_some() {
        surface.pop();
    }
}
