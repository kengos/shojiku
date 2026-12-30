//! The value and style-key rows against the catalog and the registry: every
//! name they use exists, and the whole list is written out.

use super::*;
use crate::CAPABILITIES;
use crate::reference::CATALOG;
use crate::reference::address::locate;

/// The catalog as committed, one node of it.
fn node(address: &str) -> Value {
    let mut catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let defs = catalog["$defs"].as_object_mut().expect("$defs");
    locate(defs, address)
        .unwrap_or_else(|| panic!("no node `{address}`"))
        .clone()
}

/// Whether a form takes a weight of `fr`, whose number is the author's, so
/// that only the unit can be named.
fn is_weight(arm: &Value) -> bool {
    arm["pattern"].as_str().is_some_and(|pattern| {
        let pattern = regex_lite::Regex::new(pattern).expect("a catalog pattern compiles");
        pattern.is_match("1fr")
    })
}

/// The values a choice lists, however the shape spells them.
fn choices(shape: &Value) -> Vec<Value> {
    let arms = shape["oneOf"].as_array().cloned().unwrap_or_default();
    [vec![shape.clone()], arms]
        .concat()
        .iter()
        .flat_map(|arm| {
            let listed = arm["enum"].as_array().cloned().unwrap_or_default();
            let one = arm.get("const").cloned();
            let weight = is_weight(arm).then(|| json!("fr"));
            listed.into_iter().chain(one).chain(weight)
        })
        .collect()
}

#[test]
fn every_row_names_a_value_or_key_that_exists_and_a_declared_capability() {
    for (shape, values) in VALUES {
        let choices = choices(&node(shape));
        for (value, _) in values {
            assert!(choices.contains(&json!(value)), "{shape} has no `{value}`");
        }
    }
    for (surface, keys) in STYLE_KEYS {
        // `spans` has no style of its own; its rows are about the text item's.
        let styled = surface.trim_end_matches(".spans");
        let taken = node(styled)["x-shojiku-style-keys"].clone();
        for (key, _) in keys {
            let taken = taken.as_array().expect("the surface is styled");
            assert!(taken.contains(&json!(key.as_str())), "{surface} {key:?}");
        }
    }
    for capability in named() {
        assert!(CAPABILITIES.contains(&capability), "`{capability}`");
    }
}

/// The choices with no row in [`VALUES`]. No comment in the capability lists
/// says that one of their values came later.
const NO_LATER_VALUE: [&str; 25] = [
    "AnchorEdge",
    "BindingScope",
    "BreakBefore",
    "ColumnType",
    "EcLevel",
    "EmptyBehavior",
    "FlexBasis",
    "FlexDirection",
    "FontStyle",
    "FontWeight",
    "GridDirection",
    "HangingPunctuation",
    "JustifyContent",
    "KinsokuMode",
    "Markup",
    "NamedFormatKind",
    "Orientation",
    "Overflow",
    "Repeat",
    "SchemaType",
    "TextAlign",
    "TextOrientation",
    "TextSpacingTrim",
    "VerticalAlign",
    "WritingMode",
];

/// A new choice has to be placed: it has a later value, or it has none.
#[test]
fn every_choice_is_in_one_of_the_two_lists() {
    let catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let defs = catalog["$defs"].as_object().expect("$defs");
    let mut found: Vec<&str> = defs
        .iter()
        .filter(|(_, shape)| !choices(shape).is_empty())
        .map(|(name, _)| name.as_str())
        .collect();
    let mut placed: Vec<&str> = VALUES.iter().map(|(name, _)| *name).collect();
    placed.extend(NO_LATER_VALUE);
    found.sort_unstable();
    placed.sort_unstable();
    assert_eq!(found, placed);
}

/// The values each choice in [`VALUES`] had from the start. With the later ones
/// they are all there are, so a new value has to be placed too.
#[test]
fn every_value_of_a_choice_with_later_ones_is_an_older_or_a_later_one() {
    let older = json!({
        "AlignItems": ["start", "center", "end", "stretch"],
        "BorderStyleKind": ["solid", "double"],
        "BoxType": ["flex"],
        "EdgeValue": [],
        "GridTrack": [],
        "ImageFit": ["contain", "stretch"],
        "LineBreak": ["normal", "anywhere"],
        "PageSize": ["A4", "Letter"],
        "TextCombineUpright": ["none"],
        "TextDecoration": ["none", "underline", "line_through"],
        "TextOverflow": ["visible", "shrink", "ellipsis"],
    });
    for (shape, later) in VALUES {
        let mut placed = older[shape].as_array().expect(shape).clone();
        placed.extend(later.iter().map(|(value, _)| json!(value)));
        let mut found = choices(&node(shape));
        for values in [&mut placed, &mut found] {
            values.sort_by_key(Value::to_string);
        }
        assert_eq!(found, placed, "{shape}");
    }
}

