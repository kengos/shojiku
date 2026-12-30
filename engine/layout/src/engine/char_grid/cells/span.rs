//! large-writing block placement: a span segment's characters each fill an n×n
//! block of cells. Blocks fill along a block row and wrap at block
//! granularity; a block never straddles a sheet boundary. Pure over the
//! shared [`Cursor`] so hostile scales are unit-testable.

use shojiku_core::LinePlacement;

use super::{CellChar, Cursor, Fill, next_sheet_start};

/// Where the next n×n block of a span segment goes: `row` and `col` are its
/// top-left cell, before it wraps.
#[derive(Clone)]
pub(super) struct Block {
    /// `>= 2`, clamped by the caller.
    scale: usize,
    row: usize,
    col: usize,
}

impl Block {
    /// The first block of a segment that starts at the cursor. A span
    /// always starts a fresh block row. At the head of a line it stays
    /// there (an `Indent` may have offset `pos`); mid-line the block opens
    /// the next line.
    pub(super) fn open(scale: usize, fill: &Fill, cur: &Cursor) -> Self {
        let (row, col) = if cur.pos == 0 {
            (cur.line, 0)
        } else if cur.fresh_line {
            (cur.line, cur.pos)
        } else {
            (cur.line + 1, 0)
        };
        Self {
            scale,
            row: sheet_safe_row(row, scale, fill.lines),
            col,
        }
    }

    /// Places one char as a block. The `CellChar` records the block's
    /// top-left cell; drawing reads `scale` to size the block.
    pub(super) fn place(
        &mut self,
        ch: char,
        seg: usize,
        fill: &Fill,
        placement: Option<LinePlacement>,
    ) -> CellChar {
        if self.col + self.scale > fill.cpl {
            self.row = sheet_safe_row(self.row + self.scale, self.scale, fill.lines);
            self.col = 0;
        }
        let cell = CellChar {
            line: self.row,
            pos: self.col,
            ch,
            // large-writing chars never combine — each fills its own n×n block.
            combined: None,
            hang: false,
            seg,
            scale: self.scale,
            placement,
        };
        self.col += self.scale;
        cell
    }

    /// Moves the cursor to a fresh line below the last block row.
    pub(super) fn close(&self, cur: &mut Cursor) {
        cur.line = self.row + self.scale;
        cur.pos = 0;
        cur.fresh_line = true;
    }
}

/// Bumps a block row's top line to the next sheet when the block
/// (`scale` lines tall) would cross a sheet boundary, so a block is never
/// split across pages. A block exactly as tall as the sheet fits only at
/// a sheet start — mid-sheet it moves whole to the next sheet. A block
/// TALLER than the sheet (contract-violating input; the caller clamps
/// scale to the grid) stays at a sheet start and overflows downward
/// instead of looping. Saturating via [`next_sheet_start`].
fn sheet_safe_row(line: usize, scale: usize, lines_per_sheet: usize) -> usize {
    let per_sheet = lines_per_sheet.max(1);
    let offset = line % per_sheet;
    if offset != 0 && offset + scale > per_sheet {
        return next_sheet_start(line, per_sheet);
    }
    line
}
