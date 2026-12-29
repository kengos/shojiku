//! The keywords about style keys, written out for the nodes of a table and a
//! few of the other surfaces.

use super::super::extensions;
use crate::reference::CATALOG;
use serde_json::{Map, Value, json};

/// Every `x-shojiku-` keyword about style keys that the tables put on `node`.
fn words(node: &str) -> Value {
    const ABOUT_STYLE: [&str; 6] = [
        "x-shojiku-style-keys",
        "x-shojiku-holds-content",
        "x-shojiku-initial-overrides",
        "x-shojiku-style-capabilities",
        "x-shojiku-style-effective-when",
        "x-shojiku-style-below",
    ];
    let catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let words: Map<String, Value> = extensions(&catalog)
        .into_iter()
        .filter(|e| e.node == node)
        .filter(|e| ABOUT_STYLE.contains(&e.keyword) || e.keyword == "x-shojiku-style-when")
        .map(|e| (e.keyword.to_string(), e.value))
        .collect();
    Value::Object(words)
}

/// The 14 keys that inherit.
const INHERITED: [&str; 14] = [
    "fontSize",
    "fontFamily",
    "lineHeight",
    "color",
    "textAlign",
    "lineBreak",
    "textSpacingTrim",
    "hangingPunctuation",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "writingMode",
    "textOrientation",
    "textCombineUpright",
];

/// `x-shojiku-style-below` with one row for every inherited key.
fn inherited_from(row: &Value) -> Map<String, Value> {
    INHERITED
        .iter()
        .map(|key| ((*key).to_string(), json!([row])))
        .collect()
}

/// A row of `verticalAlign`, with what each of its layers needs.
fn aligned(part: &str, layers: &[&str]) -> Value {
    let needs: Map<String, Value> = layers
        .iter()
        .map(|layer| {
            let capability = match *layer {
                "header" => "table.header.style.verticalAlign",
                _ => "table.style.verticalAlign",
            };
            ((*layer).to_string(), json!([capability]))
        })
        .collect();
    json!({ "part": part, "layers": layers, "needs": needs })
}

fn with(mut map: Map<String, Value>, more: Value) -> Value {
    map.extend(more.as_object().expect("a map").clone());
    Value::Object(map)
}

/// The style keys less `missing`, in the order of the fields.
fn all_but(missing: &[&str]) -> Value {
    let keys = shojiku_core::StyleKey::ALL.iter().map(|key| key.as_str());
    keys.filter(|key| !missing.contains(key)).collect()
}

const SURFACES: &str = "style.writingMode.surfaces";

#[test]
fn a_header_row_and_a_header_group_say_this() {
    let horizontal = json!({ "verticalAlign": { "writingMode": "horizontal_tb" } });
    let below = with(
        inherited_from(&json!({ "part": "own", "layers": ["table", "outer", "defaults"] })),
        json!({ "verticalAlign": [aligned("own", &["table"])] }),
    );
    let mut expected = json!({
        "x-shojiku-style-keys": all_but(&["overflow"]),
        "x-shojiku-initial-overrides": {
            "verticalAlign": "middle", "backgroundColor": "#ededed",
        },
        "x-shojiku-style-capabilities": {
            "verticalAlign": ["table.header.style.verticalAlign"],
            "writingMode": [SURFACES],
            "textOrientation": [SURFACES],
            "textCombineUpright": [SURFACES],
        },
        "x-shojiku-style-effective-when": horizontal,
        "x-shojiku-style-below": below,
    });
    assert_eq!(words("TableHeaderSpec.style"), expected);
    for key in [
        "backgroundColor",
        "borderWidth",
        "borderColor",
        "borderStyle",
        "borderRadius",
    ] {
        expected["x-shojiku-style-capabilities"][key] = json!(["table.headerGroups.style.fill"]);
    }
    assert_eq!(words("HeaderGroup.style"), expected);
}

#[test]
fn a_body_row_and_the_layers_over_it_say_this() {
    let mut expected = json!({
        "x-shojiku-style-keys": all_but(&["overflow", "textOverflow", "textDecoration"]),
        "x-shojiku-holds-content": true,
        "x-shojiku-initial-overrides": { "verticalAlign": "middle" },
        "x-shojiku-style-capabilities": {
            "verticalAlign": ["table.style.verticalAlign"],
            "writingMode": [SURFACES],
            "textOrientation": [SURFACES],
            "textCombineUpright": [SURFACES],
        },
        "x-shojiku-style-below": with(
            inherited_from(&json!({ "part": "body", "layers": ["table", "outer", "defaults"] })),
            json!({ "verticalAlign": [aligned("body", &["table"])] }),
        ),
    });
    assert_eq!(words("RowSpec.style"), expected);
    let band = json!([{ "part": "own", "layers": ["row"] }]);
    expected["x-shojiku-style-below"] = with(
        inherited_from(&json!({ "part": "body", "layers": ["row", "table", "outer", "defaults"] })),
        json!({
            "verticalAlign": [aligned("body", &["row", "table"])],
            "backgroundColor": band,
            "borderWidth": band,
            "borderColor": band,
            "borderStyle": band,
            "borderRadius": band,
            "opacity": band,
        }),
    );
    for node in ["RowSpec.alternateStyle", "RowConditionalStyle.style"] {
        assert_eq!(words(node), expected, "{node}");
    }
}