/// What an older engine lacked cannot be read from this one, so the rows are
/// written out here for a change to one of them to be deliberate.
#[test]
fn the_rows_are_these() {
    let rows: Vec<(String, &str, Value)> = extensions()
        .into_iter()
        .map(|e| (e.node, e.keyword, e.value))
        .collect();
    let of = |keyword: &'static str, rows: Value| -> Vec<(String, &'static str, Value)> {
        let rows = rows.as_array().expect("pairs").clone();
        rows.iter()
            .map(|row| {
                (
                    row[0].as_str().expect("a node").to_string(),
                    keyword,
                    row[1].clone(),
                )
            })
            .collect()
    };
    let values = of(
        "x-shojiku-value-capabilities",
        json!([
            ["AlignItems", { "baseline": "box.alignItems.baseline" }],
            ["BorderStyleKind", {
                "dashed": "style.borderStyle.dashed_dotted",
                "dotted": "style.borderStyle.dashed_dotted",
            }],
            ["BoxType", { "grid": "box.grid" }],
            ["EdgeValue", { "auto": "margin.auto" }],
            ["GridTrack", { "fr": "grid.fr", "auto": "grid.auto" }],
            ["ImageFit", { "cover": "image.fit.cover_none", "none": "image.fit.cover_none" }],
            ["LineBreak", {
                "strict": "style.lineBreak.strict_loose",
                "loose": "style.lineBreak.strict_loose",
            }],
            ["PageSize", {
                "A3": "page.size.presets", "A5": "page.size.presets",
                "B4": "page.size.presets", "B5": "page.size.presets",
                "Legal": "page.size.presets", "Tabloid": "page.size.presets",
            }],
            ["TextCombineUpright", { "all": "style.textCombineUpright.all" }],
            ["TextDecoration", {
                "underline line_through": "style.textDecoration.combined",
                "line_through underline": "style.textDecoration.combined",
            }],
            ["TextOverflow", { "clip": "style.textOverflow.clip" }],
        ]),
    );
    let surfaces = "style.writingMode.surfaces";
    let combined_later = json!({
        "writingMode": [surfaces],
        "textOrientation": [surfaces],
        "textCombineUpright": ["style.textCombineUpright.all", surfaces],
    });
    let fill = "table.headerGroups.style.fill";
    let body_row = json!({
        "verticalAlign": ["table.style.verticalAlign"],
        "writingMode": [surfaces],
        "textOrientation": [surfaces],
        "textCombineUpright": [surfaces],
    });
    let keys = of(
        "x-shojiku-style-capabilities",
        json!([
            ["Item.text.spans", combined_later],
            ["Item.table", {
                "verticalAlign": ["table.style.verticalAlign"],
                "writingMode": [surfaces],
                "textOrientation": [surfaces],
                "textCombineUpright": [surfaces],
            }],
            ["Item.page_number", {
                "writingMode": [surfaces],
                "textOrientation": [surfaces],
                "textCombineUpright": [surfaces],
            }],
            ["Item.image", {
                "backgroundColor": ["style.backgroundColor.box"],
                "opacity": ["image.opacity"],
            }],
            ["Item.container", { "backgroundColor": ["style.backgroundColor.box"] }],
            ["ContainerItem", { "backgroundColor": ["style.backgroundColor.box"] }],
            ["Item.list", combined_later],
            ["Item.char_grid", { "textAlign": ["char_grid.textAlign"] }],
            ["Span", {
                "textCombineUpright": ["style.textCombineUpright.all", surfaces],
            }],
            ["TableHeaderSpec.style", {
                "verticalAlign": ["table.header.style.verticalAlign"],
                "writingMode": [surfaces],
                "textOrientation": [surfaces],
                "textCombineUpright": [surfaces],
            }],
            ["HeaderGroup.style", {
                "verticalAlign": ["table.header.style.verticalAlign"],
                "writingMode": [surfaces],
                "textOrientation": [surfaces],
                "textCombineUpright": [surfaces],
                "backgroundColor": [fill],
                "borderWidth": [fill],
                "borderColor": [fill],
                "borderStyle": [fill],
                "borderRadius": [fill],
            }],
            ["RowSpec.style", body_row],
            ["RowSpec.alternateStyle", body_row],
            ["RowConditionalStyle.style", body_row],
            ["Column.style", {
                "writingMode": [surfaces],
                "textOrientation": [surfaces],
                "textCombineUpright": [surfaces],
            }],
            ["Column.cell", { "verticalAlign": ["table.header.style.verticalAlign"] }],
        ]),
    );
    assert_eq!(rows, [values, keys].concat());
}

/// The rows of a column by what its cells hold. The ones of a column of text
/// and of a `cell:` column are also in the list above, on their nodes.
#[test]
fn the_rows_of_a_column_are_these() {
    use shojiku_core::facts::ColumnContent;
    let surfaces = "style.writingMode.surfaces";
    let label = json!({ "verticalAlign": ["table.header.style.verticalAlign"] });
    let expected = [
        json!({
            "writingMode": [surfaces],
            "textOrientation": [surfaces],
            "textCombineUpright": [surfaces],
        }),
        label.clone(),
        label.clone(),
        label,
    ];
    assert_eq!(
        ColumnContent::ALL.map(|content| by_key(column_needs(content))),
        expected
    );
}
