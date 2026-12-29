//! Ruby (furigana) placement for `char_grid`: each annotated base run
//! gets its reading laid along the run — above it (horizontal) or to its
//! right (vertical, as a real vertical column the renderers shape with
//! GSUB `vert`) — shrunk to fit the run's extent with a 4pt floor.

use crate::fit::exceeds;
use crate::font::{FontFace, RunOptions, run_width, vertical_extent};
use crate::tree::{LayoutItem, TextLine};
use shojiku_core::{RubySegment, TextOrientation};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};
use shojiku_layout_box::centered_start;

use super::cells::CellChar;
use super::sheet::{BlockPaint, text_block, vertical_block};
use super::{Ctx, GridPrep};

/// Readings smaller than this are unreadable in print; the shrink stops
/// here and the run overflows its base extent (warned once per sheet).
const MIN_RUBY_PT: f64 = 4.0;

/// One line-contiguous slice of a base run and the part of the reading it
/// carries.
#[derive(Debug, PartialEq, Eq)]
pub(in crate::engine) struct BaseRun {
    pub line: usize,
    pub first_pos: usize,
    pub cells: usize,
    /// Cells each base char spans (large-writing); `1` = ordinary. A block run
    /// occupies `cells × scale` contiguous grid-cells along the line.
    pub scale: usize,
    pub reading: String,
}

impl BaseRun {
    /// Grid-cells the run occupies along the line (blocks are adjacent in
    /// grid-cell terms), driving the reading's extent.
    fn grid_cells(&self) -> usize {
        self.cells * self.scale
    }
}

impl<'a, 'b> Ctx<'a, 'b> {
    /// Appends this sheet's ruby blocks.
    pub(super) fn push_ruby(
        &mut self,
        items: &mut Vec<LayoutItem>,
        prep: &GridPrep,
        sheet: usize,
        faces: &[&FontFace],
        paint: &BlockPaint,
    ) {
        let geom = &prep.geom;
        let lo = sheet * geom.lines;
        let (origin_x, top) = (prep.rb.content_x(), prep.rb.padding[0]);
        let mut overflowed = false;
        for run in prep.sheet_ruby(sheet) {
            // A large-writing block run spans `cells × scale` grid-cells along
            // the line; the reading rides that full extent.
            let extent = geom.along(run.grid_cells());
            let (cx, cy) = geom.cell_origin(run.line - lo, run.first_pos);
            let text = run.reading.clone();
            if geom.vertical {
                // A vertical reading is a real column beside the run:
                // shaped extents (vert advances), shrunk linearly.
                let mut size = geom.ruby_size;
                let opts = RunOptions::spacing_only(0.0);
                let mut total = vertical_extent(faces, &text, size, TextOrientation::Upright, opts);
                if exceeds(total, extent) && total > 0.0 {
                    size = fit(size, size * extent / total);
                    total = vertical_extent(faces, &text, size, TextOrientation::Upright, opts);
                }
                overflowed |= exceeds(total, extent);
                let line = TextLine {
                    text,
                    x: origin_x + cx + geom.cell + ((geom.line_gap - size) / 2.0).max(0.0),
                    y: centered_start(top + cy, extent, total),
                    width: total,
                    runs: Vec::new(),
                };
                items.push(vertical_block(paint, size, size, None, vec![line]));
            } else {
                let mut size = geom.ruby_size;
                let mut total = run_width(faces, &text, size, RunOptions::spacing_only(0.0));
                if exceeds(total, extent) && total > 0.0 {
                    // Width is linear in size, so one rescale fits
                    // exactly (subject to the readability floor).
                    size = fit(size, size * extent / total);
                    total = run_width(faces, &text, size, RunOptions::spacing_only(0.0));
                }
                overflowed |= exceeds(total, extent);
                let line = TextLine {
                    text,
                    x: centered_start(origin_x + cx, extent, total),
                    y: top + cy - size,
                    width: total,
                    runs: Vec::new(),
                };
                items.push(text_block(paint, size, vec![line]));
            }
        }
        if overflowed {
            self.diags
                .push(Diagnostic::new(Code::RubyOverflow).arg("min", MIN_RUBY_PT));
        }
    }
}

/// Shrink-to-fit with the print floor.
fn fit(preferred: f64, fitted: f64) -> f64 {
    preferred.min(fitted).max(MIN_RUBY_PT)
}

/// The base runs of every segment with a reading, in line order.
pub(super) fn base_runs(cells: &[CellChar], segments: &[RubySegment]) -> Vec<BaseRun> {
    let mut runs = Vec::new();
    for base in cells.chunk_by(|a, b| a.seg == b.seg) {
        if let Some(reading) = &segments[base[0].seg].ruby {
            split_reading(base, reading, &mut runs);
        }
    }
    runs
}

/// Splits one segment's reading over the line-contiguous runs of its cells,
/// proportionally by cell count (a run wrapping two lines of 3+1 cells
/// gets 3/4 then 1/4 of the reading). A run that gets no character of the
/// reading is left out.
fn split_reading(base: &[CellChar], reading: &str, runs: &mut Vec<BaseRun>) {
    let chars: Vec<char> = reading.chars().collect();
    let (mut consumed, mut start) = (0, 0);
    for line in base.chunk_by(|a, b| a.line == b.line) {
        consumed += line.len();
        // The last run's share ends at the last character: `consumed` is
        // then the whole base.
        let end = (chars.len() * consumed + base.len() / 2) / base.len();
        if end > start {
            runs.push(BaseRun {
                line: line[0].line,
                first_pos: line[0].pos,
                cells: line.len(),
                // Uniform within a segment.
                scale: line[0].scale,
                reading: chars[start..end].iter().collect(),
            });
        }
        start = end;
    }
}