/// `style` is about a column of text, `cell` about the column's style where it
/// has a `cell:`, and `type` about the two kinds of cell that hold no text.
#[test]
fn a_column_says_this_for_each_thing_its_cells_hold() {
    let label = json!({ "part": "label", "layers": ["header", "table", "outer", "defaults"] });
    let label_align = aligned("label", &["header", "table"]);
    let from_row =
        |part: &str| json!({ "part": part, "layers": ["row", "table", "outer", "defaults"] });
    let text = json!({
        "x-shojiku-style-keys": all_but(&["overflow"]),
        "x-shojiku-initial-overrides": { "verticalAlign": "middle" },
        "x-shojiku-style-capabilities": {
            "writingMode": [SURFACES],
            "textOrientation": [SURFACES],
            "textCombineUpright": [SURFACES],
        },
        "x-shojiku-style-below": with(
            inherited_from(&from_row("body")),
            json!({
                "textAlign": [from_row("body"), label],
                "verticalAlign": [aligned("body", &["row", "table"]), label_align],
            }),
        ),
    });
    assert_eq!(words("Column.style"), text);
    let label_only = json!({ "verticalAlign": ["table.header.style.verticalAlign"] });
    let cell = json!({
        "x-shojiku-style-keys": [
            "fontSize", "fontFamily", "lineHeight", "color", "textAlign", "verticalAlign",
            "lineBreak", "textSpacingTrim", "hangingPunctuation", "fontWeight", "fontStyle",
            "letterSpacing", "writingMode", "textOrientation", "textCombineUpright",
        ],
        "x-shojiku-holds-content": true,
        "x-shojiku-initial-overrides": { "verticalAlign": "middle" },
        "x-shojiku-style-capabilities": label_only,
        "x-shojiku-style-below": with(
            inherited_from(&from_row("content")),
            json!({
                "textAlign": [from_row("content"), label],
                "verticalAlign": [label_align],
            }),
        ),
    });
    assert_eq!(words("Column.cell"), cell);
    let no_text = json!({
        "x-shojiku-style-keys": [
            "textAlign", "verticalAlign", "backgroundColor", "borderWidth", "borderColor",
            "borderStyle", "borderRadius", "opacity",
        ],
        "x-shojiku-initial-overrides": { "verticalAlign": "middle" },
        "x-shojiku-style-capabilities": label_only,
        "x-shojiku-style-below": { "textAlign": [label], "verticalAlign": [label_align] },
    });
    assert_eq!(
        words("Column.type"),
        json!({ "x-shojiku-style-when": { "qr_code": no_text, "image": no_text } })
    );
}

/// `Column.style` is about a column of `text`, and every other `type` has its
/// words under `x-shojiku-style-when`: a new `type` cannot be left to read as
/// a column of text.
#[test]
fn every_column_type_is_text_or_has_its_own_words() {
    let catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let mut types = catalog["$defs"]["ColumnType"]["enum"].clone();
    let types = types.as_array_mut().expect("a list of values");
    let own = words("Column.type")["x-shojiku-style-when"].clone();
    let mut named: Vec<Value> = vec![json!("text")];
    named.extend(
        own.as_object()
            .expect("a map")
            .keys()
            .map(|name| json!(name)),
    );
    for names in [&mut *types, &mut named] {
        names.sort_by_key(Value::to_string);
    }
    assert_eq!(*types, named);
}

/// The layers of the surfaces outside a table; a key with none is left out, and
/// a surface with none at all has no such keyword.
#[test]
fn the_other_surfaces_say_what_they_read_next() {
    let below = |node: &str| words(node)["x-shojiku-style-below"].clone();
    let outer = inherited_from(&json!({ "part": "own", "layers": ["outer", "defaults"] }));
    for node in ["Item.container", "ContainerItem", "Item.table"] {
        assert_eq!(below(node), Value::Object(outer.clone()), "{node}");
    }
    let mut grid = below("Item.char_grid");
    let taken = grid.as_object_mut().expect("a map");
    assert_eq!(taken.remove("fontSize"), None);
    assert_eq!(taken.remove("textAlign"), None);
    assert_eq!(
        taken["color"],
        json!([{ "part": "own", "layers": ["outer", "defaults"] }])
    );
    let span = below("Span");
    assert_eq!(
        span["fontSize"],
        json!([{ "part": "run", "layers": ["textItem", "outer", "defaults"] }])
    );
    assert_eq!(
        span["textDecoration"],
        json!([{ "part": "run", "layers": ["textItem"] }])
    );
    for node in ["Item.rect", "TextMark", "TemplateDefaults.style"] {
        assert!(words(node)["x-shojiku-style-keys"].is_array());
        assert_eq!(below(node), Value::Null, "{node}");
    }
}
