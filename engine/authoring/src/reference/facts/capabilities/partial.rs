//! Capabilities that cover part of a key: one of its values, or its effect on
//! one kind of item. An engine that has the key may still lack these, so they
//! come on top of the `x-shojiku-capability` of the key itself.
//!
//! Nothing in this engine can show what an older one lacked. The rows follow
//! the comments beside each key in `crate::CAPABILITIES`' lists; the tests
//! hold the capability names, the values and the style keys to the ones that
//! exist.

use super::super::{Extension, ext};
use serde_json::{Map, Value, json};
use shojiku_core::StyleKey;

#[cfg(test)]
mod tests;

/// A choice by its `$defs` name, and the values an older engine refuses or
/// does not know, each with its capability. A row says what a value needs, not
/// where it is allowed: `auto` is a value of `box.margin` only, though
/// `EdgeValue` is also the shape of a padding and a page margin's sides.
pub const VALUES: [(&str, &[(&str, &str)]); 10] = [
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

/// A surface, the style keys an older engine ignores there, and the
/// capabilities that must ALL be present for the key to act. As in
/// [`super::super::effects`], a row on `spans` is about the text item's
/// `style:`. A table's rows are about the table's own `style:`, not a column's
/// or a header's, and what it does to text cells: a plain `text` in a `cell:`
/// column needs only the key's own capability.
pub const STYLE_KEYS: [(&str, &[KeyNeeds]); 9] = [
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
];

/// Every keyword these rows put into the catalog.
pub fn extensions() -> Vec<Extension> {
    let values = VALUES.iter().map(|(node, values)| {
        let by_value: Map<String, Value> = values
            .iter()
            .map(|(value, capability)| ((*value).to_string(), json!(capability)))
            .collect();
        ext(*node, "x-shojiku-value-capabilities", by_value.into())
    });
    let keys = STYLE_KEYS.iter().map(|(node, keys)| {
        let by_key: Map<String, Value> = keys
            .iter()
            .map(|(key, capabilities)| (key.as_str().to_string(), json!(capabilities)))
            .collect();
        ext(*node, "x-shojiku-style-capabilities", by_key.into())
    });
    values.chain(keys).collect()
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
