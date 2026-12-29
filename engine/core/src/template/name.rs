//! The length limit of the names in a template: the keys, ids, style and
//! format names, font families, colors and patterns an author gives once and
//! the engine compares or copies at each use.
//!
//! [`check`] is the one judgement. The readers beside it are what the wire
//! types name in `deserialize_with`: each reads the field as serde would and
//! then checks what it read, so a refusal is located like any other failed
//! read. A read written by hand calls [`accept`]. An untagged enum is one of
//! them: it is read through a private form first and checked after, since an
//! untagged read drops the message of what it refused.
//! The JSON Schema states the same limit on each field, and
//! `template/tests/names/schema.rs` holds the two together, with the list of the
//! strings that have no limit.

use serde::{Deserialize, Deserializer, de};
use shojiku_diagnostics::Echo;
use std::collections::BTreeMap;

/// The most characters a name, a color or a pattern in a template may have.
/// A template with a longer one is a parse error.
pub const MAX_NAME_CHARS: usize = 1000;

/// A name over [`MAX_NAME_CHARS`], quoted by its start. The reason comes first,
/// because a diagnostic clips the end of a long message.
#[derive(Debug, PartialEq, thiserror::Error)]
#[error(
    "a name, a color or a pattern may have at most {MAX_NAME_CHARS} characters, \
     and this one is longer: `{0}`"
)]
struct TooLong(Echo);

/// Whether `name` is within the limit.
fn check(name: &str) -> Result<(), TooLong> {
    match name.chars().nth(MAX_NAME_CHARS) {
        None => Ok(()),
        Some(_) => Err(TooLong(Echo::inline(name))),
    }
}

/// [`check`] of each of `names`, as the result of a read: the first one over
/// the limit is what the read fails with.
pub(crate) fn accept<'a, E: de::Error>(names: impl IntoIterator<Item = &'a str>) -> Result<(), E> {
    names.into_iter().try_for_each(check).map_err(E::custom)
}

/// Reads a required name.
pub(crate) fn required<'de, D: Deserializer<'de>>(from: D) -> Result<String, D::Error> {
    let name = String::deserialize(from)?;
    accept([name.as_str()])?;
    Ok(name)
}

/// Reads an optional name.
pub(crate) fn optional<'de, D: Deserializer<'de>>(from: D) -> Result<Option<String>, D::Error> {
    let name = Option::<String>::deserialize(from)?;
    accept(name.as_deref())?;
    Ok(name)
}

/// Reads a list of names.
pub(crate) fn list<'de, D: Deserializer<'de>>(from: D) -> Result<Vec<String>, D::Error> {
    let names = Vec::<String>::deserialize(from)?;
    accept(names.iter().map(String::as_str))?;
    Ok(names)
}

/// Reads a map whose keys are names.
pub(crate) fn keys<'de, D, T>(from: D) -> Result<BTreeMap<String, T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    let map = BTreeMap::<String, T>::deserialize(from)?;
    accept(map.keys().map(String::as_str))?;
    Ok(map)
}

#[cfg(test)]
mod tests;
