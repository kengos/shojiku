//! Authoring surface: the shared validate / prepare / preview / inspect /
//! capabilities layer that the CLI, the browser/Workers WASM bindings, and
//! the MCP server all wrap. One contract, no CLI-shaped second grammar.
//!
//! Bytes-first by construction: inputs are source strings, fonts/assets are
//! injectable bytes, and sha256 font verification happens INSIDE the engine
//! (the layout `FontStore`), so the core surface has no filesystem or
//! command-line dependency. Filesystem pack discovery (search dirs, overlay
//! files) for the FS hosts (CLI, MCP server) lives in the feature-gated
//! [`fs`] module (`fs`, default-on); bytes-injecting hosts (WASM) build with
//! `default-features = false`. Command wiring stays per host, except the flags
//! of the limits, which hosts with a command line share ([`limits`], its
//! module `flags`, behind the feature `clap`, off by default).
//!
//! The capability list (`CAPABILITIES` / [`EngineInfo`]) lives here so every
//! surface advertises one identical key set instead of each re-deriving it.

mod capabilities;
mod formats;
#[cfg(feature = "fs")]
pub mod fs;
#[doc(hidden)]
pub mod fuzz;
mod inspect;
pub mod limits;
mod locale;
mod prepare;
mod preview;
pub mod reference;
mod sources;

#[cfg(test)]
mod test_support;

pub use capabilities::{
    CAPABILITIES, Capabilities, EngineInfo, LimitEntry, capabilities, engine_info, run_capabilities,
};
pub use formats::{
    FormatCatalog, FormatOrigin, FormatTypeEntry, FormatVariant, LocaleFacts, MAX_PROBE_PATTERN,
    MAX_PROBES, PatternProbe, ProbeError, ProbeRefusal, ProbeResult, ProbeType, check_probe_count,
    format_catalog, locale_facts,
};
pub use inspect::{InspectEnvelope, inspect_envelope, inspect_json};
pub use limits::{LimitError, LimitRow, Limits};
pub use locale::{LocaleError, load_pack, resolve_locale_id, valid_locale_id};
pub use prepare::{AssetsInput, PrepareCtx, Prepared, prepare};
pub use preview::{preview_page, preview_page_raw, preview_pages, preview_raw};

// The raw-preview page type rides the `preview_raw` return, re-exported so a
// host types against one surface.
pub use shojiku_render_png::RawPage;
// What a table of limits is written with (`limit`: the row type, `Table`,
// `Set` and the one check), re-exported so a host that keeps limits of its
// own writes its table without a new dependency and hands it, with `Limits`,
// to the pair check of `limits`.
pub use shojiku_core::limit::{self, LimitSpec, OutOfRange};
pub use sources::{Sources, load_sources, load_template, parse_failure, validate_strings};
// What those read under (`Limits::input`), and which document it is.
pub use shojiku_core::{Input, InputLimits};

// Hosts injecting fonts import the pack shape from one place; the verified
// bytes-first constructor is `shojiku_layout::FontStore::load_from_injected`.
pub use shojiku_formatter::InjectedPack;
