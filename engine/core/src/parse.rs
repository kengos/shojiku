//! The typed parse of a template: the read every document takes
//! ([`crate::read`]), with the two steps only a template needs.
//!
//! Its nesting is bounded first, on the tree ([`nesting`]): the typed parse
//! recurses far deeper per level than the tree did, so how deep it may go is
//! decided here, on the tree already in hand, rather than discovered by
//! running out of stack.
//!
//! Internally-tagged enums: `serde` buffers the content of a
//! `#[serde(tag = "type")]` enum (the template's `Body` and `Item`) into an intermediate
//! value and re-deserializes it, so an error INSIDE a body item truncates
//! the path to the enum boundary (`sections.body`) and its line/column
//! point at the buffered container's start, not the offending key.
//! [`locate`] then follows serde's own first failure down the tree to the
//! item it is inside and reports ITS path — with the rejected top-level key
//! as a typed field when the failure is that key being unknown — and drops
//! the misleading line/column; a failure in the body's own fields keeps
//! serde's error. The serde MESSAGE still names the bad key and lists the
//! expected fields (so `key:` on a table column reports
//! `unknown field \`key\`, expected … \`data\``), and plain-struct inputs (definitions,
//! top-level template keys) keep full path + accurate location.

use crate::error::CoreError;
use crate::read::{self, Noted};
use serde::de::DeserializeOwned;

/// Reads `input` as a template, whose items are the tagged enum the module
/// doc warns about: their nesting is bounded first (see [`nesting`]), and an
/// in-item failure is re-located to the item that raised it (see
/// [`locate`]). Also returns the path of each null node that the typed read
/// accepted as an empty list or mapping.
pub(crate) fn parse_template_checked<T: DeserializeOwned>(
    input: &str,
) -> Result<Noted<T>, CoreError> {
    let doc = read::document(input, "template")?;
    nesting::template(doc.tree())?;
    doc.typed_noting_nulls()
        .map_err(|err| match locate::item_fault(doc.tree(), &err) {
            Some(found) => CoreError::in_item("template", err, found),
            // A typed read is never refused for size, so no byte count is read.
            None => CoreError::from_yaml("template", 0, err),
        })
}

pub(crate) mod locate;
mod nesting;
#[cfg(test)]
mod tests;
