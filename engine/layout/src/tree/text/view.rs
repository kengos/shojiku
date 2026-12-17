//! The uniform run view ([`RunView`]) both renderers draw through, its
//! builders [`TextBlock::line_runs`] (horizontal lines) and
//! [`TextBlock::column_runs`] (vertical columns), and the rectangles a run
//! covers ([`TextBlock::run_box`], [`TextBlock::band`]) — split from the
//! tree types ([`super`]) for the line budget.

use crate::boxes::BoxRect;
use crate::font::RunOptions;
use shojiku_core::{TextCombine, TextSpacingTrim};

use super::{DecorationSpec, TextBlock, TextLine};

impl TextBlock {
    /// The drawable runs of one line — the single home both renderers
    /// iterate so PDF and PNG cannot drift: a rich line yields its
    /// explicit runs; a plain line yields one implicit run built from the
    /// block-level fields.
    pub fn line_runs<'a>(&'a self, line: &'a TextLine) -> Vec<RunView<'a>> {
        if line.runs.is_empty() {
            return vec![RunView {
                text: &line.text,
                span: None,
                x: line.x,
                y: line.y,
                width: line.width,
                font_id: &self.font_id,
                fallback_ids: &self.fallback_ids,
                font_size: self.font_size,
                letter_spacing: self.letter_spacing,
                trim: self.text_spacing_trim,
                line_start: true,
                color: self.color,
                synthetic_bold: self.synthetic_bold,
                synthetic_italic: self.synthetic_italic,
                decorations: &self.decorations,
                link: self.link.as_deref(),
                combine: None,
            }];
        }
        line.runs
            .iter()
            .enumerate()
            .map(|(i, r)| RunView {
                text: &r.text,
                span: Some(r.span),
                x: r.x,
                y: line.y,
                width: r.width,
                font_id: &r.font_id,
                fallback_ids: &r.fallback_ids,
                font_size: r.font_size,
                letter_spacing: r.letter_spacing,
                trim: self.text_spacing_trim,
                line_start: i == 0,
                color: r.color,
                synthetic_bold: r.synthetic_bold,
                synthetic_italic: r.synthetic_italic,
                decorations: &r.decorations,
                link: r.link.as_deref(),
                combine: None,
            })
            .collect()
    }

    /// The drawable runs of one vertical column, built like
    /// [`TextBlock::line_runs`] (a plain line is one implicit run from the
    /// block fields; a rich line yields its explicit runs). Per run: `x`
    /// is the column's left edge ([`TextLine::x`]); `y` is the run's top
    /// (the column top [`TextLine::y`] for the implicit run, plus the
    /// run's down-offset [`super::TextRun::x`] for a rich run); `width` is the
    /// extent down the column; `combine` is the block's (implicit run) or
    /// the run's own tate-chu-yoko. The synthetic bold and italic fields
    /// are filled as in `line_runs`, but the vertical draw path does not
    /// use them.
    pub fn column_runs<'a>(&'a self, line: &'a TextLine) -> Vec<RunView<'a>> {
        if line.runs.is_empty() {
            return vec![RunView {
                combine: self.text_combine,
                ..self.line_runs(line).remove(0)
            }];
        }
        line.runs
            .iter()
            .zip(self.line_runs(line))
            .map(|(r, view)| RunView {
                x: line.x,
                y: line.y + r.x,
                combine: r.combine,
                ..view
            })
            .collect()
    }

    /// The rectangle `run` covers on the page: for a horizontal block, the
    /// run's width by one [`TextBlock::line_height`]; for a vertical block
    /// ([`TextBlock::vertical`] is `Some`), one line height wide by the
    /// run's down-extent.
    pub fn run_box(&self, run: &RunView) -> BoxRect {
        if self.vertical.is_some() {
            BoxRect {
                x: run.x,
                y: run.y,
                w: self.line_height,
                h: run.width,
            }
        } else {
            BoxRect {
                x: run.x,
                y: run.y,
                w: run.width,
                h: self.line_height,
            }
        }
    }

