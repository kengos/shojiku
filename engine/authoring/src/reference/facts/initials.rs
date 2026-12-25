//! The value each key outside `Style` takes when a template leaves it out,
//! and the keys that have no such value, with why.
//!
//! `Style` and `LineStyle` keys are in `shojiku_core::facts`. Every other key
//! a template may leave out is in [`stated`] or [`UNSTATED`], or is covered by
//! its shape ([`UNSTATED_SHAPES`]) or its name ([`UNSTATED_ANYWHERE`]); a test
//! walks the catalog and fails on a key none of them covers. Another test lays out a template
//! with each stated key left out, set to its value here, and set to a
//! different one: the first two must be the same page and the third must not.

use serde_json::{Value, json};
use shojiku_core::facts;
use shojiku_core::{
    AlignItems, AnchorEdge, BindingScope, BorderStyleKind, BoxType, BreakBefore, ColumnType,
    EcLevel, EmptyBehavior, FlexBasis, GridDirection, ImageFit, JustifyContent, KinsokuMode,
    Orientation, PageSize, Repeat, WritingMode,
};

#[cfg(test)]
mod tests;

/// Each key with the value the engine uses when it is unset, in wire form.
/// Where the engine falls back to a type's `Default` or a named constant, the
/// row reads the same one; the literals here are copies, which the test that
/// lays out each key holds to the engine.
pub fn stated() -> Vec<(&'static str, Value)> {
    let mut out = page_and_box();
    out.extend(items());
    out.extend(sides());
    out
}

fn page_and_box() -> Vec<(&'static str, Value)> {
    vec![
        ("PageSpec.size", json!(PageSize::default())),
        ("PageSpec.orientation", json!(Orientation::default())),
        ("PageSpec.margin", json!(facts::PAGE_MARGIN_PT)),
        ("Band.repeat", json!(Repeat::default())),
        ("Body.flow.gap", json!(0)),
        ("OptBox.type", json!(BoxType::Flex)),
        ("OptBox.margin", json!(0)),
        ("OptBox.padding", json!(0)),
        ("OptBox.gap", json!(0)),
        ("OptBox.alignItems", json!(AlignItems::default())),
        ("OptBox.justifyContent", json!(JustifyContent::default())),
        ("OptBox.flexBasis", json!(FlexBasis::default())),
        ("OptBox.columns", json!(1)),
        ("OptBox.columnSpan", json!(1)),
        ("OptBox.rowSpan", json!(1)),
    ]
}

fn items() -> Vec<(&'static str, Value)> {
    vec![
        ("Binding.scope", json!(BindingScope::default())),
        ("MarkBinding.scope", json!(BindingScope::default())),
        ("VisibleBinding.scope", json!(BindingScope::default())),
        ("VisibleBinding.collapse", json!(false)),
        ("Item.image.fit", json!(ImageFit::default())),
        ("Item.qr_code.errorCorrection", json!(EcLevel::default())),
        ("Item.page_number.format", json!(facts::PAGE_NUMBER_FORMAT)),
        ("Item.list.overflowText", json!(facts::LIST_OVERFLOW_TEXT)),
        ("Item.checkbox.checked", json!(false)),
        ("Item.table.autoPageBreak", json!(true)),
        ("Item.table.repeatHeader", json!(true)),
        ("Item.table.keepTogether", json!(false)),
        ("Item.table.mergeEmptyCells", json!(false)),
        ("Item.table.emptyBehavior", json!(EmptyBehavior::default())),
        (
            "Item.table.cellPadding",
            json!(facts::TABLE_CELL_PADDING_PT),
        ),
        ("RowSpec.minHeight", json!(facts::ROW_MIN_HEIGHT_PT)),
        ("TableHeaderSpec.visuallyHidden", json!(false)),
        ("Column.type", json!(ColumnType::default())),
        ("Column.fit", json!(ImageFit::default())),
        ("Item.repeat.breakBefore", json!(BreakBefore::default())),
        ("Item.repeat.cutMarks", json!(false)),
        ("GridSpec.columns", json!(1)),
        ("GridSpec.rows", json!(1)),
        ("GridSpec.direction", json!(GridDirection::default())),
        ("GridSpec.gap", json!(0)),
        ("Item.repeat_flow.gap", json!(0)),
        ("Item.char_grid.writingMode", json!(WritingMode::default())),
        ("Item.char_grid.kinsoku", json!(KinsokuMode::default())),
        ("CharGridSpec.charGap", json!(0)),
        ("CharGridSpec.lineGap", json!(0)),
        ("PointSpec.edge", json!(AnchorEdge::Center)),
        ("AnchorOffset.x", json!(0)),
        ("AnchorOffset.y", json!(0)),
        (
            "TextMark.padding",
            json!(format!("{}em", facts::TEXT_MARK_PADDING_EM)),
        ),
    ]
}

/// A side a per-side map leaves out: no space and no border, and a side that
/// has a width is solid black.
///
/// One thing tells an unset side colour from a written `#000000`: decoration
/// compares the colours as written, so a uniform border with only some sides
/// written black counts as mixed and drops its `borderRadius`,
/// and each side is dashed on its own.
fn sides() -> Vec<(&'static str, Value)> {
    vec![
        ("EdgeMapRepr.top", json!(0)),
        ("EdgeMapRepr.right", json!(0)),
        ("EdgeMapRepr.bottom", json!(0)),
        ("EdgeMapRepr.left", json!(0)),
        ("BorderWidth.top", json!(0)),
        ("BorderWidth.right", json!(0)),
        ("BorderWidth.bottom", json!(0)),
        ("BorderWidth.left", json!(0)),
        ("BorderColor.top", json!("#000000")),
        ("BorderColor.right", json!("#000000")),
        ("BorderColor.bottom", json!("#000000")),
        ("BorderColor.left", json!("#000000")),
        ("BorderStyle.top", json!(BorderStyleKind::default())),
        ("BorderStyle.right", json!(BorderStyleKind::default())),
        ("BorderStyle.bottom", json!(BorderStyleKind::default())),
        ("BorderStyle.left", json!(BorderStyleKind::default())),
    ]
}

