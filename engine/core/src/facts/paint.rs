//! Which surfaces paint with which style keys.
//!
//! Read from the layout code that consumes each key, not from the reference
//! prose. "Paints with" means a key authored on the surface's OWN `style:`
//! changes what that surface draws — its box decoration, its text, or for a
//! table its cells. A key that only reaches what a container holds, through
//! inheritance, is not listed here; [`takes`] adds that half.
//!
//! The surfaces are the item kinds, a rich-text span, a text mark, the
//! document root (`defaults.style`) and a table's own layers: the header row,
//! a header group, the body row, the layers over it, and a column by what its
//! cells hold.

use crate::style::StyleKey;
use crate::{ColumnType, ItemKind};

/// Somewhere a [`crate::Style`] is authored: an item's `style:`, a
/// rich-text span's, a text mark's, the template's `defaults.style`, or one
/// of a table's own layers.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Surface {
    Item(ItemKind),
    Span,
    Mark,
    /// `defaults.style`, the root every item's cascade starts from. It paints
    /// nothing itself; only its inherited keys reach the items.
    Document,
    /// A table's `header.style`: the band of the label row and its labels.
    Header,
    /// One `headerGroups` entry's `style`: its cell over the band.
    HeaderGroup,
    /// `row.style`: the band of a body row, and what its cells inherit.
    Row,
    /// A style laid over `row.style` on some rows: `row.alternateStyle` and
    /// each `row.conditionalStyles` entry.
    RowLayer,
    /// A column's `style:`, by what its body cells hold.
    Column(ColumnContent),
}

/// What the body cells of a table column hold. A `cell:` wins over `type`, as
/// it does in layout.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum ColumnContent {
    Text,
    QrCode,
    Image,
    /// A `cell:` sub-template.
    Cell,
}

impl ColumnContent {
    /// Every content, for walks over the tables.
    pub const ALL: [ColumnContent; 4] = [
        ColumnContent::Text,
        ColumnContent::QrCode,
        ColumnContent::Image,
        ColumnContent::Cell,
    ];
}

/// What a column of each `type` holds when it has no `cell:`. Every `type` is
/// named, so a new one has to be placed here before it builds.
impl From<ColumnType> for ColumnContent {
    fn from(column_type: ColumnType) -> Self {
        match column_type {
            ColumnType::Text => ColumnContent::Text,
            ColumnType::QrCode => ColumnContent::QrCode,
            ColumnType::Image => ColumnContent::Image,
        }
    }
}

use ItemKind as K;
use Surface::{Column, Header, HeaderGroup, Item as I, Mark, Row, RowLayer, Span};

/// The surfaces laid out as a text block: plain text, a page number, and a
/// table's labels and text cells.
const BLOCK_TEXT: [Surface; 5] = [
    I(K::Text),
    I(K::PageNumber),
    Header,
    HeaderGroup,
    Column(ColumnContent::Text),
];

/// Surfaces that paint a fill and a border. A column with a `cell:` leaves
/// both to the `cell`'s own style.
const FILLED: [Surface; 18] = [
    I(K::Text),
    I(K::PageNumber),
    I(K::List),
    I(K::Rect),
    I(K::Image),
    I(K::QrCode),
    I(K::Container),
    I(K::CharGrid),
    I(K::Ellipse),
    I(K::Checkbox),
    Mark,
    Header,
    HeaderGroup,
    Row,
    RowLayer,
    Column(ColumnContent::Text),
    Column(ColumnContent::QrCode),
    Column(ColumnContent::Image),
];

/// The box-decoration painters that also take a border pattern and a
/// radius. A form mark draws its outline as one stroke, and a character
/// grid's border is its ruling.
const BOXES: [Surface; 14] = [
    I(K::Text),
    I(K::PageNumber),
    I(K::List),
    I(K::Rect),
    I(K::Image),
    I(K::QrCode),
    I(K::Container),
    Header,
    HeaderGroup,
    Row,
    RowLayer,
    Column(ColumnContent::Text),
    Column(ColumnContent::QrCode),
    Column(ColumnContent::Image),
];

