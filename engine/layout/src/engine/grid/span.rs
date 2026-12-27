//! Grid span placement: the occupancy map that assigns each grid
//! child its `(column, row)` cell honoring `columnSpan`/`rowSpan`.
//! Pure — unit-testable without an engine context.

use std::collections::HashMap;

use shojiku_core::FlexDirection;

/// One placed child: origin cell + effective (clamped) spans.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct CellSpan {
    pub col: usize,
    pub row: usize,
    pub cols: usize,
    pub rows: usize,
}

/// The next place one span size looks at.
///
/// A taken cell is never freed, so a place that did not fit once never
/// fits again: the search goes on from where it stopped instead of
/// starting over for every child of the size.
struct Search {
    col: usize,
    row: usize,
    /// The first row each column is tried from.
    first_row: usize,
    /// The row bound of a `column` fill.
    rows: usize,
}

impl Search {
    fn new(rows: usize) -> Self {
        Search {
            col: 0,
            row: 0,
            first_row: 0,
            rows,
        }
    }

    /// Moves to the place after this one, right then down.
    fn next_right(&mut self, cs: usize, cols: usize) {
        self.col += 1;
        if self.col + cs > cols {
            self.col = 0;
            self.row += 1;
        }
    }

    /// Moves to the place after this one, down then right. Past the last
    /// column the grid grows by one implicit row, and only the places that
    /// reach into that row are left to try.
    fn next_down(&mut self, cs: usize, rs: usize, cols: usize) {
        self.row += 1;
        if self.row + rs > self.rows {
            self.col += 1;
            if self.col + cs > cols {
                self.col = 0;
                self.rows += 1;
                self.first_row = self.rows - rs;
            }
            self.row = self.first_row;
        }
    }
}

/// Row-major occupancy over a fixed column count, filled in one
/// direction; rows grow on demand.
pub(super) struct Occupancy {
    cols: usize,
    direction: FlexDirection,
    wrap_rows: usize,
    taken: Vec<bool>,
    /// The search of each `(columns, rows)` span size placed so far.
    searches: HashMap<(usize, usize), Search>,
    /// How many places were checked, for the tests.
    #[cfg(test)]
    checked: usize,
}

impl Occupancy {
    /// `wrap_rows` bounds the row axis for `column` fill (the
    /// precomputed row count); the row axis grows freely under `row`
    /// fill.
    pub(super) fn new(cols: usize, direction: FlexDirection, wrap_rows: usize) -> Self {
        Occupancy {
            cols: cols.max(1),
            direction,
            wrap_rows,
            taken: Vec::new(),
            searches: HashMap::new(),
            #[cfg(test)]
            checked: 0,
        }
    }

    fn ensure_rows(&mut self, rows: usize) {
        let need = rows * self.cols;
        if self.taken.len() < need {
            self.taken.resize(need, false);
        }
    }

    fn is_free(&mut self, col: usize, row: usize, cs: usize, rs: usize) -> bool {
        #[cfg(test)]
        {
            self.checked += 1;
        }
        self.ensure_rows(row + rs);
        (row..row + rs).all(|r| (col..col + cs).all(|c| !self.taken[r * self.cols + c]))
    }

    fn mark(&mut self, col: usize, row: usize, cs: usize, rs: usize) {
        self.ensure_rows(row + rs);
        for r in row..row + rs {
            for c in col..col + cs {
                self.taken[r * self.cols + c] = true;
            }
        }
    }

    /// Places a `cs × rs` child at the first free position in fill
    /// order. Spans arrive pre-clamped to the axis sizes, so a fit
    /// always exists.
    pub(super) fn place(&mut self, cs: usize, rs: usize) -> CellSpan {
        let bound = self.wrap_rows.max(rs);
        let mut search = self
            .searches
            .remove(&(cs, rs))
            .unwrap_or_else(|| Search::new(bound));
        let (col, row) = loop {
            let (col, row) = (search.col, search.row);
            match self.direction {
                FlexDirection::Row => search.next_right(cs, self.cols),
                FlexDirection::Column => search.next_down(cs, rs, self.cols),
            }
            if self.is_free(col, row, cs, rs) {
                break (col, row);
            }
        };
        self.mark(col, row, cs, rs);
        self.searches.insert((cs, rs), search);
        CellSpan {
            col,
            row,
            cols: cs,
            rows: rs,
        }
    }
}

#[cfg(test)]
mod tests;
