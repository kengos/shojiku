//! A `char_grid`'s content cut into sheets, one at a time. Only the cells
//! of the sheet being drawn are held, so neither the length of the content
//! nor the page limit decides how many cells are in memory, and nothing here
//! estimates how many sheets a place can hold: the caller takes sheets until
//! it has no more room.

use std::iter::Peekable;

use shojiku_core::{RubySegment, TextAlign};

use super::cells::{CellChar, Cells, Fill, align_cells};
use super::ruby::{BaseRun, Divided, base_runs};

/// What one sheet draws.
pub(super) struct Sheet {
    /// 0-based, over the whole content.
    pub index: usize,
    /// In line order.
    pub cells: Vec<CellChar>,
    /// The base runs that carry a reading, in line order.
    pub ruby: Vec<BaseRun>,
}

/// The sheets of a content, in order.
pub(super) struct Sheets<'s> {
    cells: Peekable<Cells<'s>>,
    segments: &'s [RubySegment],
    fill: Fill,
    align: TextAlign,
    /// The index of the next sheet.
    next: usize,
    /// The reading laid last, whose base run can go on to the next sheet.
    divided: Option<Divided<'s>>,
}

impl<'s> Sheets<'s> {
    pub(super) fn new(segments: &'s [RubySegment], fill: Fill, align: TextAlign) -> Self {
        Self {
            cells: Cells::new(segments, fill).peekable(),
            segments,
            fill,
            align,
            next: 0,
            divided: None,
        }
    }

    /// The next sheet. It is blank when the content has no cell on it: an
    /// empty content still has a first sheet, and blank lines can pass one.
    pub(super) fn next_sheet(&mut self) -> Sheet {
        let index = self.next;
        self.next += 1;
        let end = self.next.saturating_mul(self.fill.lines);
        let mut cells = Vec::new();
        while let Some(cell) = self.cells.next_if(|cell| cell.line < end) {
            cells.push(cell);
        }
        // Neither a line nor a large-writing block crosses the end of a
        // sheet, so aligning a sheet is aligning whole lines.
        align_cells(&mut cells, self.fill.cpl, self.align);
        let ruby = base_runs(&cells, &self.cells, &mut self.divided, self.segments);
        Sheet { index, cells, ruby }
    }

    /// Whether a cell is left for a later sheet.
    pub(super) fn has_more(&mut self) -> bool {
        self.cells.peek().is_some()
    }

    /// How many cells are left, for the place that holds one sheet.
    pub(super) fn left_over(self) -> usize {
        self.cells.count()
    }
}

#[cfg(test)]
mod tests;
