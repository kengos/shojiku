//! The limits a call runs under: the engine's, and this host's own on the
//! request that carries the document.

use shojiku_authoring::Limits;

/// Longest accepted request envelope. The sources travel inside it, so this
/// is the real bound on a template plus its params.
const MAX_REQUEST_BYTES: usize = 4 * 1024 * 1024;

/// Every limit of one call.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub(crate) struct HostLimits {
    /// The engine's limits on a document.
    pub(crate) engine: Limits,
    /// This host's own.
    pub(crate) request: RequestLimits,
}

/// The most bytes one argument may have, and the setting that raises it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Cap {
    pub(crate) max: usize,
    /// The key of the limit that raises it, when a caller can.
    pub(crate) setting: Option<&'static str>,
}

impl Cap {
    /// A cap nothing raises.
    pub(crate) const fn fixed(max: usize) -> Self {
        Cap { max, setting: None }
    }
}

/// The limit on what a caller sends.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct RequestLimits {
    max_request_bytes: usize,
}

impl Default for RequestLimits {
    fn default() -> Self {
        Self {
            max_request_bytes: MAX_REQUEST_BYTES,
        }
    }
}

impl RequestLimits {
    /// The longest request envelope.
    pub(crate) fn cap(&self) -> Cap {
        Cap::fixed(self.max_request_bytes)
    }
}
