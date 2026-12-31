//! The limits a call runs under: the engine's, and this host's own on the
//! request that carries the document. The `options` of a `…_with` operation
//! set them (`options`); a request cannot.

use shojiku_authoring::Limits;
use shojiku_authoring::limit::{self, LimitSpec, Set, Table};

/// The default of `maxRequestBytes`. The sources travel inside the request, so
/// this is the real bound on a template plus its params.
const MAX_REQUEST_BYTES: usize = 4 * 1024 * 1024;

/// The most it can be: `u32::MAX`, the most `maxTemplateBytes` can be. A range,
/// not a promise of safety: who raises a limit answers for the memory.
const MOST_REQUEST_BYTES: u64 = 4_294_967_295;

/// Every limit of one call.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub(crate) struct HostLimits {
    /// The engine's limits on a document.
    pub(crate) engine: Limits,
    /// This host's own.
    pub(crate) request: RequestLimits,
}

/// One table: a pair is offered to the engine, then to this host's own.
impl Table for HostLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        let Self { engine, request } = self;
        engine.set(key, value).or_else(|| request.set(key, value))
    }

    fn has(key: &str) -> bool {
        Limits::has(key) || RequestLimits::has(key)
    }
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

/// The limit on what a caller sends. A field changes only through its row of
/// [`RequestLimits::SPECS`].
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
    /// One row for each field. `capabilities` lists them from a copy in
    /// `shojiku-authoring`, which a test holds equal to these.
    pub(crate) const SPECS: &'static [LimitSpec<Self>] = &[LimitSpec::new(
        "maxRequestBytes",
        MOST_REQUEST_BYTES,
        "The most bytes one request may have, as the JSON that carries the sources.",
        |limits| limits.max_request_bytes as u64,
        |limits, value| {
            limits.max_request_bytes = value as usize;
            Ok(())
        },
    )];

    /// The longest request envelope, with the setting that raises it while one
    /// can.
    pub(crate) fn cap(&self) -> Cap {
        let max = self.max_request_bytes;
        Cap {
            max,
            setting: limit::setting(Self::SPECS, "maxRequestBytes", max as u64),
        }
    }
}

impl Table for RequestLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(Self::SPECS, self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(Self::SPECS, key)
    }
}

#[cfg(test)]
mod tests;
