//! Reads the file of a template, definitions or params the caller named. A
//! pipe is read like a file (`--params <(jq …)`, `/dev/stdin`), and neither
//! past the size limit of the document.

use crate::error::CliError;
use shojiku_authoring::fs::{Pipes, SourceError, read_source};
use shojiku_authoring::{Input, InputLimits};
use std::path::Path;

/// The text of `path`, read as `input` under `limits`. A file over the size
/// limit is the [`CliError::Core`] its parse would give; what cannot be read
/// is [`CliError::Io`] with the path.
pub(crate) fn read(path: &Path, input: Input, limits: &InputLimits) -> Result<String, CliError> {
    read_source(path, input, limits, Pipes::Read).map_err(|err| match err {
        SourceError::Io(source) => CliError::Io {
            path: path.to_path_buf(),
            source,
        },
        SourceError::Core(err) => CliError::Core(err),
    })
}
