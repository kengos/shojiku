//! Unit tests for the table cell length helpers (`cell_inset`,
//! `cell_outset`): the padded inner length and the padded outer length.

use super::{cell_inset, cell_outset};

#[test]
fn cell_inset_subtracts_the_padding_from_both_sides_and_floors_at_zero() {
    assert_eq!(cell_inset(20.0, 4.0), 12.0);
    assert_eq!(cell_inset(6.0, 4.0), 0.0);
}

#[test]
fn cell_outset_adds_the_padding_to_both_sides() {
    assert_eq!(cell_outset(12.0, 4.0), 20.0);
}
