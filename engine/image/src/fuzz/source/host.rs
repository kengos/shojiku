//! The host's side of one asset-source fuzz input: its first line, read as
//! the source rules and the limits the load runs under.

use crate::limits::ImageLimits;
use crate::policy::{AssetMode, AssetPolicy};
use shojiku_core::OutOfRange;
use shojiku_core::limit::Set;

/// What the host decides for one load: the source rules and the limits.
#[derive(Debug, Default)]
pub(super) struct Host {
    pub(super) policy: AssetPolicy,
    pub(super) limits: ImageLimits,
}

/// Reads the host's settings from the first input line: `mode=open|bundled`,
/// `allow=<id>`, `deny=<id>`, `bytes=<maxImageBytes>` and
/// `px=<maxImagePixels>`, separated by spaces; anything else, and a number
/// the limit refuses, keeps the default value.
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
            "bytes" => set(&mut limits, "maxImageBytes", value),
            "px" => set(&mut limits, "maxImagePixels", value),
            _ => {}
        }
    }
    Host { policy, limits }
}

/// Sets the limit `key` to `value` when that is a number, and asserts the
/// answer: accepted from 1 to the most of the limit's row, else refused with
/// the limits as they were.
fn set(limits: &mut ImageLimits, key: &'static str, value: &str) {
    let Ok(given) = value.parse::<u64>() else {
        return;
    };
    let row = ImageLimits::SPECS.iter().find(|spec| spec.key == key);
    let row = row.expect("a listed limit");
    let before = *limits;
    let answer = limits.set(key, given);
    if (1..=row.most).contains(&given) {
        assert_eq!(answer, Set::Done, "{key}={given} was refused");
        assert_eq!(row.value(limits), given, "{key}={given} is not in effect");
    } else {
        let most = row.most;
        assert_eq!(
            answer,
            Set::OutOfRange(OutOfRange { key, given, most }),
            "{key}={given} was not refused as out of range"
        );
        assert_eq!(*limits, before, "a refused value changed the limits");
    }
}
