//! Capabilities that cover part of a key: one of its values, its effect on one
//! kind of item or layer of a table, or one of the layers it is looked up on. An engine that has the key may still lack these, so they
//! come on top of the `x-shojiku-capability` of the key itself.
//!
//! Nothing in this engine can show what an older one lacked. The rows follow
//! the comments beside each key in `crate::CAPABILITIES`' lists; the tests
//! hold the capability names, the values and the style keys to the ones that
//! exist.

use super::super::{Extension, ext};
use serde_json::{Map, Value, json};
use shojiku_core::StyleKey;
use shojiku_core::facts::{ColumnContent, Layer};

#[cfg(test)]
mod tests;

/// A choice by its `$defs` name, and the values an older engine refuses or
/// does not know, each with its capability. A row says what a value needs, not
/// where it is allowed: `auto` is a value of `box.margin` only, though
/// `EdgeValue` is also the shape of a padding and a page margin's sides. A
/// `GridTrack` of `fr` is any weight (`2fr`), named by its unit. Its `auto`
/// needs `grid.auto` in `columns` and in `rows` alike: the two share one parser,
/// and an engine without the capability refuses the word in either.
pub const VALUES: [(&str, &[(&str, &str)]); 11] = [
    ("AlignItems", &[("baseline", "box.alignItems.baseline")]),
    (
        "BorderStyleKind",
        &[
            ("dashed", "style.borderStyle.dashed_dotted"),
            ("dotted", "style.borderStyle.dashed_dotted"),
        ],
    ),
    ("BoxType", &[("grid", "box.grid")]),
    ("EdgeValue", &[("auto", "margin.auto")]),
    ("GridTrack", &[("fr", "grid.fr"), ("auto", "grid.auto")]),
    (
        "ImageFit",
        &[
            ("cover", "image.fit.cover_none"),
            ("none", "image.fit.cover_none"),
        ],
    ),
    (
        "LineBreak",
        &[
            ("strict", "style.lineBreak.strict_loose"),
            ("loose", "style.lineBreak.strict_loose"),
        ],
    ),
    (
        "PageSize",
        &[
            ("A3", "page.size.presets"),
            ("A5", "page.size.presets"),
            ("B4", "page.size.presets"),
            ("B5", "page.size.presets"),
            ("Legal", "page.size.presets"),
            ("Tabloid", "page.size.presets"),
        ],
    ),
    (
        "TextCombineUpright",
        &[("all", "style.textCombineUpright.all")],
    ),
    (
        "TextDecoration",
        &[
            ("underline line_through", "style.textDecoration.combined"),
            ("line_through underline", "style.textDecoration.combined"),
        ],
    ),
    ("TextOverflow", &[("clip", "style.textOverflow.clip")]),
];

/// A style key and the capabilities it needs on one surface.
pub type KeyNeeds = (StyleKey, &'static [&'static str]);

/// Vertical text in `spans`, a `list`, a table's text cells and a
/// `page_number`.
const SURFACES: &str = "style.writingMode.surfaces";

/// The keys of vertical text on `spans` and a `list`. The comment on
/// `style.textCombineUpright.all` names these two as surfaces that began to
/// combine digits with it; it names neither a table's text cells nor a
/// `page_number`, so those rows ask for [`SURFACES`] alone.
const VERTICAL_COMBINED_LATER: [KeyNeeds; 3] = [
    (StyleKey::WritingMode, &[SURFACES]),
    (StyleKey::TextOrientation, &[SURFACES]),
    (
        StyleKey::TextCombineUpright,
        &["style.textCombineUpright.all", SURFACES],
    ),
];

/// A `verticalAlign` on the header row, on a header group, and on a column for
/// its label.
const HEADER_ALIGN: KeyNeeds = (
    StyleKey::VerticalAlign,
    &["table.header.style.verticalAlign"],
);

/// The keys of vertical text in a table's text cells and labels, whichever
/// layer of the table writes them.
const WRITING_MODE: KeyNeeds = (StyleKey::WritingMode, &[SURFACES]);
const TEXT_ORIENTATION: KeyNeeds = (StyleKey::TextOrientation, &[SURFACES]);
const TEXT_COMBINE: KeyNeeds = (StyleKey::TextCombineUpright, &[SURFACES]);

/// A header group's own fill and border over the band of its row.
const GROUP_FILL: &[&str] = &["table.headerGroups.style.fill"];

/// A layer of the body row.
const ROW: [KeyNeeds; 4] = [
    (StyleKey::VerticalAlign, &["table.style.verticalAlign"]),
    WRITING_MODE,
    TEXT_ORIENTATION,
    TEXT_COMBINE,
];

/// The rows of a column's `style:` by what its cells hold. A body cell has
/// read its column's own `verticalAlign` all along, so a column of text has no
/// row for it, though its label came to read it with
/// `table.header.style.verticalAlign`. In the other columns only the label
/// reads it.
pub const fn column_needs(content: ColumnContent) -> &'static [KeyNeeds] {
    match content {
        ColumnContent::Text => &[WRITING_MODE, TEXT_ORIENTATION, TEXT_COMBINE],
        ColumnContent::QrCode | ColumnContent::Image | ColumnContent::Cell => &[HEADER_ALIGN],
    }
}

