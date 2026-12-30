//! Reads the file of a template, definitions or params, never past the size
//! limit of that document. The filesystem hosts (CLI, MCP server) both read
//! through it, so the size a file is held to is the one its parse is held to
//! afterwards.
//!
//! A pack file is read elsewhere (`shojiku_formatter::read_pack_file`): its
//! cap is fixed, and it is always a regular file.

use shojiku_core::{CoreError, Input, InputLimits};
use std::fs::{File, Metadata};
use std::io::{self, Read};
use std::path::Path;
use thiserror::Error;

/// Whether a path that is not a regular file is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pipes {
    /// A pipe or a device is read too: a person gives a command `/dev/stdin`
    /// or `<(…)`.
    Read,
    /// Only a regular file is opened, once symlinks are followed: opening a
    /// FIFO that nothing writes to would block a server.
    Refuse,
}

/// Why the file of a document was not read.
#[derive(Debug, Error)]
pub enum SourceError {
    /// The file is missing, unreadable, not UTF-8, or not a regular file
    /// where only one is read.
    #[error(transparent)]
    Io(#[from] io::Error),
    /// The file is over the size limit of the document:
    /// [`CoreError::OverLimit`], as if it had been read and then refused.
    #[error(transparent)]
    Core(#[from] CoreError),
}

/// The text of the file at `path`, read as `input` under `limits`. A regular
/// file over the size limit is refused by its recorded size. Anything else is
/// read to one byte past the limit at most, so what never ends is refused
/// too.
///
/// # Errors
/// [`SourceError::Core`] over the limit, whether or not the content is UTF-8;
/// [`SourceError::Io`] for the rest.
pub fn read_source(
    path: &Path,
    input: Input,
    limits: &InputLimits,
    pipes: Pipes,
) -> Result<String, SourceError> {
    if pipes == Pipes::Refuse {
        // Before the open, which a FIFO would block.
        regular(std::fs::metadata(path)?)?;
    }
    let most = limits.bytes(input);
    let file = File::open(path)?;
    let recorded = match pipes {
        // Again on what was opened: the path may name another file by now.
        Pipes::Refuse => Some(regular(file.metadata()?)?),
        // A stream may have no metadata, and is read without it.
        Pipes::Read => file.metadata().ok().filter(Metadata::is_file),
    };
    if let Some(len) = recorded
        .map(|meta| meta.len())
        .filter(|len| *len > most as u64)
    {
        let given = usize::try_from(len).ok();
        return Err(CoreError::too_large(input, given, most).into());
    }
    let mut bytes = Vec::new();
    file.take(most as u64 + 1).read_to_end(&mut bytes)?;
    if bytes.len() > most {
        return Err(CoreError::too_large(input, None, most).into());
    }
    let text = String::from_utf8(bytes);
    Ok(text.map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?)
}

/// `meta` when it is that of a regular file.
fn regular(meta: Metadata) -> io::Result<Metadata> {
    if meta.is_file() {
        return Ok(meta);
    }
    let refused = "not a regular file; refused unread";
    Err(io::Error::new(io::ErrorKind::InvalidInput, refused))
}

#[cfg(test)]
mod tests;
