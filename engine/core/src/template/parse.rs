//! The template's parse entry point.

use super::Template;
use crate::error::CoreError;

/// Parses a template from YAML (or JSON). Rejects non-finite numbers
/// (`.nan` / `.inf`) anywhere in the document — they would poison every
/// geometry computation downstream — and locates any structural error to
/// its field path (see [`crate::parse`]).
pub fn parse_template(input: &str) -> Result<Template, CoreError> {
    crate::parse::parse_template_checked(input)
}
