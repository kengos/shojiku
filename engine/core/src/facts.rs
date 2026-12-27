//! The engine's per-key facts about the style wire, as data.
//!
//! Five tables about each [`StyleKey`]. The first four are exhaustive over
//! the keys, so a new one cannot be left out silently; the last follows from
//! [`inherits`] and [`takes`], and is exhaustive over the surfaces:
//!
//! - [`inherits`] — whether a key flows from an ancestor to what it holds;
//! - [`initial`] — the value a key takes when nothing authors it;
//! - [`range`] — the bounds a numeric key is held to at use, and what an
//!   out-of-range value falls back to;
//! - [`painted_by`] — which surfaces (item kinds, a rich-text span, a text
//!   mark, a table's own layers; the document root paints nothing) paint with
//!   a key authored on their own `style:`, and
//!   [`surface_initial`] where one of them starts a key somewhere other than
//!   [`initial`];
//! - [`below`] — the layers whose value a surface uses when its own style has
//!   none.
//!
//! The key catalog renders them. Tests in `shojiku-layout` hold the
//! cascade to the inheritance and initial-value rows, and tests in
//! `shojiku-authoring` hold what is drawn to the layers and to what a table's
//! own layers take. The `line` item's
//! stroke style is not a [`crate::Style`]; its two bounded keys are
//! [`LINE_WIDTH`] and [`OPACITY`]. `keys.rs` holds the values of unset keys
//! that are not style keys at all, such as [`TABLE_CELL_PADDING_PT`].

use crate::style::StyleKey;

mod cascade;
mod inherit;
mod initial;
mod keys;
mod paint;
mod ranges;
#[cfg(test)]
mod tests;

pub use cascade::{Below, Layer, Part, below};
pub use inherit::inherits;
pub use initial::{
    GRID_STROKE_PT, Initial, MARK_STROKE_PT, TABLE_CELL_VERTICAL_ALIGN, TABLE_HEADER_FILL, initial,
    line_initial, surface_initial,
};
pub use keys::{
    LIST_OVERFLOW_TEXT, PAGE_MARGIN_PT, PAGE_NUMBER_FORMAT, ROW_MIN_HEIGHT_PT,
    TABLE_CELL_PADDING_PT, TEXT_MARK_PADDING_EM,
};
pub use paint::{ColumnContent, Surface, holds_content, painted_by, takes};
pub use ranges::{
    BORDER_WIDTH, FONT_SIZE, LETTER_SPACING, LINE_HEIGHT, LINE_WIDTH, OPACITY, ScalarRange, range,
};

/// Every surface the tables cover, for walks over them: each item kind
/// (including the four that take no `style:`), a span, a text mark, the
/// document root and a table's own layers.
pub fn surfaces() -> impl Iterator<Item = Surface> {
    crate::ItemKind::ALL
        .into_iter()
        .map(Surface::Item)
        .chain([
            Surface::Span,
            Surface::Mark,
            Surface::Document,
            Surface::Header,
            Surface::HeaderGroup,
            Surface::Row,
            Surface::RowLayer,
        ])
        .chain(ColumnContent::ALL.into_iter().map(Surface::Column))
}

/// Every key, for walks over the tables.
pub fn keys() -> impl Iterator<Item = StyleKey> {
    StyleKey::ALL.into_iter()
}
