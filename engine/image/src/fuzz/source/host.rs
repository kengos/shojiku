//! The host's side of one asset-source fuzz input: its first line, read as
//! the source rules and the limits the load runs under.

use crate::limits::ImageLimits;
use crate::policy::{AssetMode, AssetPolicy};

/// What the host decides for one load: the source rules and the limits.
#[derive(Debug, Default)]
pub(super) struct Host {
    pub(super) policy: AssetPolicy,
    pub(super) limits: ImageLimits,
}

/// Reads the host's settings from the first input line: `mode=open|bundled`,
/// `allow=<id>`, `deny=<id>`, `bytes=<cap>` and `px=<cap>`, separated by
/// spaces; anything else keeps the default value.
pub(super) fn settings(line: &str) -> Host {
    let Host {
        mut policy,
        mut limits,
    } = Host::default();
    for (key, value) in line.split(' ').filter_map(|token| token.split_once('=')) {
        match key {
            "mode" if value == "bundled" => policy.mode = AssetMode::BundledOnly,
            "allow" => policy.dynamic_allow.push(value.to_string()),
            "deny" => policy.dynamic_deny.push(value.to_string()),
            "bytes" => limits = value.parse().map_or(limits, |v| limits.with_max_bytes(v)),
            "px" => limits = value.parse().map_or(limits, |v| limits.with_max_pixels(v)),
            _ => {}
        }
    }
    Host { policy, limits }
}
