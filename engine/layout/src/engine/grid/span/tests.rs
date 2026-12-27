//! Occupancy/span placement: fill order, span collisions, growth.

use super::*;
use shojiku_core::FlexDirection;

fn place(occ: &mut Occupancy, cs: usize, rs: usize) -> (usize, usize) {
    let cell = occ.place(cs, rs);
    (cell.col, cell.row)
}

#[test]
fn row_fill_without_spans_matches_index_order() {
    let mut occ = Occupancy::new(3, FlexDirection::Row, 1);
    assert_eq!(place(&mut occ, 1, 1), (0, 0));
    assert_eq!(place(&mut occ, 1, 1), (1, 0));
    assert_eq!(place(&mut occ, 1, 1), (2, 0));
    assert_eq!(place(&mut occ, 1, 1), (0, 1));
}

#[test]
fn column_span_wraps_when_the_row_cannot_fit_it() {
    let mut occ = Occupancy::new(3, FlexDirection::Row, 1);
    assert_eq!(place(&mut occ, 1, 1), (0, 0));
    // A 3-wide child cannot start at column 1: wraps to the next row.
    assert_eq!(place(&mut occ, 3, 1), (0, 1));
    // The two cells left free on row 0 are reused afterwards.
    assert_eq!(place(&mut occ, 1, 1), (1, 0));
    assert_eq!(place(&mut occ, 1, 1), (2, 0));
}

#[test]
fn row_span_blocks_the_cells_beneath() {
    let mut occ = Occupancy::new(2, FlexDirection::Row, 1);
    assert_eq!(place(&mut occ, 1, 2), (0, 0)); // occupies (0,0) and (0,1)
    assert_eq!(place(&mut occ, 1, 1), (1, 0));
    assert_eq!(place(&mut occ, 1, 1), (1, 1));
    assert_eq!(place(&mut occ, 1, 1), (0, 2));
}

#[test]
fn column_fill_places_down_then_right_and_grows_when_full() {
    let mut occ = Occupancy::new(2, FlexDirection::Column, 2);
    assert_eq!(place(&mut occ, 1, 1), (0, 0));
    assert_eq!(place(&mut occ, 1, 1), (0, 1));
    assert_eq!(place(&mut occ, 1, 1), (1, 0));
    assert_eq!(place(&mut occ, 1, 1), (1, 1));
    // The bounded 2×2 grid is full: an implicit row is added.
    assert_eq!(place(&mut occ, 1, 1), (0, 2));
}

#[test]
fn column_fill_respects_row_spans() {
    let mut occ = Occupancy::new(2, FlexDirection::Column, 3);
    assert_eq!(place(&mut occ, 1, 2), (0, 0));
    assert_eq!(place(&mut occ, 1, 2), (1, 0)); // rows 1..3 of col 0 can't fit contiguously from 2
    assert_eq!(place(&mut occ, 1, 1), (0, 2));
}

/// The definition of the placement: the first free position in fill
/// order, looked for from the first cell for every child.
fn place_from_the_start(
    taken: &mut Vec<Vec<bool>>,
    cols: usize,
    (cs, rs): (usize, usize),
    direction: FlexDirection,
    wrap_rows: usize,
) -> (usize, usize) {
    let mut rows = wrap_rows.max(rs);
    loop {
        while taken.len() < rows {
            taken.push(vec![false; cols]);
        }
        let mut places: Vec<(usize, usize)> = (0..=cols - cs)
            .flat_map(|col| (0..=rows - rs).map(move |row| (col, row)))
            .collect();
        if direction == FlexDirection::Row {
            places.sort_by_key(|&(col, row)| (row, col));
        }
        let free = |&(col, row): &(usize, usize)| {
            (row..row + rs).all(|r| (col..col + cs).all(|c| !taken[r][c]))
        };
        if let Some((col, row)) = places.into_iter().find(free) {
            for line in &mut taken[row..row + rs] {
                line[col..col + cs].fill(true);
            }
            return (col, row);
        }
        rows += 1;
    }
}

#[test]
fn any_sequence_of_spans_takes_the_first_free_places() {
    let mut seed = 1_u64;
    let mut below = |n: usize| {
        seed = seed
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (seed >> 33) as usize % n
    };
    for case in 0..100 {
        let (cols, wrap_rows) = (1 + below(7), 1 + below(9));
        for direction in [FlexDirection::Row, FlexDirection::Column] {
            let mut occ = Occupancy::new(cols, direction, wrap_rows);
            let mut taken = Vec::new();
            for child in 0..40 {
                let span = (1 + below(cols), 1 + below(4));
                assert_eq!(
                    place(&mut occ, span.0, span.1),
                    place_from_the_start(&mut taken, cols, span, direction, wrap_rows),
                    "case {case}: child {child}, {span:?} in {cols} columns by {direction:?}"
                );
            }
        }
    }
}

#[test]
fn children_of_one_size_check_each_place_once() {
    for direction in [FlexDirection::Row, FlexDirection::Column] {
        // The `column` fill outgrows its two rows, one row at a time.
        let mut occ = Occupancy::new(4, direction, 2);
        for _ in 0..400 {
            place(&mut occ, 1, 1);
        }
        assert_eq!(occ.checked, 400, "{direction:?}");
    }
}

#[test]
fn each_size_checks_a_place_at_most_once() {
    for direction in [FlexDirection::Row, FlexDirection::Column] {
        let mut occ = Occupancy::new(4, direction, 2);
        for _ in 0..100 {
            place(&mut occ, 1, 1);
            place(&mut occ, 2, 1);
        }
        // The 300 cells taken fill 75 rows; each size has at most one
        // place per cell, the last row it grows by included.
        assert!(occ.checked <= 2 * 4 * 76, "{direction:?}: {}", occ.checked);
    }
}
