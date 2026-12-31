//! The limits the server runs under: the engine's, and its own two on what a
//! client sends. They are fixed when the server starts.

use shojiku_authoring::Limits;

/// The default of `maxInlineBytes`.
const MAX_INLINE_BYTES: u64 = 512 * 1024;

/// The default of `maxLineBytes`.
const MAX_LINE_BYTES: u64 = 1024 * 1024;

/// Every limit of one server.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct HostLimits {
    /// The engine's limits on a document.
    pub engine: Limits,
    /// The server's own.
    pub server: ServerLimits,
}

/// The limits on what a client sends.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ServerLimits {
    max_inline_bytes: u64,
    max_line_bytes: u64,
}

impl Default for ServerLimits {
    fn default() -> Self {
        Self {
            max_inline_bytes: MAX_INLINE_BYTES,
            max_line_bytes: MAX_LINE_BYTES,
        }
    }
}

impl ServerLimits {
    /// The longest inline source, for each argument. A limit of its own: the
    /// one on a line bounds a whole request, and is the stdio transport's.
    #[must_use]
    pub fn max_inline_bytes(&self) -> u64 {
        self.max_inline_bytes
    }

    /// The longest request line, without its newline.
    #[must_use]
    pub fn max_line_bytes(&self) -> u64 {
        self.max_line_bytes
    }
}
