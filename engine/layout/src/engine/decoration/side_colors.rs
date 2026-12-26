//! Whether the four sides of a border are drawn in one colour.
//!
//! A box keeps its rounded corners, and a table its coloured inner grid, only
//! when they are. Pure, so both ask the same question of the authored values.

use crate::color::parse_color;
use crate::engine::BLACK;

/// Whether the sides' `borderColor`s all draw one colour: an unset side is
/// black, and hex digits match in either case. A colour that cannot be read
/// equals only the same text, so a box that has one beside another colour is
/// drawn one side at a time, and every such colour is reported.
pub(in crate::engine) fn one_color(sides: &[Option<String>; 4]) -> bool {
    let drawn = |side: &Option<String>| side.as_deref().map_or(Some(BLACK), parse_color);
    let first = drawn(&sides[0]);
    sides
        .iter()
        .all(|side| *side == sides[0] || (first.is_some() && drawn(side) == first))
}
