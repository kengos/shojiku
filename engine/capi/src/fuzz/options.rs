//! The `options` part of an input, and what the harness asserts of it: options
//! over their cap, not UTF-8, not the object they have to be, or with a wrong
//! limit are refused with the status and the kind of that mistake; accepted
//! ones hold exactly the limits their JSON names, each within its range, and
//! the defaults for the rest. Whether options are refused is taken from the
//! `read` under test, so good ones that it refuses pass here: the tests in
//! `tests/capi/limits` look for those.

use super::RequestPaths;
use crate::input::MAX_OPTIONS_BYTES;
use crate::limits::{HostLimits, RequestLimits};
use crate::options::read;
use crate::status::{
    Failure, SHOJIKU_ERR_INVALID_REQUEST, SHOJIKU_ERR_INVALID_UTF8, SHOJIKU_ERR_TOO_LARGE,
};
use serde_json::{Map, Value};
use shojiku_authoring::Limits;
use shojiku_authoring::limits::{rows, values};
use std::collections::BTreeMap;

/// The options and the envelope of an input: what is before its first NUL
/// byte and what is after, or no options when it has none.
pub(super) fn split(data: &[u8]) -> (Option<&[u8]>, &[u8]) {
    match data.iter().position(|byte| *byte == 0) {
        Some(at) => (Some(&data[..at]), &data[at + 1..]),
        None => (None, data),
    }
}

/// The limits `options` set, or the status and the kind the call has to refuse
/// them with.
pub(super) fn limits(
    options: Option<&[u8]>,
    paths: &mut RequestPaths,
) -> Result<HostLimits, (i32, &'static str)> {
    let Some(raw) = options else {
        return Ok(HostLimits::default());
    };
    if raw.len() > MAX_OPTIONS_BYTES.max {
        return Err((SHOJIKU_ERR_TOO_LARGE, "too_large"));
    }
    let Ok(text) = std::str::from_utf8(raw) else {
        return Err((SHOJIKU_ERR_INVALID_UTF8, "invalid_utf8"));
    };
    match read(options) {
        Ok(limits) => {
            assert_accepted(text, &limits);
            paths.options_accepted = true;
            Ok(limits)
        }
        Err(Failure::InvalidLimit(_)) => {
            paths.limit_refused = true;
            Err((SHOJIKU_ERR_INVALID_REQUEST, "invalid_limit"))
        }
        Err(_) => {
            paths.options_refused = true;
            Err((SHOJIKU_ERR_INVALID_REQUEST, "invalid_request"))
        }
    }
}

/// The envelope to run under `limits`: an empty one when they raise a limit on
/// the document, so that a run keeps to the bounds the defaults give it.
pub(super) fn envelope<'a>(limits: &HostLimits, data: &'a [u8]) -> &'a [u8] {
    let mut set = limits.engine.values().zip(Limits::specs());
    if set.any(|((_, value), row)| value > row.default) {
        return &[];
    }
    data
}

/// Asserts that accepted options are an object of `limits` alone, and that
/// `limits` holds each value it names and the default of every other.
pub(super) fn assert_accepted(text: &str, limits: &HostLimits) {
    let options: Map<String, Value> =
        serde_json::from_str(text).expect("accepted options are not a JSON object");
    assert!(
        options.keys().all(|key| key == "limits"),
        "options with an unknown key were accepted"
    );
    let empty = Map::new();
    let named = match options.get("limits") {
        Some(limits) => limits.as_object().expect("accepted limits are no object"),
        None => &empty,
    };
    let mut expected = BTreeMap::new();
    let mut most = BTreeMap::new();
    for row in Limits::specs().chain(rows(RequestLimits::SPECS, RequestLimits::default())) {
        expected.insert(row.key, row.default);
        most.insert(row.key, row.most);
    }
    for (key, value) in named {
        let slot = expected.get_mut(key.as_str());
        let slot = slot.expect("an unknown limit was accepted");
        *slot = value.as_u64().expect("a limit that is no whole number");
        assert!(
            (1..=most[key.as_str()]).contains(slot),
            "`{key}` was accepted outside its range"
        );
    }
    let set = limits.engine.values();
    let set = set.chain(values(RequestLimits::SPECS, limits.request));
    assert_eq!(
        set.collect::<BTreeMap<_, _>>(),
        expected,
        "the options set other limits than they name"
    );
}