/// The capabilities a layer needs before `key` is looked up on it, all of them;
/// `None` where every engine looks there.
pub fn layer_needs(layer: Layer, key: StyleKey) -> Option<&'static [&'static str]> {
    match (layer, key) {
        (Layer::Row | Layer::Table, StyleKey::VerticalAlign) => {
            Some(&["table.style.verticalAlign"])
        }
        (Layer::Header, StyleKey::VerticalAlign) => Some(HEADER_ALIGN.1),
        _ => None,
    }
}

/// A surface, the style keys an older engine ignores there, and the
/// capabilities that must ALL be present for the key to act. As in
/// [`super::super::effects`], a row on `spans` is about the text item's
/// `style:`. The rows of a table and its layers are about their own `style:` and
/// what it does to text cells and labels: a plain `text` in a `cell:` column
/// needs only the key's own capability. The rows of a column are
/// [`column_needs`]'s; the ones for a `type` other than `text` are written
/// under `x-shojiku-style-when`.
pub const STYLE_KEYS: [(&str, &[KeyNeeds]); 16] = [
    ("Item.text.spans", &VERTICAL_COMBINED_LATER),
    (
        "Item.table",
        &[
            (StyleKey::VerticalAlign, &["table.style.verticalAlign"]),
            (StyleKey::WritingMode, &[SURFACES]),
            (StyleKey::TextOrientation, &[SURFACES]),
            (StyleKey::TextCombineUpright, &[SURFACES]),
        ],
    ),
    (
        "Item.page_number",
        &[
            (StyleKey::WritingMode, &[SURFACES]),
            (StyleKey::TextOrientation, &[SURFACES]),
            (StyleKey::TextCombineUpright, &[SURFACES]),
        ],
    ),
    (
        "Item.image",
        &[
            (StyleKey::BackgroundColor, &["style.backgroundColor.box"]),
            (StyleKey::Opacity, &["image.opacity"]),
        ],
    ),
    (
        "Item.container",
        &[(StyleKey::BackgroundColor, &["style.backgroundColor.box"])],
    ),
    (
        "ContainerItem",
        &[(StyleKey::BackgroundColor, &["style.backgroundColor.box"])],
    ),
    ("Item.list", &VERTICAL_COMBINED_LATER),
    (
        "Item.char_grid",
        &[(StyleKey::TextAlign, &["char_grid.textAlign"])],
    ),
    (
        "Span",
        &[(
            StyleKey::TextCombineUpright,
            &["style.textCombineUpright.all", SURFACES],
        )],
    ),
    (
        "TableHeaderSpec.style",
        &[HEADER_ALIGN, WRITING_MODE, TEXT_ORIENTATION, TEXT_COMBINE],
    ),
    (
        "HeaderGroup.style",
        &[
            HEADER_ALIGN,
            WRITING_MODE,
            TEXT_ORIENTATION,
            TEXT_COMBINE,
            (StyleKey::BackgroundColor, GROUP_FILL),
            (StyleKey::BorderWidth, GROUP_FILL),
            (StyleKey::BorderColor, GROUP_FILL),
            (StyleKey::BorderStyle, GROUP_FILL),
            (StyleKey::BorderRadius, GROUP_FILL),
        ],
    ),
    ("RowSpec.style", &ROW),
    ("RowSpec.alternateStyle", &ROW),
    ("RowConditionalStyle.style", &ROW),
    ("Column.style", column_needs(ColumnContent::Text)),
    ("Column.cell", column_needs(ColumnContent::Cell)),
];

/// The keyword of [`STYLE_KEYS`].
pub const KEY_CAPABILITIES: &str = "x-shojiku-style-capabilities";

/// Every keyword these rows put into the catalog.
pub fn extensions() -> Vec<Extension> {
    let values = VALUES.iter().map(|(node, values)| {
        let by_value: Map<String, Value> = values
            .iter()
            .map(|(value, capability)| ((*value).to_string(), json!(capability)))
            .collect();
        ext(*node, "x-shojiku-value-capabilities", by_value.into())
    });
    let keys = STYLE_KEYS
        .iter()
        .map(|(node, keys)| ext(*node, KEY_CAPABILITIES, by_key(keys)));
    values.chain(keys).collect()
}

/// The value of [`KEY_CAPABILITIES`] for one surface's rows.
pub fn by_key(keys: &[KeyNeeds]) -> Value {
    let by_key: Map<String, Value> = keys
        .iter()
        .map(|(key, capabilities)| (key.as_str().to_string(), json!(capabilities)))
        .collect();
    by_key.into()
}

/// Every capability a row names, for the check that each declared one has a
/// place.
#[cfg(test)]
pub fn named() -> impl Iterator<Item = &'static str> {
    let values = VALUES
        .iter()
        .flat_map(|(_, values)| values.iter().map(|(_, capability)| *capability));
    let keys = STYLE_KEYS
        .iter()
        .flat_map(|(_, keys)| keys.iter())
        .flat_map(|(_, capabilities)| capabilities.iter().copied());
    values.chain(keys)
}
