//! Every place the comparison writes a value at, by name. The places are found
//! by what the schema takes, so a key whose shape stops taking a number would
//! leave the comparison without failing it.

use super::super::{catalog, defs};
use super::places::{Place, places};

/// A new key that takes a number or a length is added here.
const LISTED: [&str; 101] = [
    "AnchorOffset.x",
    "AnchorOffset.y",
    "Band.height",
    "Body.flow.gap",
    "BorderWidth.bottom",
    "BorderWidth.left",
    "BorderWidth.right",
    "BorderWidth.top",
    "BoxSpec.h",
    "BoxSpec.w",
    "BoxSpec.x",
    "BoxSpec.y",
    "CharGridSpec.cellSize",
    "CharGridSpec.charGap",
    "CharGridSpec.charsPerLine",
    "CharGridSpec.lineGap",
    "CharGridSpec.lines",
    "Column.width",
    "EdgeMapRepr.bottom",
    "EdgeMapRepr.left",
    "EdgeMapRepr.right",
    "EdgeMapRepr.top",
    "GridSpec.columnGap",
    "GridSpec.columns",
    "GridSpec.gap",
    "GridSpec.rowGap",
    "GridSpec.rows",
    "HeaderGroup.span",
    "InsetSpec.bottom",
    "InsetSpec.left",
    "InsetSpec.right",
    "InsetSpec.top",
    "Item.char_grid.rubySize",
    "Item.repeat_flow.gap",
    "Item.table.cellPadding",
    "Item.text.rubySize",
    "LineStyle.opacity",
    "LineStyle.width",
    "MarkBinding.equals",
    "OptBox.columnGap",
    "OptBox.columnSpan",
    "OptBox.columns",
    "OptBox.columns[]",
    "OptBox.flexGrow",
    "OptBox.gap",
    "OptBox.h",
    "OptBox.margin",
    "OptBox.margin.bottom",
    "OptBox.margin.left",
    "OptBox.margin.right",
    "OptBox.margin.top",
    "OptBox.maxHeight",
    "OptBox.maxWidth",
    "OptBox.minHeight",
    "OptBox.minWidth",
    "OptBox.padding",
    "OptBox.padding.bottom",
    "OptBox.padding.left",
    "OptBox.padding.right",
    "OptBox.padding.top",
    "OptBox.rowGap",
    "OptBox.rowSpan",
    "OptBox.rows",
    "OptBox.rows[]",
    "OptBox.w",
    "OptBox.x",
    "OptBox.y",
    "PageSize.h",
    "PageSize.w",
    "PageSpec.margin",
    "PageSpec.margin.bottom",
    "PageSpec.margin.left",
    "PageSpec.margin.right",
    "PageSpec.margin.top",
    "PointSpec.@x.x",
    "PointSpec.@x.y",
    "RowSpec.height",
    "RowSpec.minHeight",
    "Schema.enum[]",
    "Schema.maxItems",
    "Schema.maxLength",
    "Schema.maximum",
    "Schema.minItems",
    "Schema.minLength",
    "Schema.minimum",
    "Schema.precision",
    "Style.borderRadius",
    "Style.borderWidth",
    "Style.borderWidth.bottom",
    "Style.borderWidth.left",
    "Style.borderWidth.right",
    "Style.borderWidth.top",
    "Style.fontSize",
    "Style.letterSpacing",
    "Style.lineHeight",
    "Style.opacity",
    "TableHeaderSpec.height",
    "Template.version",
    "TextCombineUpright.digits",
    "TextMark.padding",
    "VisibleBinding.equals",
];

#[test]
fn these_places_take_a_number_or_a_length() {
    let catalog = catalog();
    let mut found: Vec<String> = places(defs(&catalog)).iter().map(Place::name).collect();
    found.sort();
    let missing: Vec<&str> = LISTED
        .into_iter()
        .filter(|name| !found.iter().any(|place| place == name))
        .collect();
    assert!(missing.is_empty(), "no longer take a number: {missing:?}");
    let added: Vec<&String> = found
        .iter()
        .filter(|place| !LISTED.contains(&place.as_str()))
        .collect();
    assert!(
        added.is_empty(),
        "take a number and are not in LISTED: {added:?}"
    );
    assert_eq!(found, LISTED);
}
