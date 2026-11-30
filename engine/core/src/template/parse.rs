//! The template's parse entry points: [`parse_template`], and
//! [`parse_template_reporting`], which also returns the
//! `deprecated_syntax` warnings of the parse.

use super::Template;
use crate::error::CoreError;
use crate::validate::{Located, null_as_empty_warnings};
use shojiku_diagnostics::Diagnostics;

/// Parses a template from YAML (or JSON). Rejects non-finite numbers
/// (`.nan` / `.inf`) anywhere in the document — they would poison every
/// geometry computation downstream — and locates any structural error to
/// its field path (see [`crate::parse`]). It does not return the warnings of
/// [`parse_template_reporting`].
pub fn parse_template(input: &str) -> Result<Template, CoreError> {
    parse_template_reporting(input).map(|(template, _)| template)
}

/// [`parse_template`], and one `deprecated_syntax` warning (with `path`) for
/// each key with no value, `~` or `null` where the wire type of the key is a
/// list or a mapping, which serde-saphyr 2.0 reads as an empty list or
/// mapping. A host that shows diagnostics calls this function and returns
/// these warnings before the diagnostics of [`validate`](crate::validate).
pub fn parse_template_reporting(input: &str) -> Result<(Template, Diagnostics), CoreError> {
    let (template, nulls) = crate::parse::parse_template_checked(input)?;
    let warnings = null_as_empty_warnings(&nulls, Located::Path);
    Ok((template, warnings))
}
