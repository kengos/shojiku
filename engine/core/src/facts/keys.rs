//! The numbers and texts the engine uses for unset keys outside
//! [`crate::Style`]. (Most unset keywords are their enum's `Default`.) The
//! parser's accessors and the layout code read these, and the key catalog
//! states them.

/// A table's `cellPadding`, in pt.
pub const TABLE_CELL_PADDING_PT: f64 = 4.0;

/// The least height of a table's body row (`row.minHeight`), in pt.
pub const ROW_MIN_HEIGHT_PT: f64 = 24.0;

/// A `page_number` item's `format`.
pub const PAGE_NUMBER_FORMAT: &str = "{page} / {pages}";

/// `page.margin` on every side, in pt.
pub const PAGE_MARGIN_PT: f64 = 25.0;

/// The space between a text's glyphs and the oval of its `mark:`
/// (`mark.padding`), as a share of the font size.
pub const TEXT_MARK_PADDING_EM: f64 = 0.4;

/// A list's trailing overflow line when it authors no `overflowText`;
/// `{count}` becomes the number of entries that did not fit.
pub const LIST_OVERFLOW_TEXT: &str = "+{count}";
