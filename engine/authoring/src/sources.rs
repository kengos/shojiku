//! Parsing + validation of the three source strings. A structural parse
//! failure is surfaced as a single `parse_error` / `non_finite_number`
//! diagnostic by [`validate_strings`] (so a GUI renders it inline like any
//! other), while the render-path [`load_sources`] hard-errors on unparsable
//! input (there is no document to lay out).
//!
//! Every function here that reads a document takes the limits it reads
//! under, and there is none that supplies them, so a host names the limits at
//! each read.

use serde_json::Value;
use shojiku_core::{
    Catalog, CoreError, InputLimits, Template, parse_definitions_with, parse_params_with,
    parse_template_with, validate,
};
use shojiku_diagnostics::Diagnostics;

/// Parsed + validated inputs ready for [`prepare`](crate::prepare). `params`
/// is required (the render path always has params); the validation
/// diagnostics are gated at prepare time.
pub struct Sources {
    pub catalog: Option<Catalog>,
    pub template: Template,
    pub params: Value,
    pub validation: Diagnostics,
}

/// Parses the source strings under `limits` and runs validation. A parse
/// failure in any input is a hard error — there is no document to render
/// without a template.
pub fn load_sources(
    definitions: Option<&str>,
    template: &str,
    params: &str,
    limits: &InputLimits,
) -> Result<Sources, CoreError> {
    let defs = definitions
        .map(|text| parse_definitions_with(text, limits))
        .transpose()?;
    let template = load_template(template, limits)?;
    let params = parse_params_with(params, limits)?;
    let validation = validate(defs.as_ref(), &template, Some(&params));
    Ok(Sources {
        catalog: defs.as_ref().map(Catalog::from_definitions),
        template,
        params,
        validation,
    })
}

/// Parses a template alone under `limits`, for an operation that lays
/// nothing out ([`format_catalog`](crate::format_catalog)).
pub fn load_template(template: &str, limits: &InputLimits) -> Result<Template, CoreError> {
    parse_template_with(template, limits)
}

/// The `validate` operation: parse errors surface as a single diagnostic
/// instead of an error, and `definitions`/`params` are optional. This is the
/// GUI-facing path where a malformed key must render inline, not abort.
pub fn validate_strings(
    definitions: Option<&str>,
    template: &str,
    params: Option<&str>,
    limits: &InputLimits,
) -> Diagnostics {
    let defs = match definitions
        .map(|text| parse_definitions_with(text, limits))
        .transpose()
    {
        Ok(defs) => defs,
        Err(err) => return parse_failure(&err),
    };
    let template = match load_template(template, limits) {
        Ok(template) => template,
        Err(err) => return parse_failure(&err),
    };
    let params = match params
        .map(|text| parse_params_with(text, limits))
        .transpose()
    {
        Ok(p) => p,
        Err(err) => return parse_failure(&err),
    };
    validate(defs.as_ref(), &template, params.as_ref())
}

/// The diagnostics of a document that could not be read: the one that says
/// why. It is what a host shows where it lists diagnostics and there is no
/// document to report anything else about.
pub fn parse_failure(err: &CoreError) -> Diagnostics {
    let mut diags = Diagnostics::new();
    diags.push(err.to_diagnostic());
    diags
}

#[cfg(test)]
mod tests;
