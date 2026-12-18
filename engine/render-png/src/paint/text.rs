//! Text drawing for the PNG backend: glyph outlines filled per run.
//! Layout decided every run's font/color/decoration
//! (`TextBlock::line_runs` — plain lines yield one implicit run,
//! rich lines their spans); `FontFace` decides glyph ids and positions.

mod vertical;

use crate::RenderPngError;
use shojiku_layout::{FontFace, FontStore, RunView, TextBlock, italic_skew, shape_run};
use tiny_skia::{FillRule, Mask, Pixmap, Stroke};

use super::{Painter, affine_transform, build_path, rect_path, solid_paint};

impl Painter<'_> {
    /// Draws one text block run by run: all runs of a line sit on the
    /// block's baseline (layout-computed for rich blocks, the primary
    /// ascent for plain ones). A vertical block takes the column
    /// path.
    pub(crate) fn draw_text(
        &mut self,
        pixmap: &mut Pixmap,
        block: &TextBlock,
        mask: Option<&Mask>,
    ) -> Result<(), RenderPngError> {
        if let Some(orient) = block.vertical {
            return self.draw_text_vertical(pixmap, block, orient, mask);
        }
        let primary = self
            .fonts
            .get(&block.font_id)
            .ok_or_else(|| RenderPngError::UnknownFont(block.font_id.clone()))?;
        let base = block.baseline_offset(primary.ascent(block.font_size));
        for line in &block.lines {
            for run in block.line_runs(line) {
                if run.text.is_empty() {
                    continue;
                }
                self.draw_run(pixmap, block, &run, base, mask)?;
            }
        }
        Ok(())
    }

    /// Draws one run of `block` at `run.y + base` (the baseline):
    /// fallback-chain glyph outlines filled (and stroked for synthetic
    /// bold), then the run's decoration rects in the same paint.
    fn draw_run(
        &mut self,
        pixmap: &mut Pixmap,
        block: &TextBlock,
        run: &RunView<'_>,
        base: f64,
        mask: Option<&Mask>,
    ) -> Result<(), RenderPngError> {
        // `self.fonts` is a `&`-reference, so the chain's faces outlive
        // `&mut self` (the glyph cache below borrows `self` mutably).
        let chain = build_chain(self.fonts, run.font_id, run.fallback_ids)?;
        let faces: Vec<&FontFace> = chain.iter().map(|(f, _)| *f).collect();
        let baseline_y = run.y + base;
        let paint = solid_paint(run.color, block.opacity);
        // Synthetic bold: stroke each filled outline in the text color
        // with the layout-owned width; advances unchanged (matches PDF).
        let bold_stroke = run.synthetic_bold.then(|| Stroke {
            width: run.synthetic_bold_stroke_width() as f32,
            ..Stroke::default()
        });
        // Synthetic italic: skew the run about its baseline (in pt,
        // before the px scale) by the layout-owned factor.
        let transform = if run.synthetic_italic {
            self.transform
                .pre_concat(affine_transform(&italic_skew(baseline_y)))
        } else {
            self.transform
        };
        // FontFace decides glyph ids and positions (the render
        // contract); this only fills their outlines, picking the face
        // the chain resolved per glyph. `RunView::options` carries trim +
        // line_start exactly as layout measured — never rebuild them here.
        for glyph in shape_run(&faces, run.text, run.font_size, run.options()) {
            let (gface, gid) = chain[glyph.face_index];
            // No outline (spaces, .notdef) or nothing drawable: skip.
            let Some(path) = self
                .glyph_outline(gface, gid, glyph.glyph_id, run.font_size)
                .and_then(|cmds| {
                    // Pen origin plus the shaper's positioning offset (0 for
                    // kerning/ligatures; non-zero only for GPOS marks).
                    build_path(
                        &cmds,
                        run.x + glyph.x + glyph.x_offset,
                        baseline_y + glyph.y_offset,
                    )
                })
            else {
                continue;
            };
            pixmap.fill_path(&path, &paint, FillRule::Winding, transform, mask);
            if let Some(stroke) = &bold_stroke {
                pixmap.stroke_path(&path, &paint, stroke, transform, mask);
            }
        }
        // `textDecoration` on a span run: one filled rect per line (underline,
        // line-through, or both) per run in its paint,
        // drawn unskewed even under synthetic italic (matches the PDF
        // backend). `TextBlock::band` gives each rect.
        for d in run.decorations {
            let b = block.band(run, d);
            if let Some(path) = rect_path(b.x, b.y, b.w, b.h) {
                pixmap.fill_path(&path, &paint, FillRule::Winding, self.transform, mask);
            }
        }
        Ok(())
    }
}

/// The face chain `[primary, …present fallbacks]` with each face's id (for
/// the glyph cache), resolved from the `FontStore` (a `&`-reference that
/// outlives the `&mut self` draw calls); an unknown primary is a render
/// error.
fn build_chain<'f>(
    fonts: &'f FontStore,
    font_id: &'f str,
    fallback_ids: &'f [String],
) -> Result<Vec<(&'f FontFace, &'f str)>, RenderPngError> {
    let primary = fonts
        .get(font_id)
        .ok_or_else(|| RenderPngError::UnknownFont(font_id.to_string()))?;
    let mut chain = vec![(primary, font_id)];
    for id in fallback_ids {
        if let Some(f) = fonts.get(id) {
            chain.push((f, id.as_str()));
        }
    }
    Ok(chain)
}
