//! Schemas for the per-side border properties, `textCombineUpright` and
//! `textDecoration`.
//!
//! All three border properties share one hand-rolled map visitor
//! (`style/border.rs`'s `visit_sides`): every side optional, unknown side
//! keys rejected by name. [`super::per_side_map`] is that shape.

use super::{Points, name, per_side_map, sub};
use crate::{
    BorderColor, BorderStyle, BorderStyleKind, BorderWidth, TextCombineUpright, TextDecoration,
};
use schemars::{JsonSchema, Schema, SchemaGenerator, json_schema};
use std::borrow::Cow;

/// `borderWidth`: a non-negative number of points, or a per-side map of
/// them.
impl JsonSchema for BorderWidth {
    fn schema_name() -> Cow<'static, str> {
        "BorderWidth".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        let mut side = sub::<Points>(generator);
        side.insert("minimum".into(), 0.into());
        let map = per_side_map(&side).to_value();
        json_schema!({ "oneOf": [side, map] })
    }
}

/// `borderColor`: a `#rrggbb` string, or a per-side map of them. The
/// visitor takes any string within the length limit; colour syntax is
/// validated later, so the schema does not claim a pattern it does not
/// enforce.
impl JsonSchema for BorderColor {
    fn schema_name() -> Cow<'static, str> {
        "BorderColor".into()
    }

    fn json_schema(_generator: &mut SchemaGenerator) -> Schema {
        let side = name();
        let map = per_side_map(&side).to_value();
        json_schema!({ "oneOf": [side, map] })
    }
}

/// `borderStyle`: one [`BorderStyleKind`] keyword, or a per-side map of
/// them. Both arms reach the same closed keyword set.
impl JsonSchema for BorderStyle {
    fn schema_name() -> Cow<'static, str> {
        "BorderStyle".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        let kind = sub::<BorderStyleKind>(generator);
        let map = per_side_map(&kind).to_value();
        json_schema!({ "oneOf": [kind.to_value(), map] })
    }
}

/// `textCombineUpright`: the keywords `none` / `all`, or a
/// `{ digits: 2..=4 }` map. The bound is the parser's — `digits_form`
/// refuses anything outside it — so the schema states the range rather than
/// deferring to the map form's bare `u8` field.
impl JsonSchema for TextCombineUpright {
    fn schema_name() -> Cow<'static, str> {
        "TextCombineUpright".into()
    }

    fn json_schema(_generator: &mut SchemaGenerator) -> Schema {
        json_schema!({
            "oneOf": [
                { "enum": ["none", "all"] },
                {
                    "type": "object",
                    "properties": {
                        "digits": { "type": "integer", "minimum": 2, "maximum": 4 },
                    },
                    "required": ["digits"],
                    "additionalProperties": false,
                },
            ],
        })
    }
}

/// `textDecoration`: one keyword, or both lines as one string in either
/// order (`style/decoration.rs`). The parser also takes extra whitespace
/// between the two tokens; the schema states the single-space spellings.
impl JsonSchema for TextDecoration {
    fn schema_name() -> Cow<'static, str> {
        "TextDecoration".into()
    }

    fn json_schema(_generator: &mut SchemaGenerator) -> Schema {
        json_schema!({
            "enum": [
                "none",
                "underline",
                "line_through",
                "underline line_through",
                "line_through underline",
            ],
        })
    }
}
