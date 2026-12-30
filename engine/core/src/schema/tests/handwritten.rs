//! The hand-written schemas, pinned against the real parser.
//!
//! Each case has BOTH clauses: every form the schema declares parses, and at
//! least one form it does not declare is refused. Only the first clause
//! catches a schema that is too NARROW; only the second catches one that is
//! too WIDE, and a catalog that is too wide is the one that teaches an agent
//! to emit input the engine rejects.

use super::{parses, pin, schema_of};
use crate::geometry::AnchorOffset;
use crate::schema::{InsetSpec, Points};
use crate::{
    Band, BorderColor, BorderStyle, BorderStyleKind, BorderWidth, EdgeValue, EqualsValue,
    LineStyle, OptBox, PageMargin, PointSpec, TextCombineUpright, TextDecoration, TrackSpec,
};
use serde_json::json;

#[test]
fn edge_value_takes_a_length_or_auto() {
    pin::<EdgeValue>(&["10", "\"5%\"", "\"2em\"", "auto"], &["{ a: 1 }", "[1]"]);
}

#[test]
fn equals_value_takes_scalars_only() {
    pin::<EqualsValue>(&["\"shipped\"", "5", "true"], &["[1]", "{ a: 1 }"]);
    let schema = schema_of::<EqualsValue>();
    assert_eq!(
        schema["type"],
        serde_json::json!(["string", "number", "boolean"])
    );
}

#[test]
fn text_combine_upright_takes_two_keywords_or_a_bounded_digits_map() {
    pin::<TextCombineUpright>(
        &["none", "all", "{ digits: 2 }", "{ digits: 4 }"],
        // Both ends of the range the schema states, plus a third keyword.
        &["{ digits: 1 }", "{ digits: 5 }", "upright"],
    );
}

#[test]
fn text_decoration_takes_a_keyword_or_both_lines_in_either_order() {
    pin::<TextDecoration>(
        &[
            "none",
            "underline",
            "line_through",
            "\"underline line_through\"",
            "\"line_through underline\"",
        ],
        &[
            "\"none underline\"",
            "\"underline underline\"",
            "overline",
            "\"\"",
        ],
    );
}

#[test]
fn border_width_takes_a_non_negative_number_or_a_side_map() {
    pin::<BorderWidth>(
        &["2", "0", "{ top: 1, left: 2 }"],
        // The schema says `minimum: 0` and the side keys are closed.
        &["-1", "{ top: -1 }", "{ topp: 1 }"],
    );
    let schema = schema_of::<BorderWidth>();
    let side = json!({ "$ref": "#/$defs/Points", "minimum": 0 });
    assert_eq!(schema["oneOf"][0], side);
    for name in ["top", "right", "bottom", "left"] {
        assert_eq!(schema["oneOf"][1]["properties"][name], side);
    }
}

/// `Points` is a type of the schema only, so it is held to the parser through
/// keys that name it: each takes a number and refuses a length string.
#[test]
fn a_number_of_points_takes_no_unit() {
    assert_eq!(
        schema_of::<Points>(),
        json!({ "type": "number", "x-shojiku-value-kind": "points" })
    );
    let points = json!({ "$ref": "#/$defs/Points" });
    let nullable = json!([points, { "type": "null" }]);
    assert_eq!(
        schema_of::<Band>()["properties"]["height"]["anyOf"],
        nullable
    );
    assert!(parses::<Band>("{ height: 4.5 }"));
    assert!(!parses::<Band>("{ height: \"4mm\" }"));
    assert_eq!(
        schema_of::<LineStyle>()["properties"]["width"]["anyOf"],
        nullable
    );
    assert!(parses::<LineStyle>("{ width: 2 }"));
    assert!(!parses::<LineStyle>("{ width: \"2pt\" }"));
    let offset = schema_of::<AnchorOffset>();
    assert_eq!(offset["properties"]["x"], points);
    assert_eq!(offset["properties"]["y"], points);
    assert_eq!(offset.get("required"), None, "both axes default to 0");
    assert!(parses::<AnchorOffset>("{ x: 4, y: -2 }"));
    assert!(!parses::<AnchorOffset>("{ x: \"4mm\" }"));
}

