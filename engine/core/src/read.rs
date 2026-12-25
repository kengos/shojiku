//! The read every document takes (definitions, params and templates), and
//! the error of a read.
//!
//! [`document`] reads the source through the YAML door ([`crate::yaml`]),
//! which refuses what every door refuses (size, depth, a non-string or
//! duplicate key, a non-finite or too-wide number, a local tag). [`typed`]
//! is the door's typed read of that source, so a structural error (unknown
//! key, wrong type, bad enum variant) carries the field PATH and the YAML
//! line/column. A reader whose model nests makes its own depth check on the
//! tree between the two (`definitions`' schema depth, [`crate::parse`]'s
//! item nesting).
//!
//! [`ReadError`] knows nothing of templates: `CoreError` takes it in whole
//! and adds what only a template can fail with.

use crate::yaml::{self, Document, MAX_INPUT_BYTES, NullAsEmpty, YamlError, YamlErrorKind};
use serde::de::DeserializeOwned;
use shojiku_diagnostics::Echo;

/// Why a document could not be read. Each variant is the `CoreError` variant
/// of the same name, and its fields are documented there.
#[derive(Debug)]
pub(crate) enum ReadError {
    Parse(Echo),
    Json(Echo),
    NonFinite(&'static str),
    TooLarge {
        what: &'static str,
        bytes: usize,
        limit: usize,
    },
    Located {
        what: &'static str,
        path: Echo,
        line: usize,
        column: usize,
        message: Echo,
    },
}

impl From<serde_json::Error> for ReadError {
    fn from(err: serde_json::Error) -> Self {
        ReadError::Json(Echo::from(err.to_string()))
    }
}

impl ReadError {
    /// The error for a refusal of the YAML door ([`crate::yaml`]), reading a
    /// `what` of `bytes` bytes. A refusal the door locates (a key, a
    /// duplicate, the depth, a number, a tag, or a typed read's field) is
    /// [`ReadError::Located`] with the door's path and line/column; the root
    /// is spelled `.`. Attacker-controlled text (an unbounded key name, a
    /// deep path) is already bounded by the [`Echo`] fields the door hands
    /// over.
    pub(crate) fn from_yaml(what: &'static str, bytes: usize, err: YamlError) -> Self {
        match err.kind {
            YamlErrorKind::TooLarge => ReadError::TooLarge {
                what,
                bytes,
                limit: MAX_INPUT_BYTES,
            },
            YamlErrorKind::Syntax => ReadError::Parse(err.message),
            YamlErrorKind::NonFinite => ReadError::NonFinite(what),
            _ => ReadError::Located {
                what,
                path: err.path.unwrap_or(Echo::from(".")),
                line: err.line,
                column: err.column,
                message: err.message,
            },
        }
    }
}

/// A typed value, and each null node that the typed read accepted as an
/// empty list or mapping (see [`crate::yaml`]'s `typed_noting_nulls`).
pub(crate) type Noted<T> = (T, Vec<NullAsEmpty>);

/// Reads `input` through the YAML door, as the `what` door's error.
pub(crate) fn document<'a>(input: &'a str, what: &'static str) -> Result<Document<'a>, ReadError> {
    yaml::parse(input).map_err(|err| ReadError::from_yaml(what, input.len(), err))
}

/// Reads `doc` into `T`, returning a located [`ReadError`] on any structural
/// failure. The caller has already refused a tree whose typed read would
/// recurse too deeply.
pub(crate) fn typed<T: DeserializeOwned>(
    doc: &Document<'_>,
    what: &'static str,
) -> Result<Noted<T>, ReadError> {
    // A typed read is never refused for size, so no byte count is read.
    doc.typed_noting_nulls()
        .map_err(|err| ReadError::from_yaml(what, 0, err))
}

#[cfg(test)]
mod tests;
