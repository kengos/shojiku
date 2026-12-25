//! Whether the four sides of a border are drawn in one colour.
//!
//! A box keeps its rounded corners, and a table its coloured inner grid, only
//! when they are. Pure, so both ask the same question of the authored values.

/// Whether every side's `borderColor` is written the same.
pub(in crate::engine) fn one_color(sides: &[Option<String>; 4]) -> bool {
    sides.iter().all(|side| *side == sides[0])
}
