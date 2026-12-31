//! The engine's machine-readable capability list: what a GUI/SDK may
//! offer against *this* binary (feature gating across versions).
//!
//! A newer Designer talking to an older engine reads this instead of
//! discovering missing syntax through raw parse errors. Keys are
//! template-syntax-aligned: bare keys are item `type`s, dotted keys
//! namespace box/style/length features and output surfaces. **Every
//! change that widens the wire format, the accepted asset surface
//! (what SVG/raster content renders — an older engine silently drops
//! what it can't parse, so the GUI must gate previews), or an output
//! surface MUST append a key here in the same PR** (the
//! shojiku-architect skill's capability-gating check).

use crate::limits::Limits;
use serde::Serialize;

mod list;
pub use list::CAPABILITIES;

/// The `engine` block shared by `shojiku capabilities` and the `inspect`
/// envelope.
#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineInfo {
    pub version: &'static str,
    pub capabilities: &'static [&'static str],
    /// Locale ids compiled into this build (`--lang` works without any
    /// pack file); a GUI locale picker gates on this list.
    pub builtin_locales: &'static [&'static str],
}

/// This build's engine info (version from the workspace package).
pub fn engine_info() -> EngineInfo {
    EngineInfo {
        version: env!("CARGO_PKG_VERSION"),
        capabilities: CAPABILITIES,
        builtin_locales: shojiku_formatter::BUILTIN_LOCALE_IDS,
    }
}

/// What `capabilities` answers: the `engine` block, and every limit a host can
/// set. The limits are here alone: an `inspect` envelope, read once for each
/// edit, does not carry them.
#[derive(Debug, Clone, Serialize)]
#[non_exhaustive]
pub struct Capabilities {
    #[serde(flatten)]
    pub engine: EngineInfo,
    pub limits: Vec<LimitEntry>,
}

/// One limit a host can set, as `capabilities` lists it.
#[derive(Debug, Clone, Copy, Serialize)]
#[non_exhaustive]
pub struct LimitEntry {
    /// The name of the limit, such as `maxPages`: what a diagnostic's
    /// `setting` holds.
    pub key: &'static str,
    /// The value in effect when the host gives none.
    pub default: u64,
    /// The largest value accepted; the smallest is 1.
    pub most: u64,
    /// One sentence: what the limit bounds.
    pub description: &'static str,
    /// The hosts that accept the key: `cli`, `mcp`, `capi` or `wasm`. So far
    /// `cli`, `mcp` and `capi` do. The Ruby, Python, .NET, Java and JS SDKs use
    /// `capi`, the PHP and Go SDKs `cli`. A reader ignores a word it does not
    /// know.
    pub hosts: &'static [&'static str],
}

/// The hosts that take the engine's limits from their caller.
const ENGINE_HOSTS: &[&str] = &["cli", "mcp", "capi"];

/// The limits one host has of its own, on what is sent to it. `capabilities`
/// is the same answer on every host, so they are listed here; the table a value
/// is checked against is the host's, and a test there holds the two equal.
const OF_ONE_HOST: [LimitEntry; 3] = [
    LimitEntry {
        key: "maxInlineBytes",
        default: 524_288,
        most: 4_294_967_295,
        description: "The most bytes one source passed inline in a tool call may have. The request that \
             carries it is held to `maxLineBytes`, so raise both.",
        hosts: &["mcp"],
    },
    LimitEntry {
        key: "maxLineBytes",
        default: 1_048_576,
        most: 4_294_967_295,
        description: "The most bytes one request may have, as the line of JSON that carries it.",
        hosts: &["mcp"],
    },
    LimitEntry {
        key: "maxRequestBytes",
        default: 4_194_304,
        most: 4_294_967_295,
        description: "The most bytes one request may have, as the JSON that carries the sources.",
        hosts: &["capi"],
    },
];

/// This build's `capabilities`. Needs no inputs, so a GUI can gate features
/// before any template exists.
#[must_use]
pub fn capabilities() -> Capabilities {
    Capabilities {
        engine: engine_info(),
        limits: Limits::specs()
            .map(|row| LimitEntry {
                key: row.key,
                default: row.default,
                most: row.most,
                description: row.doc,
                hosts: ENGINE_HOSTS,
            })
            .chain(OF_ONE_HOST)
            .collect(),
    }
}

/// [`capabilities`] as JSON.
pub fn run_capabilities() -> Result<String, serde_json::Error> {
    serde_json::to_string_pretty(&capabilities())
}

#[cfg(test)]
mod tests;