/// The surfaces that paint with `key` authored on their own `style:`.
pub fn painted_by(key: StyleKey) -> &'static [Surface] {
    match key {
        // A character grid's glyphs; a span's run.
        StyleKey::FontSize
        | StyleKey::FontFamily
        | StyleKey::Color
        | StyleKey::FontWeight
        | StyleKey::FontStyle
        | StyleKey::TextCombineUpright => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::List),
            I(K::CharGrid),
            Span,
            Header,
            HeaderGroup,
            Column(ColumnContent::Text),
        ],
        StyleKey::LetterSpacing | StyleKey::TextDecoration => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::List),
            Span,
            Header,
            HeaderGroup,
            Column(ColumnContent::Text),
        ],
        StyleKey::LineHeight | StyleKey::WritingMode | StyleKey::TextOrientation => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::List),
            Header,
            HeaderGroup,
            Column(ColumnContent::Text),
        ],
        // A column aligns its label, whatever its cells hold.
        StyleKey::TextAlign => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::List),
            I(K::CharGrid),
            Header,
            HeaderGroup,
            Column(ColumnContent::Text),
            Column(ColumnContent::QrCode),
            Column(ColumnContent::Image),
            Column(ColumnContent::Cell),
        ],
        // A table's own value and a body row's are the cells' fallback.
        StyleKey::VerticalAlign => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::Table),
            Header,
            HeaderGroup,
            Row,
            RowLayer,
            Column(ColumnContent::Text),
            Column(ColumnContent::QrCode),
            Column(ColumnContent::Image),
            Column(ColumnContent::Cell),
        ],
        StyleKey::LineBreak
        | StyleKey::TextSpacingTrim
        | StyleKey::HangingPunctuation
        | StyleKey::TextOverflow => &BLOCK_TEXT,
        StyleKey::BackgroundColor | StyleKey::Opacity => &FILLED,
        // A table's border is its grid and outer frame.
        StyleKey::BorderWidth | StyleKey::BorderColor => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::List),
            I(K::Rect),
            I(K::Image),
            I(K::QrCode),
            I(K::Container),
            I(K::CharGrid),
            I(K::Ellipse),
            I(K::Checkbox),
            Mark,
            I(K::Table),
            Header,
            HeaderGroup,
            Row,
            RowLayer,
            Column(ColumnContent::Text),
            Column(ColumnContent::QrCode),
            Column(ColumnContent::Image),
        ],
        // A table reads the pattern only for a per-side `borderWidth`, which
        // draws its outer frame; its inner grid is always solid.
        StyleKey::BorderStyle => &[
            I(K::Text),
            I(K::PageNumber),
            I(K::List),
            I(K::Rect),
            I(K::Image),
            I(K::QrCode),
            I(K::Container),
            I(K::Table),
            Header,
            HeaderGroup,
            Row,
            RowLayer,
            Column(ColumnContent::Text),
            Column(ColumnContent::QrCode),
            Column(ColumnContent::Image),
        ],
        StyleKey::BorderRadius => &BOXES,
        StyleKey::Overflow => &[I(K::Container)],
    }
}

/// Whether `surface` holds content its own style cascades into: a
/// container's children, a table's cells, a body row's cells, what a column's
/// `cell:` holds, every item under the document root. A `char_grid` reads its
/// font size and alignment from its own style only, so an inherited one does
/// not reach it.
pub fn holds_content(surface: Surface) -> bool {
    matches!(
        surface,
        I(K::Container)
            | I(K::Table)
            | Surface::Document
            | Row
            | RowLayer
            | Column(ColumnContent::Cell)
    )
}

/// Whether authoring `key` on `surface`'s own `style:` changes the output:
/// the surface paints with it, or it inherits into content the surface
/// holds.
pub fn takes(surface: Surface, key: StyleKey) -> bool {
    painted_by(key).contains(&surface) || (super::inherits(key) && holds_content(surface))
}
