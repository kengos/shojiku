//! A [`CoreError`] as the structured diagnostic a host lists: which code, and
//! which of the error's fields are its args.

use super::CoreError;
use crate::limits::setting;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode, Echo};

impl CoreError {
    /// Renders this parse failure as a structured diagnostic so a GUI can
    /// show it inline like any other: a number that is not finite is
    /// `non_finite_number`, nesting containers too deep is
    /// `container_depth_exceeded`, and anything else is `parse_error`. The
    /// field path and line/column become typed args; `line`/`column` are
    /// omitted when unknown (0) so the diagnostic never over-promises an
    /// exact location for an item-internal (tagged-enum) error. A refusal
    /// over a limit a host can raise has its key as `setting` and the value of
    /// that key as `max`.
    pub fn to_diagnostic(&self) -> Diagnostic {
        match self {
            CoreError::Located {
                what,
                path,
                key,
                line,
                column,
                message,
            } => {
                let diag = placed(parse_error(what, Some(path), message), *line, *column);
                match key {
                    Some(key) => diag.arg("key", key.as_str()),
                    None => diag,
                }
            }
            CoreError::OverLimit {
                what,
                limit,
                most,
                path,
                line,
                column,
                message,
                ..
            } => {
                let diag = placed(parse_error(what, path.as_ref(), message), *line, *column);
                match setting(what, *limit, *most) {
                    Some((key, max)) => diag.arg("max", max).with_setting(Some(key)),
                    None => diag,
                }
            }
            CoreError::Syntax {
                what,
                line,
                column,
                message,
            } => placed(parse_error(what, None, message), *line, *column),
            CoreError::NonFinite {
                what,
                path,
                line,
                column,
                ..
            } => {
                let diag = Diagnostic::new(DiagnosticCode::NonFiniteNumber)
                    .arg("what", *what)
                    .arg("path", path.as_str())
                    .with_path(path.as_str());
                placed(diag, *line, *column)
            }
            CoreError::ContainerDepth { path, max } => {
                Diagnostic::new(DiagnosticCode::ContainerDepthExceeded)
                    .arg("max", *max)
                    .with_path(path.as_str())
            }
        }
    }
}

/// The `parse_error` of a `what`. Its `path` arg is empty when no path is known.
fn parse_error(what: &str, path: Option<&Echo>, detail: &Echo) -> Diagnostic {
    let diag = Diagnostic::new(DiagnosticCode::ParseError)
        .arg("what", what)
        .arg("path", path.map_or("", Echo::as_str))
        .arg("detail", detail.as_str());
    match path {
        Some(path) => diag.with_path(path.as_str()),
        None => diag,
    }
}

/// `diag` with the place it is about, as far as it is known.
fn placed(mut diag: Diagnostic, line: usize, column: usize) -> Diagnostic {
    if line > 0 {
        diag = diag.arg("line", line);
    }
    if column > 0 {
        diag = diag.arg("column", column);
    }
    diag
}
