//! The crate error type for parsing untrusted input artifacts.

use crate::limits::Input;
use crate::parse::locate::ItemFault;
use crate::yaml::YamlError;
use docdefs::{Limit, Reason, internal};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode, Echo};
use thiserror::Error;

/// Errors produced while parsing Shojiku input artifacts.
///
/// Every field that quotes the input back is an [`Echo`], not a `String`:
/// this type's whole job is to tell an author which key they mistyped, and
/// the key comes from a document nobody vetted. The serde failures keep the
/// message rather than the error value because nothing in the workspace
/// walks the source chain, and an [`Echo`] cannot smuggle an escape sequence
/// onto a terminal the way a raw parser error's rendering can.
///
/// `line` and `column` are 1-based, or 0 when the place is unavailable.
#[derive(Debug, Error)]
pub enum CoreError {
    /// The input is not well-formed YAML or JSON.
    #[error("failed to parse YAML/JSON: {message}")]
    Syntax {
        what: &'static str,
        line: usize,
        column: usize,
        message: Echo,
    },
    /// The input is over a limit on what a document may hold, or on what
    /// definitions may declare.
    #[error("{what} is over a limit{}: {message}", at(.path))]
    OverLimit {
        what: &'static str,
        /// Which limit.
        limit: Limit,
        /// Its value when the input was read.
        most: usize,
        /// What the input has, when it was counted to the end.
        given: Option<usize>,
        /// The path of the node that goes over it, for the nesting of a
        /// document and for every limit of definitions; `None` for a limit on
        /// the document as a whole.
        path: Option<Echo>,
        line: usize,
        column: usize,
        message: Echo,
    },
    /// A NaN, or a number that is infinite. It is apart from
    /// [`CoreError::Located`] because it has a diagnostic code of its own.
    #[error("failed to parse {what} at `{path}`: {message}")]
    NonFinite {
        what: &'static str,
        path: Echo,
        line: usize,
        column: usize,
        message: Echo,
    },
    /// A structural parse failure located to a field path. `path`
    /// (`properties.order.items`) plus the 1-based `line`/
    /// `column` pinpoint the offending key — a read of the pass-1 tree
    /// (`yaml::from_value`) would drop the location, and reading without
    /// the path is why one mistyped top-level key used to surface only as
    /// a flood of downstream binding errors. `message`
    /// is the English default rendering; the structured fields are kept
    /// separate so diagnostics can later map them into typed args
    /// without re-parsing the string.
    ///
    /// A failure inside a template ITEM is located to the item itself
    /// (`sections.body.items[0]`): the tagged-enum buffering loses the path
    /// inside it, so `line`/`column` are 0 there, and `key` names the item's
    /// own top-level key when the failure is that key being unknown: the one
    /// fact a tool needs to remove it.
    #[error("failed to parse {what} at `{path}`: {message}")]
    Located {
        what: &'static str,
        path: Echo,
        /// The item's rejected top-level key, for an unknown key on an item.
        key: Option<Echo>,
        line: usize,
        column: usize,
        message: Echo,
    },
    /// A template whose items nest deeper than
    /// [`crate::template::MAX_CONTAINER_DEPTH`], refused on the pass-1 tree
    /// before the typed parse reads it. It is validation's
    /// `container_depth_exceeded`, raised earlier: the path names the same
    /// holder (the item, or the table column) that validation would.
    #[error("template containers nest deeper than {max} levels at `{path}`")]
    ContainerDepth { path: Echo, max: usize },
}

/// How the one-line text says where a document goes over a limit.
fn at(path: &Option<Echo>) -> String {
    path.as_ref()
        .map_or_else(String::new, |path| format!(" at `{path}`"))
}

/// Every error of reading a document is the variant of the same name, and a
/// number that is not finite is [`CoreError::NonFinite`]. The one-line text
/// stays docdefs' own. The `reason` of a located error is not kept: nothing
/// here branches on it.
impl From<docdefs::Error> for CoreError {
    fn from(err: docdefs::Error) -> Self {
        match err {
            docdefs::Error::Syntax {
                what,
                line,
                column,
                message,
            } => CoreError::Syntax {
                what,
                line,
                column,
                message,
            },
            docdefs::Error::OverLimit {
                what,
                limit,
                most,
                given,
                path,
                line,
                column,
                message,
            } => CoreError::OverLimit {
                what,
                limit,
                most,
                given,
                path,
                line,
                column,
                message,
            },
            docdefs::Error::Located {
                what,
                path,
                line,
                column,
                reason: Reason::NonFinite,
                message,
            } => CoreError::NonFinite {
                what,
                path,
                line,
                column,
                message,
            },
            docdefs::Error::Located {
                what,
                path,
                line,
                column,
                reason: _,
                message,
            } => CoreError::Located {
                what,
                path,
                key: None,
                line,
                column,
                message,
            },
        }
    }
}

impl CoreError {
    /// The error a parse door returns for a refusal of the YAML door
    /// ([`crate::yaml`]), reading a `what`: the one mapping of a refusal,
    /// [`internal::error_from_yaml`].
    pub(crate) fn from_yaml(what: &'static str, err: YamlError) -> Self {
        internal::error_from_yaml(what, err).into()
    }

    /// A typed-read failure re-located to the template item that raised it
    /// ([`ItemFault`]): the item's path replaces the truncated one, and the
    /// door's location, which points at the enclosing enum, is dropped.
    pub(crate) fn in_item(what: &'static str, err: YamlError, fault: ItemFault) -> Self {
        CoreError::Located {
            what,
            path: Echo::from(fault.path),
            key: fault.key.map(Echo::from),
            line: 0,
            column: 0,
            message: err.message,
        }
    }

    /// The refusal of `input` for its size, over `most` bytes, by a host that
    /// compared the size of a file before it read it. It is the error the
    /// parse of the whole text gives. `given` is `None` for a stream that was
    /// not read to its end.
    pub fn too_large(input: Input, given: Option<usize>, most: usize) -> Self {
        let is = given.map_or_else(|| "is".to_string(), |bytes| format!("is {bytes} bytes,"));
        CoreError::OverLimit {
            what: input.what(),
            limit: Limit::InputBytes,
            most,
            given,
            path: None,
            line: 0,
            column: 0,
            message: format!("the input {is} over the {most}-byte input cap").into(),
        }
    }

    /// Renders this parse failure as a structured diagnostic so a GUI can
    /// show it inline like any other: a number that is not finite is
    /// `non_finite_number`, nesting containers too deep is
    /// `container_depth_exceeded`, and anything else is `parse_error`. The
    /// field path and line/column become typed args; `line`/`column` are
    /// omitted when unknown (0) so the diagnostic never over-promises an
    /// exact location for an item-internal (tagged-enum) error.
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
                path,
                line,
                column,
                message,
                ..
            } => placed(parse_error(what, path.as_ref(), message), *line, *column),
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

#[cfg(test)]
mod tests;
