//! The parse entry points of definitions and params: the readers
//! ([`crate::definitions`], [`crate::params`]) with this crate's error, the
//! migration hint for the retired v1 definitions, and the
//! `deprecated_syntax` warnings of the parse.

use crate::definitions::{Definitions, read_definitions};
use crate::error::CoreError;
use crate::params::read_params;
use crate::validate::{Located, null_as_empty_warnings};
use serde_json::Value;
use shojiku_diagnostics::{Diagnostics, Echo};

/// Parses params from JSON or YAML into a JSON value tree, through the YAML
/// door ([`crate::yaml`]; YAML is a superset of JSON). Non-finite numbers
/// are refused there: `serde_json` would silently turn them into `null`,
/// hiding data problems from validation.
pub fn parse_params(input: &str) -> Result<Value, CoreError> {
    Ok(read_params(input)?)
}

/// Parses definitions from YAML (or JSON, which is a YAML subset).
/// Rejects non-finite numbers, locates structural errors to their field
/// path, enforces the schema caps, and answers the retired v1 `groups` form
/// with a migration hint.
pub fn parse_definitions(input: &str) -> Result<Definitions, CoreError> {
    parse_definitions_reporting(input).map(|(defs, _)| defs)
}

/// [`parse_definitions`], and one `deprecated_syntax` warning (with `key` and
/// without `path`, like every definitions diagnostic) for each key
/// with no value, `~` or `null` where the wire type of the key is a list or a
/// mapping, which serde-saphyr 2.0 reads as an empty list or mapping.
/// [`parse_definitions`] does not return these warnings; a host that shows
/// diagnostics calls `parse_definitions_reporting`.
pub fn parse_definitions_reporting(input: &str) -> Result<(Definitions, Diagnostics), CoreError> {
    let doc = crate::read::document(input, "definitions")?;
    let (defs, nulls) =
        read_definitions(&doc).map_err(|e| v1_form_hint(doc.tree()).unwrap_or(e.into()))?;
    Ok((defs, null_as_empty_warnings(&nulls, Located::Key)))
}

/// Detects the retired v1 form (a top-level `groups:` list) so its parse
/// error carries a migration pointer instead of a bare unknown-field. It
/// reads the tree the door already returned, so a refused document is never
/// read a second time. `groups` is an unknown key, so the read of a document
/// that has it always fails.
fn v1_form_hint(tree: &crate::yaml::Value) -> Option<CoreError> {
    tree.get("groups").is_some().then(|| CoreError::Located {
        what: "definitions",
        path: Echo::from("groups"),
        key: None,
        line: 0,
        column: 0,
        message: "the `groups` list is the retired v1 form; definitions now use the \
                  OpenAPI-schema shape (`type: object` + `properties`) — see \
                  docs/engine/definitions.md"
            .into(),
    })
}
