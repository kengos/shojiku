//! `schema` — hand-written `JsonSchema` impls for the wire types whose
//! `Deserialize` is hand-written too.
//!
//! Every wire type in this crate carries
//! `#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]`, which is
//! correct exactly when serde's own derive is what parses it. Some types
//! parse through a hand-rolled `impl Deserialize` instead, and for those the
//! derive would describe the RUST shape while the parser accepts something
//! else — `Length` is `enum { Pt, Physical, Percent, Em, Rem }` in Rust and
//! `10` or `"10mm"` on the wire. A catalog that got those wrong would be
//! wrong about precisely the keys authors get wrong.
//!
//! So they are written here, out of the wire files: these impls in-file
//! would push `edges.rs` and `style/border.rs` past
//! the 300-line budget, while one `cfg_attr` line per type does not.
//!
//! Two shapes appear:
//!
//! - **forwarded** — the impl deserializes through an intermediate `*Repr`
//!   whose derived schema IS the accepted shape, so the schema delegates to
//!   it and cannot drift (`Length`, `PageSize`, `FlexBasis`, `GridTrack`);
//! - **hand-written** — the impl is a visitor with no single `Repr`, so the
//!   accepted forms are spelled out here and pinned by a test that feeds each
//!   declared form through the real `Deserialize`.
//!
//! What is deliberately NOT here is prose. Node-local `description` is the
//! annotation layer's job, authored per locale and merged at generation time;
//! these impls carry structure only.

use schemars::{JsonSchema, Schema, SchemaGenerator, json_schema};

mod border;
mod edges;
mod length;
mod point;
mod value;

pub(crate) use length::SpacingLength;

#[cfg(test)]
mod tests;

/// The four side keys the per-side map forms accept, in CSS order.
pub(crate) const SIDES: [&str; 4] = ["top", "right", "bottom", "left"];

/// A `{ top/right/bottom/left }` map of `side`, every key optional and
/// unknown keys rejected — the shape `style/border.rs`'s `visit_sides`
/// enforces by hand for all three border properties.
pub(crate) fn per_side_map(side: &Schema) -> Schema {
    let mut properties = serde_json::Map::new();
    for name in SIDES {
        properties.insert(name.to_string(), side.clone().to_value());
    }
    json_schema!({
        "type": "object",
        "properties": properties,
        "additionalProperties": false,
    })
}

/// A string that is a name: the schema of a hand-written read that checks
/// `template/name.rs`'s limit.
pub(crate) fn name() -> Schema {
    json_schema!({ "type": "string", "maxLength": crate::MAX_NAME_CHARS })
}

/// `propertyNames` of a map whose keys are names.
pub(crate) fn name_keys() -> serde_json::Value {
    serde_json::json!({ "maxLength": crate::MAX_NAME_CHARS })
}

/// The schema of `T` as a `$ref` into `$defs` (or inline, if `T` asks for
/// it) — how a type reaches another type's schema without copying it.
pub(crate) fn sub<T: JsonSchema>(generator: &mut SchemaGenerator) -> Schema {
    generator.subschema_for::<T>()
}
