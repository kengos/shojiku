//! The template's own `version:` marker: a number or a text, kept as written.

use serde::{Deserialize, Deserializer, Serialize};

use super::name;

/// Template version, informational only (no engine consumer yet).
/// Accepts what authors naturally write — `version: 1`, `1.5`, or
/// `"2.0"` — and serializes back in the authored form (the bare
/// number was the universal miss in the external acceptance run).
/// Numbers are finite by construction (the YAML door, [`crate::yaml`]).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(untagged)]
pub enum Version {
    Number(f64),
    Text(#[cfg_attr(feature = "schema", schemars(length(max = crate::MAX_NAME_CHARS)))] String),
}

/// What [`Version`] is read as before its length is checked: an untagged read
/// would drop the message of a check inside it. `expecting` keeps the name of
/// the public type in the message of a value that is neither form.
#[derive(Deserialize)]
#[serde(
    untagged,
    expecting = "data did not match any variant of untagged enum Version"
)]
enum VersionRepr {
    Number(f64),
    Text(String),
}

impl<'de> Deserialize<'de> for Version {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        match VersionRepr::deserialize(from)? {
            VersionRepr::Number(number) => Ok(Version::Number(number)),
            VersionRepr::Text(text) => {
                name::accept([text.as_str()])?;
                Ok(Version::Text(text))
            }
        }
    }
}
