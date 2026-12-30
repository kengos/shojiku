//! The schema of a number of points.

use schemars::{JsonSchema, Schema, SchemaGenerator, json_schema};
use std::borrow::Cow;

/// A number that is a count of points and takes no unit: `4`, never `"4mm"`.
/// The schema of the keys the engine reads as an `f64` of points, and of the
/// one-number form of a border width, a margin and a padding. No value has
/// this type; the fields stay `f64`.
///
/// It says what the number measures (`x-shojiku-value-kind: points`), which
/// `"type": "number"` alone does not: a line height and a flex share are
/// numbers too.
pub struct Points;

impl JsonSchema for Points {
    fn schema_name() -> Cow<'static, str> {
        "Points".into()
    }

    fn json_schema(_generator: &mut SchemaGenerator) -> Schema {
        json_schema!({ "type": "number", "x-shojiku-value-kind": "points" })
    }
}
