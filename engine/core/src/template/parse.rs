//! The template's parse entry points.

use super::Template;
use crate::error::CoreError;
use crate::limits::InputLimits;

/// Parses a template from YAML (or JSON). Rejects non-finite numbers
/// (`.nan` / `.inf`) anywhere in the document — they would poison every
/// geometry computation downstream — and locates any structural error to
/// its field path (see [`crate::parse`]). It reads under the default limits;
/// [`parse_template_with`] takes others.
pub fn parse_template(input: &str) -> Result<Template, CoreError> {
    parse_template_with(input, &InputLimits::default())
}

/// [`parse_template`] under `limits`.
pub fn parse_template_with(input: &str, limits: &InputLimits) -> Result<Template, CoreError> {
    crate::parse::parse_template_checked(input, limits)
}
