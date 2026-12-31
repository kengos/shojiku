//! The limits the server runs under: the engine's, and its own two on what a
//! client sends. They are fixed when the server starts, by its flags
//! (`args`); no tool takes one, because the client is what they guard
//! against.

use shojiku_authoring::Limits;
use shojiku_authoring::limit::{self, LimitSpec, Set, Table};
use shojiku_authoring::limits::values;

mod args;

/// The default of `maxInlineBytes`.
const MAX_INLINE_BYTES: u64 = 512 * 1024;

/// The default of `maxLineBytes`.
const MAX_LINE_BYTES: u64 = 1024 * 1024;

/// The most either can be: `u32::MAX`, the most `maxTemplateBytes` can be. A
/// range, not a promise of safety: who raises a limit answers for the memory.
const MOST_BYTES: u64 = 4_294_967_295;

/// Every limit of one server.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct HostLimits {
    /// The engine's limits on a document.
    pub engine: Limits,
    /// The server's own.
    pub server: ServerLimits,
}

impl HostLimits {
    /// Every limit the server takes, with its value in effect.
    pub(crate) fn values(&self) -> impl Iterator<Item = (&'static str, u64)> {
        let own = values(ServerLimits::SPECS, self.server);
        self.engine.values().chain(own)
    }
}

/// One table: a pair is offered to the engine, then to the server's own.
impl Table for HostLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        let Self { engine, server } = self;
        engine.set(key, value).or_else(|| server.set(key, value))
    }

    fn has(key: &str) -> bool {
        Limits::has(key) || ServerLimits::has(key)
    }
}

/// The limits on what a client sends. A field changes only through its row of
/// [`ServerLimits::SPECS`].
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
    /// One row for each field. `capabilities` lists them from a copy in
    /// `shojiku-authoring`, which a test holds equal to these.
    pub const SPECS: &'static [LimitSpec<Self>] = &[
        LimitSpec::new(
            "maxInlineBytes",
            MOST_BYTES,
            "The most bytes one source passed inline in a tool call may have. The request that \
             carries it is held to `maxLineBytes`, so raise both.",
            |limits| limits.max_inline_bytes,
            |limits, value| {
                limits.max_inline_bytes = value;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxLineBytes",
            MOST_BYTES,
            "The most bytes one request may have, as the line of JSON that carries it.",
            |limits| limits.max_line_bytes,
            |limits, value| {
                limits.max_line_bytes = value;
                Ok(())
            },
        ),
    ];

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

    /// How the refusal of an inline source over the limit ends: the setting
    /// that raises it, if one can.
    pub(crate) fn raises_inline(&self) -> String {
        raised_by("maxInlineBytes", self.max_inline_bytes)
    }

    /// The same for a line.
    pub(crate) fn raises_line(&self) -> String {
        raised_by("maxLineBytes", self.max_line_bytes)
    }
}

fn raised_by(key: &str, value: u64) -> String {
    limit::setting_suffix(limit::setting(ServerLimits::SPECS, key, value))
}

impl Table for ServerLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(Self::SPECS, self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(Self::SPECS, key)
    }
}

#[cfg(test)]
mod tests;
