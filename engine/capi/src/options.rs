//! The `options` argument of the `…_with` operations: what the host sets for
//! a call, apart from the request that carries the document, so that a request
//! made by somebody else cannot set it.
//!
//! One JSON object, `{ "limits": { "maxPages": 1000 } }`. Its limits are read
//! as pairs in the order written, with a repeated key kept, because the check
//! every host shares refuses a repeat where a map would let the last one win.

use crate::input;
use crate::limits::HostLimits;
use crate::status::Failure;
use serde::Deserialize;
use serde::de::{Deserializer, Error, MapAccess, Visitor};
use serde_json::Value;
use shojiku_authoring::limits::{from_json_pairs, refusals};
use std::fmt;

/// The limits a call runs under: the ones `options` sets, and the defaults for
/// the rest. No `options` at all is every default.
pub(crate) fn read(options: Option<&[u8]>) -> Result<HostLimits, Failure> {
    let Some(raw) = options else {
        return Ok(HostLimits::default());
    };
    let options: Options = serde_json::from_str(input::text(raw, "options")?)
        .map_err(|err| Failure::InvalidRequest(format!("`options`: {err}")))?;
    from_json_pairs(&options.limits).map_err(|errors| Failure::InvalidLimit(refusals(&errors)))
}

/// The object. Read by hand and not derived: a derived struct is also read
/// from an array.
struct Options {
    limits: Vec<(String, Value)>,
}

/// The one key of [`Options`].
const LIMITS: &str = "limits";

impl<'de> Deserialize<'de> for Options {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        from.deserialize_map(OptionsVisitor)
    }
}

struct OptionsVisitor;

impl<'de> Visitor<'de> for OptionsVisitor {
    type Value = Options;

    fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("an object")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Options, A::Error> {
        let mut limits = None;
        while let Some(key) = map.next_key::<String>()? {
            if key != LIMITS {
                return Err(A::Error::unknown_field(&key, &[LIMITS]));
            }
            if limits.is_some() {
                return Err(A::Error::duplicate_field(LIMITS));
            }
            limits = Some(map.next_value::<Pairs>()?.0);
        }
        Ok(Options {
            limits: limits.unwrap_or_default(),
        })
    }
}

/// The members of an object, in the order written.
struct Pairs(Vec<(String, Value)>);

impl<'de> Deserialize<'de> for Pairs {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        from.deserialize_map(PairsVisitor)
    }
}

struct PairsVisitor;

impl<'de> Visitor<'de> for PairsVisitor {
    type Value = Pairs;

    fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("an object of limits")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Pairs, A::Error> {
        let mut pairs = Vec::new();
        while let Some(pair) = map.next_entry()? {
            pairs.push(pair);
        }
        Ok(Pairs(pairs))
    }
}
