//! Schemas for the edge/page geometry wire types.
//!
//! `EdgeSpec` and `PageMargin` share the "number for all sides, or a
//! per-side map" shape and both refuse strings outright — the visitors say
//! so in their own error messages, so the schema must not offer a string
//! arm. They differ in a side: a margin's takes `auto`, and a padding's and
//! a page margin's do not ([`InsetSpec`]).

use super::{PageLength, Points, per_side_map, sub};
use crate::edges::EdgeMapRepr;
use crate::{EdgeSpec, EdgeValue, Length, PageMargin, PageSize};
use schemars::{JsonSchema, Schema, SchemaGenerator, json_schema};
use std::borrow::Cow;

/// A side of a margin: a length, or the keyword `auto`. A side of a padding
/// or of a page margin takes no `auto` and is a [`Length`] ([`InsetSpec`]).
impl JsonSchema for EdgeValue {
    fn schema_name() -> Cow<'static, str> {
        "EdgeValue".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        let length = sub::<Length>(generator).to_value();
        json_schema!({
            "oneOf": [
                length,
                { "const": "auto" },
            ],
        })
    }
}

/// `margin`: a bare number of points (all sides) or a
/// `{ top/right/bottom/left }` mapping. The map arm forwards to
/// [`EdgeMapRepr`], which is what the visitor's `visit_map` parses through.
impl JsonSchema for EdgeSpec {
    fn schema_name() -> Cow<'static, str> {
        "EdgeSpec".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        let number = sub::<Points>(generator).to_value();
        let map = sub::<EdgeMapRepr>(generator).to_value();
        json_schema!({ "oneOf": [number, map] })
    }
}

/// An [`EdgeSpec`] without `auto`: the schema of `padding` and of
/// `page.margin`, whose parsers (`deserialize_padding`, `PageMargin`) refuse
/// an `auto` side. Each side is a [`Length`] and not an [`EdgeValue`], or
/// `null`, which both read as a side left out, as a margin does. No value has
/// this type; the fields stay what they are.
///
/// Both parsers also refuse a negative side — a bound on the value, which
/// this shape does not carry; `reference/facts/limits.rs` in
/// `shojiku-authoring` writes it.
pub struct InsetSpec;

impl JsonSchema for InsetSpec {
    fn schema_name() -> Cow<'static, str> {
        "InsetSpec".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        let number = sub::<Points>(generator).to_value();
        let map = per_side_map(&sub::<Option<Length>>(generator)).to_value();
        json_schema!({ "oneOf": [number, map] })
    }
}

/// `page.margin`: an [`InsetSpec`], under the name it has always had in the
/// catalog. A reference, so the two cannot come apart.
impl JsonSchema for PageMargin {
    fn schema_name() -> Cow<'static, str> {
        "PageMargin".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        sub::<InsetSpec>(generator)
    }
}

/// `page.size`: one of eight named sizes, or `{ w, h }`.
///
/// NOT forwarded to `PageSizeRepr`: that says "any string", while the
/// parser's `TryFrom` accepts exactly the eight names below. Each side of the
/// custom arm must be ABSOLUTE (pt or mm/cm/in, so no `%`/`em`), which is
/// what a [`PageLength`] is. It must also be positive and at most
/// `MAX_PAGE_PT` — bounds on the value, which the shape does not carry;
/// `reference/facts/limits.rs` in `shojiku-authoring` writes them.
impl JsonSchema for PageSize {
    fn schema_name() -> Cow<'static, str> {
        "PageSize".into()
    }

    fn json_schema(generator: &mut SchemaGenerator) -> Schema {
        let length = sub::<PageLength>(generator).to_value();
        json_schema!({
            "oneOf": [
                { "enum": ["A3", "A4", "A5", "B4", "B5", "Letter", "Legal", "Tabloid"] },
                {
                    "type": "object",
                    "properties": { "w": length.clone(), "h": length },
                    "required": ["w", "h"],
                    "additionalProperties": false,
                },
            ],
        })
    }
}