    /// The band of decoration `d` (an underline or a side line) on `run`:
    /// for a horizontal block, [`DecorationSpec::offset`] below the top of
    /// [`TextBlock::run_box`], as wide as the box and `d.thickness` tall;
    /// for a vertical block, `offset` right of the box's left edge, as tall
    /// as the box and `d.thickness` wide.
    pub fn band(&self, run: &RunView, d: &DecorationSpec) -> BoxRect {
        let b = self.run_box(run);
        if self.vertical.is_some() {
            BoxRect {
                x: b.x + d.offset,
                y: b.y,
                w: d.thickness,
                h: b.h,
            }
        } else {
            BoxRect {
                x: b.x,
                y: b.y + d.offset,
                w: b.w,
                h: d.thickness,
            }
        }
    }
}

/// A borrowed, uniform view of one drawable run (see
/// [`TextBlock::line_runs`]). Not serialized — the wire forms are the
/// block-level fields (plain) and [`super::TextRun`] (rich).
pub struct RunView<'a> {
    pub text: &'a str,
    /// Authoring `spans[]` index for rich runs; `None` for the implicit
    /// plain-text run.
    pub span: Option<usize>,
    /// Left edge of the run's rectangle on the page: the run's left edge
    /// (horizontal) or the column's left edge (vertical).
    pub x: f64,
    /// Top edge of the run's rectangle on the page: the line top
    /// ([`TextLine::y`]) for a horizontal run; for a vertical run (see
    /// [`TextBlock::column_runs`]), the column top for the implicit plain
    /// run, and the column top plus the run's down-offset for a rich run.
    pub y: f64,
    pub width: f64,
    pub font_id: &'a str,
    pub fallback_ids: &'a [String],
    pub font_size: f64,
    pub letter_spacing: f64,
    /// Fullwidth-punctuation trimming for this run (always the block's
    /// value — a span cannot override it). Renderers pass it to `shape_run`
    /// so drawing reproduces the advances layout measured.
    pub trim: TextSpacingTrim,
    /// Whether this run begins its line (the `trim_start` line-head trim
    /// applies to it). Derived ONCE, in [`TextBlock::line_runs`] — a plain
    /// line's implicit run always starts it; a rich line's first run does.
    /// Renderers must consume [`RunView::options`] instead of re-deriving
    /// this, so drawing cannot drift from how layout measured.
    pub line_start: bool,
    pub color: (f32, f32, f32),
    pub synthetic_bold: bool,
    pub synthetic_italic: bool,
    pub decorations: &'a [DecorationSpec],
    /// Hyperlink URL for this run: the block's for the implicit plain
    /// run, the run's own for rich runs.
    pub link: Option<&'a str>,
    /// Tate-chu-yoko for this run: `None` for every run of
    /// [`TextBlock::line_runs`] (horizontal runs never combine); the
    /// block's or the run's own for [`TextBlock::column_runs`].
    pub combine: Option<TextCombine>,
}

impl RunView<'_> {
    /// Synthetic-bold stroke width for this run: the run's own font size
    /// times [`TextBlock::SYNTHETIC_BOLD_STROKE_RATIO`] (the ratio the
    /// block-level [`TextBlock::synthetic_bold_stroke_width`] uses), so a
    /// span smaller than the block's font size gets a proportionally
    /// thinner stroke.
    pub fn synthetic_bold_stroke_width(&self) -> f64 {
        self.font_size * TextBlock::SYNTHETIC_BOLD_STROKE_RATIO
    }

    /// The shaping options this run was measured with — the ONE way a
    /// renderer builds its `shape_run` arguments (reserved == drawn).
    pub fn options(&self) -> RunOptions {
        RunOptions {
            letter_spacing: self.letter_spacing,
            trim: self.trim,
            line_start: self.line_start,
            combine: self.combine,
        }
    }
}

#[cfg(test)]
mod tests;
