//! The `validate` tool: parse + validate the sources and answer the
//! diagnostics (parse failures surface as diagnostics, not errors —
//! the client renders them like any other finding).

use super::pipeline::ToolFailure;
use super::sources::{Source, opt_source, req_source};
use super::{ToolOutcome, failure_result, json_text, text_part, tool_result};
use serde_json::Value;
use shojiku_authoring::{Input, InputLimits, validate_strings};
use shojiku_diagnostics::Diagnostics;

/// Runs `validate` over the source arguments (paths or inline text).
pub(crate) fn run(arguments: &Value) -> ToolOutcome {
    let definitions = opt_source(arguments, "definitions")?;
    let template = req_source(arguments, "template")?;
    let params = opt_source(arguments, "params")?;
    Ok(
        match run_inner(definitions.as_ref(), &template, params.as_ref()) {
            // A file too large to be read is a finding like a parse failure.
            Ok(diags) | Err(ToolFailure::Diagnostics(diags)) => {
                tool_result(vec![text_part(json_text(&diags))], false)
            }
            Err(failure) => failure_result(failure),
        },
    )
}

/// Resolves the sources and validates.
fn run_inner(
    definitions: Option<&Source>,
    template: &Source,
    params: Option<&Source>,
) -> Result<Diagnostics, ToolFailure> {
    let limits = &InputLimits::default();
    let defs = definitions
        .map(|source| source.read(Input::Definitions, limits))
        .transpose()?;
    let template = template.read(Input::Template, limits)?;
    let params = params
        .map(|source| source.read(Input::Params, limits))
        .transpose()?;
    Ok(validate_strings(
        defs.as_deref(),
        &template,
        params.as_deref(),
        limits,
    ))
}

#[cfg(test)]
mod tests;
