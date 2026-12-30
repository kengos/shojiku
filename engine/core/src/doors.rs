//! The parse entry points of definitions and params: the readers
//! ([`docdefs`]) with this crate's error, and the migration hint for the
//! retired v1 definitions.

use crate::error::CoreError;
use crate::limits::{Input, InputLimits};
use docdefs::{Definitions, read_definitions_with};
use serde_json::Value;
use shojiku_diagnostics::Echo;

/// Parses params from JSON or YAML into a JSON value tree, through the YAML
/// door ([`crate::yaml`]; YAML is a superset of JSON). Non-finite numbers
/// are refused there: `serde_json` would silently turn them into `null`,
/// hiding data problems from validation. It reads under the default limits;
/// [`parse_params_with`] takes others.
pub fn parse_params(input: &str) -> Result<Value, CoreError> {
    parse_params_with(input, &InputLimits::default())
}

/// [`parse_params`] under `limits`.
pub fn parse_params_with(input: &str, limits: &InputLimits) -> Result<Value, CoreError> {
    let limits = limits.document(Input::Params);
    Ok(docdefs::parse_params_with(input, &limits)?)
}

/// Parses definitions from YAML (or JSON, which is a YAML subset).
/// Rejects non-finite numbers, locates structural errors to their field
/// path, enforces the schema caps, and answers the retired v1 `groups` form
/// with a migration hint. It reads under the default limits;
/// [`parse_definitions_with`] takes others.
pub fn parse_definitions(input: &str) -> Result<Definitions, CoreError> {
    parse_definitions_with(input, &InputLimits::default())
}

/// [`parse_definitions`] under `limits`.
pub fn parse_definitions_with(input: &str, limits: &InputLimits) -> Result<Definitions, CoreError> {
    let kind = Input::Definitions;
    let doc = docdefs::internal::document_with(input, kind.what(), &limits.document(kind))?;
    read_definitions_with(&doc, limits.schema())
        .map_err(|e| v1_form_hint(doc.tree()).unwrap_or(e.into()))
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

#[cfg(test)]
mod tests;