/// Keys that may be left out and have no one value for it, with why.
pub const UNSTATED: [(&str, &str); 50] = [
    ("Band.height", "layout does not read it"),
    ("Binding.format", "the field's own display format"),
    ("Binding.placeholder", "the field's own placeholder"),
    ("Body.flow.box", "the whole area inside the page margin"),
    ("CharGridSpec.cellSize", "worked out from the width"),
    ("Column.cell", "the column draws its `data` instead"),
    ("Column.width", "an equal share of the width left over"),
    ("DocumentMeta.authors", "the document names none"),
    ("DocumentMeta.description", "the document has none"),
    ("DocumentMeta.keywords", "the document has none"),
    ("DocumentMeta.language", "`defaults.locale`, else none"),
    (
        "DocumentMeta.title",
        "the template's `name`, else a fixed title",
    ),
    ("GridSpec.columnGap", "the value of `gap`"),
    ("GridSpec.rowGap", "the value of `gap`"),
    ("HeaderGroup.style", "the light grey fill of the header row"),
    ("Item.char_grid.markup", "the text is drawn as written"),
    ("Item.char_grid.rubySize", "worked out from the cell size"),
    ("Item.checkbox.box", "a square as high as a capital letter"),
    ("Item.checkbox.data", "`checked` decides"),
    ("Item.ellipse.anchor", "the ellipse sits at its own `box`"),
    ("Item.image.src", "the image comes from `data`"),
    ("Item.list.text", "each entry is drawn as it is"),
    ("Item.repeat.grid", "see its own keys"),
    ("Item.table.header", "see its own keys"),
    ("Item.table.headerGroups", "the table has no group row"),
    ("Item.table.row", "see its own keys"),
    ("Item.text.mark", "no oval is drawn"),
    ("Item.text.ruby", "no reading is drawn"),
    ("Item.text.rubySize", "worked out from the font size"),
    ("Item.text.spans", "the text comes from `text` or `data`"),
    ("MarkBinding.equals", "the value is read as true or false"),
    ("OptBox.columnGap", "the value of `gap`"),
    (
        "OptBox.direction",
        "`column` in a flex box, `row` in a grid box",
    ),
    (
        "OptBox.flexGrow",
        "0; 1 in a row for an item whose content the engine does not measure",
    ),
    (
        "OptBox.h",
        "worked out from the content or the parent; some items need one",
    ),
    ("OptBox.maxHeight", "no limit"),
    ("OptBox.maxWidth", "no limit"),
    ("OptBox.minHeight", "no limit"),
    ("OptBox.minWidth", "no limit"),
    ("OptBox.rowGap", "the value of `gap`"),
    ("OptBox.rows", "as many rows as the items need"),
    (
        "OptBox.w",
        "worked out from the content or the parent; some items need one",
    ),
    (
        "OptBox.x",
        "0, unless a container places the item by itself",
    ),
    (
        "OptBox.y",
        "0, unless a flow or a container places the item by itself",
    ),
    ("PointSpec.offset", "see its own keys"),
    ("RowSpec.conditionalStyles", "no row has one"),
    ("RowSpec.height", "grows with the content from `minHeight`"),
    (
        "TableHeaderSpec.height",
        "grows with the content from the row's `minHeight`",
    ),
    (
        "VisibleBinding.equals",
        "the value is read as true or false",
    ),
    ("TableHeaderSpec.style", "a light grey fill (`#ededed`)"),
];

/// Shapes none of whose keys has a value to state, with why.
pub const UNSTATED_SHAPES: [(&str, &str); 9] = [
    ("Definitions", "describes data, not a drawing"),
    ("Schema", "describes data, not a drawing"),
    ("FormatVariant", "describes data, not a drawing"),
    ("FormatDefaults", "the locale decides"),
    ("Sections", "the document has no such band"),
    ("Style", "`shojiku_core::facts` holds the style keys"),
    (
        "Template",
        "names, registries and blocks with keys of their own",
    ),
    ("TemplateDefaults", "the locale or the items' own values"),
    ("LineStyle", "`shojiku_core::facts` holds its keys"),
];

/// Keys that mean the same on every shape and have no value when unset, with
/// why. A key that means something else on one shape is in [`UNSTATED`] too,
/// and that row is the one that counts.
pub const UNSTATED_ANYWHERE: [(&str, &str); 13] = [
    ("alternateStyle", "even rows look like the others"),
    ("alternateStyleNames", "no named style applies"),
    ("bindings", "a `{name}` reads the data key of that name"),
    ("box", "see its own keys"),
    ("data", "nothing is bound"),
    ("id", "nothing can refer to it"),
    ("items", "it holds nothing"),
    ("label", "no label is drawn"),
    ("link", "it is not a link"),
    ("style", "see the style keys"),
    ("styleNames", "no named style applies"),
    ("text", "the content comes from `data`"),
    ("visible", "it is always drawn"),
];
