//! The crate error type for parsing untrusted input artifacts.

use crate::limit::setting_suffix;
use crate::limits::{Input, setting};
use crate::parse::locate::ItemFault;
use crate::yaml::YamlError;
use docdefs::{Limit, Reason, internal};
use shojiku_diagnostics::Echo;
use thiserror::Error;

mod diagnostic;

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
    /// definitions may declare. The text ends with the setting that raises the
    /// limit, when one can.
    #[error(
        "{what} is over a limit{}: {message}{}",
        at(.path),
        raised_by(.what, *.limit, *.most)
    )]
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

/// How the one-line text of a limit ends: the setting that raises it, if one
/// can.
fn raised_by(what: &str, limit: Limit, most: usize) -> String {
    setting_suffix(setting(what, limit, most).map(|(key, _)| key))
}

/// Every error of reading a document is the variant of the same name, and a
/// number that is not finite is [`CoreError::NonFinite`]. The one-line text
/// stays docdefs' own, but for the setting after a limit. The `reason` of a
/// located error is not kept: nothing here branches on it.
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
}

#[cfg(test)]
mod tests;
