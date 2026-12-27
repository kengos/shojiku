//! Where layout looks for a style key next, when the style it is reading has
//! no value for it.
//!
//! What it looks at depends on what reads the value, not only on where the
//! style is written: a column's `textAlign` falls back to the body row for its
//! cells and to the header row for its label. So a row of the table is a
//! [`Part`] with its [`Layer`]s. The table only names the layers. Tests in
//! `shojiku-authoring` lay a document out with a value on one layer at a time
//! and hold every row to what is drawn.

use super::Surface::{self, Column, Header, HeaderGroup, Item, Row, RowLayer, Span};
use super::{ColumnContent, inherits, takes};
use crate::ItemKind;
use crate::style::StyleKey;

#[cfg(test)]
mod tests;

/// What reads a value.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Part {
    /// What the surface draws itself.
    Own,
    /// The characters of a span.
    Run,
    /// A table's body cell.
    Body,
    /// A column's label in the header row.
    Label,
    /// What a column's `cell:` holds.
    Content,
}

impl Part {
    /// The name in the key catalog.
    pub fn as_str(self) -> &'static str {
        match self {
            Part::Own => "own",
            Part::Run => "run",
            Part::Body => "body",
            Part::Label => "label",
            Part::Content => "content",
        }
    }
}

/// A place whose style is looked at after the surface's own `style` and
/// `styleNames`. Each means both of those there.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Layer {
    /// The text item a span is in.
    TextItem,
    /// The table's `header`.
    Header,
    /// The table's `row`, without its `alternateStyle` or its
    /// `conditionalStyles`, which are on some rows only.
    Row,
    /// The table itself.
    Table,
    /// Everything the item is inside of, from the inside out: containers and
    /// repeated cells, and for an item in a table column's `cell:` also that
    /// `cell`, the column, the row and the table. Nothing for an item that is
    /// inside none of them, such as a `page_number`.
    Outer,
    /// `defaults.style`.
    Defaults,
}

impl Layer {
    /// The name in the key catalog.
    pub fn as_str(self) -> &'static str {
        match self {
            Layer::TextItem => "textItem",
            Layer::Header => "header",
            Layer::Row => "row",
            Layer::Table => "table",
            Layer::Outer => "outer",
            Layer::Defaults => "defaults",
        }
    }
}

/// The layers one part looks at, from the inside out. The first that has a
/// value gives it, and after the last comes the initial value.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Below {
    pub part: Part,
    pub layers: &'static [Layer],
}

/// Where a value of `key` comes from when neither the `style` nor the
/// `styleNames` of `surface` has one: a row for each part that looks further.
/// Empty where the initial value comes next, and for a key the surface does
/// not take.
pub fn below(surface: Surface, key: StyleKey) -> &'static [Below] {
    if !takes(surface, key) {
        return &[];
    }
    if key == StyleKey::VerticalAlign {
        return aligned_in_a_table(surface);
    }
    if !inherits(key) {
        return not_inherited(surface);
    }
    match surface {
        Item(ItemKind::CharGrid) if matches!(key, StyleKey::FontSize | StyleKey::TextAlign) => &[],
        Item(_) => &[Below {
            part: Part::Own,
            layers: &[Layer::Outer, Layer::Defaults],
        }],
        Span => &[Below {
            part: Part::Run,
            layers: &[Layer::TextItem, Layer::Outer, Layer::Defaults],
        }],
        Header | HeaderGroup => &[Below {
            part: Part::Own,
            layers: IN_TABLE,
        }],
        Row => &[Below {
            part: Part::Body,
            layers: IN_TABLE,
        }],
        RowLayer => &[Below {
            part: Part::Body,
            layers: IN_ROW,
        }],
        Column(content) => in_a_column(content, key),
        Surface::Mark | Surface::Document => &[],
    }
}

/// What a header row, a header group and a body row inherit.
const IN_TABLE: &[Layer] = &[Layer::Table, Layer::Outer, Layer::Defaults];
/// What a body cell inherits.
const IN_ROW: &[Layer] = &[Layer::Row, Layer::Table, Layer::Outer, Layer::Defaults];
/// What a label inherits.
const LABEL: Below = Below {
    part: Part::Label,
    layers: &[Layer::Header, Layer::Table, Layer::Outer, Layer::Defaults],
};
/// The layers of a label's `verticalAlign`.
const LABEL_ALIGN: Below = Below {
    part: Part::Label,
    layers: &[Layer::Header, Layer::Table],
};

/// The rows of an inherited key on a column. Its label reads only the
/// alignment from the column.
fn in_a_column(content: ColumnContent, key: StyleKey) -> &'static [Below] {
    const BODY: Below = Below {
        part: Part::Body,
        layers: IN_ROW,
    };
    const CONTENT: Below = Below {
        part: Part::Content,
        layers: IN_ROW,
    };
    match (content, key == StyleKey::TextAlign) {
        (ColumnContent::Text, true) => &[BODY, LABEL],
        (ColumnContent::Text, false) => &[BODY],
        (ColumnContent::Cell, true) => &[CONTENT, LABEL],
        (ColumnContent::Cell, false) => &[CONTENT],
        (ColumnContent::QrCode | ColumnContent::Image, _) => &[LABEL],
    }
}

/// `verticalAlign` does not inherit, but a table hands it down to its cells
/// and labels through its own layers.
fn aligned_in_a_table(surface: Surface) -> &'static [Below] {
    match surface {
        Header | HeaderGroup => &[Below {
            part: Part::Own,
            layers: &[Layer::Table],
        }],
        Row => &[Below {
            part: Part::Body,
            layers: &[Layer::Table],
        }],
        RowLayer => &[Below {
            part: Part::Body,
            layers: &[Layer::Row, Layer::Table],
        }],
        Column(ColumnContent::Text) => &[
            Below {
                part: Part::Body,
                layers: &[Layer::Row, Layer::Table],
            },
            LABEL_ALIGN,
        ],
        Column(_) => &[LABEL_ALIGN],
        Item(_) | Span | Surface::Mark | Surface::Document => &[],
    }
}

/// A layer over the body row paints the same band, and a span is a run of its
/// text item; nothing else hands on a key that does not inherit.
fn not_inherited(surface: Surface) -> &'static [Below] {
    match surface {
        RowLayer => &[Below {
            part: Part::Own,
            layers: &[Layer::Row],
        }],
        Span => &[Below {
            part: Part::Run,
            layers: &[Layer::TextItem],
        }],
        Item(_) | Header | HeaderGroup | Row | Column(_) | Surface::Mark | Surface::Document => &[],
    }
}
