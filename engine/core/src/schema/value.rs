//! The schema of the wire type that parses through `serde_json::Value`.
//!
//! It accepts a set of JSON shapes rather than a Rust shape, so the derive
//! would describe a newtype that never appears on the wire.

use crate::EqualsValue;
use schemars::{JsonSchema, Schema, SchemaGenerator, json_schema};
use std::borrow::Cow;

/// A form mark's `equals` predicate: a scalar the params value is compared
/// against by strict equality. Maps and sequences are parse errors — the
/// comparison is type-strict, so `"2"` never equals `2`.
impl JsonSchema for EqualsValue {
    fn schema_name() -> Cow<'static, str> {
        "EqualsValue".into()
    }

    fn json_schema(_generator: &mut SchemaGenerator) -> Schema {
        json_schema!({ "type": ["string", "number", "boolean"] })
    }
}