/// `InsetSpec` is a type of the schema only, so it is held to the parser
/// through `padding`: a number of points or a map of lengths, and no `auto`. A
/// `null` side is one left out.
#[test]
fn padding_takes_a_number_or_a_side_map_of_lengths() {
    let schema = schema_of::<InsetSpec>();
    let arms = schema["oneOf"].as_array().expect("InsetSpec is a oneOf");
    assert_eq!(arms.len(), 2, "a number arm and a map arm");
    assert_eq!(arms[0], json!({ "$ref": "#/$defs/Points" }));
    assert_eq!(arms[1]["additionalProperties"], json!(false));
    let sides = arms[1]["properties"].as_object().expect("the side keys");
    assert_eq!(sides.len(), 4);
    let side = json!({ "anyOf": [{ "$ref": "#/$defs/Length" }, { "type": "null" }] });
    for name in ["top", "right", "bottom", "left"] {
        assert_eq!(sides[name], side);
    }
    let padding = &schema_of::<OptBox>()["properties"]["padding"]["anyOf"];
    assert_eq!(padding[0], json!({ "$ref": "#/$defs/InsetSpec" }));
    for taken in [
        "4",
        "{ top: 4 }",
        "{ left: \"5%\", right: \"2em\" }",
        "{ top: null }",
        "{}",
    ] {
        assert!(
            parses::<OptBox>(&format!("{{ padding: {taken} }}")),
            "{taken}"
        );
    }
    for refused in ["\"4mm\"", "{ top: auto }", "{ topp: 4 }", "auto"] {
        assert!(
            !parses::<OptBox>(&format!("{{ padding: {refused} }}")),
            "{refused}"
        );
    }
    // A margin side still takes `auto`: the two forms differ in that alone.
    assert!(parses::<OptBox>("{ margin: { left: auto } }"));
}

#[test]
fn border_color_takes_a_string_or_a_side_map() {
    pin::<BorderColor>(
        &["\"#ff0000\"", "{ top: \"#000000\" }"],
        &["{ nope: \"#000000\" }", "5"],
    );
}

#[test]
fn border_style_takes_a_closed_keyword_set_or_a_side_map() {
    pin::<BorderStyle>(
        &["solid", "double", "dashed", "dotted", "{ top: dashed }"],
        &["groovy", "{ top: groovy }"],
    );
    // The keyword arm must reach the same closed set the per-side arm does.
    let schema = schema_of::<BorderStyle>();
    let arms = schema["oneOf"].as_array().expect("BorderStyle is a oneOf");
    assert_eq!(arms.len(), 2, "a keyword arm and a per-side map arm");
    let side = &arms[1]["properties"]["top"];
    assert_eq!(&arms[0], side, "both arms take the same keyword schema");
    assert_eq!(
        schema_of::<BorderStyleKind>()["enum"]
            .as_array()
            .expect("BorderStyleKind is a closed enum")
            .len(),
        4,
    );
}

/// `page.margin` is an `InsetSpec` under its own name.
#[test]
fn page_margin_takes_a_number_or_a_side_map() {
    assert_eq!(
        schema_of::<PageMargin>(),
        json!({ "$ref": "#/$defs/InsetSpec" })
    );
    pin::<PageMargin>(
        &["10", "{ top: 5 }", "{ top: null }"],
        // Negative and `auto` are rejected at parse; strings outright; the
        // positional array since 0.4.0.
        &["-1", "{ top: auto }", "\"10mm\"", "[1, 2, 3, 4]"],
    );
}

#[test]
fn track_spec_takes_a_whole_count_or_a_size_sequence() {
    pin::<TrackSpec>(
        &["3", "0", "[\"1fr\", \"30%\", 100]"],
        // The visitor refuses fractional counts and strings by name — which
        // is why the schema says `integer`, not `number`.
        &["1.5", "\"1fr\"", "-1"],
    );
}

#[test]
fn a_point_takes_coordinates_or_an_anchor_but_never_a_mix() {
    pin::<PointSpec>(
        &[
            "{ x: 0, y: 0 }",
            "{ x: \"50%\", y: \"2em\" }",
            "{ item: total }",
            "{ item: total, edge: left, offset: { x: 4, y: -2 } }",
        ],
        // The two arms are exclusive, both are complete-or-nothing, and an
        // unknown key is refused BY NAME — the guarantee the untagged enum
        // would have cost.
        &[
            "{ x: 0, item: total }",
            "{ x: 0 }",
            "{}",
            "{ item: total, edge: centre }",
            "{ x: 0, y: 0, z: 1 }",
        ],
    );
    // The schema states the two arms rather than forwarding the permissive
    // helper the parser reads through.
    let schema = schema_of::<PointSpec>();
    let arms = schema["oneOf"].as_array().expect("two arms");
    assert_eq!(arms.len(), 2);
    assert_eq!(arms[1]["required"][0], "item");
}
