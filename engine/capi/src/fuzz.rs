//! The fuzz harness of the C ABI, which the `capi_request` fuzz target of
//! the `host` group (`make engine:fuzz FUZZ_GROUP=host`) and the corpus
//! replay test both call.
//!
//! An SDK passes `shojiku_validate` the request envelope as a pointer and
//! a length, then reads the result handle through the `shojiku_result_*`
//! accessors and frees it. The harness makes exactly those calls with the
//! fuzz input as the envelope. An input with a NUL byte, which no JSON holds,
//! is the `options` of `shojiku_validate_with` before it and the envelope
//! after it; one without is run through both functions, the second with no
//! options, and gives the same result. It asserts: the status is never
//! `SHOJIKU_ERR_PANIC` (the C ABI's `catch_unwind` turns a panic into that
//! status; under the fuzzer, libfuzzer-sys's panic hook aborts first, so
//! this assertion is what reports a panic in the corpus replay test); a
//! handle is always returned; bytes that are not UTF-8
//! give `SHOJIKU_ERR_INVALID_UTF8`; an envelope the parser refuses gives
//! `SHOJIKU_ERR_INVALID_REQUEST`, including a `scale` outside
//! `0 < scale <= 10` and an asset id list over 256 entries; an accepted
//! envelope gives `SHOJIKU_OK`, and the result's success flag is 0 exactly
//! when its diagnostics hold an error; the diagnostics and error texts are
//! JSON (the diagnostics in the engine's own diagnostics shape), and an
//! error message holds no character the echo guard strips and at most
//! `MAX_MESSAGE` characters; and the same input gives the same result
//! twice. What it asserts of the options is in `options`.
//!
//! Doc-hidden `pub` rather than feature-gated, for the reason
//! `shojiku_verify`'s fuzz module gives: a feature-gated entry point is
//! compiled by `clippy --all-features` but invisible to the coverage gate.
//! Nothing here is API.

use crate::request::Request;
use crate::status::{
    SHOJIKU_ERR_INVALID_REQUEST, SHOJIKU_ERR_INVALID_UTF8, SHOJIKU_ERR_PANIC,
    SHOJIKU_ERR_TOO_LARGE, SHOJIKU_OK,
};
use serde_json::Value;
use shojiku_diagnostics::Diagnostics;

mod options;
mod outcome;
#[cfg(test)]
mod tests;

use outcome::{assert_failed, call, call_with, error_field};

/// Which assertions one input checked on a result a no-op engine would not
/// give, for the replay test's positive controls. Each flag is set after the
/// assertion it guards passed.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct RequestPaths {
    /// Bytes that are not UTF-8 gave `SHOJIKU_ERR_INVALID_UTF8`.
    pub invalid_utf8: bool,
    /// An envelope the parser refuses gave `SHOJIKU_ERR_INVALID_REQUEST`.
    pub invalid_request: bool,
    /// An envelope refused only for its `scale`: serde reads it and the
    /// asset id lists are within the cap, so a parser without the `scale`
    /// bound would accept it.
    pub scale_refused: bool,
    /// An envelope refused only for an asset id list over 256 entries:
    /// serde reads it and the `scale` is in range.
    pub too_many_ids: bool,
    /// A document that validates gave `SHOJIKU_OK` with success 1.
    pub valid: bool,
    /// A document with error diagnostics gave `SHOJIKU_OK` with success 0.
    pub refused: bool,
    /// Options that are not the object they have to be were refused.
    pub options_refused: bool,
    /// Options whose only mistake is a limit were refused as `invalid_limit`.
    pub limit_refused: bool,
    /// Options were accepted, and hold the limits their JSON names.
    pub options_accepted: bool,
    /// An envelope longer than `maxRequestBytes` was refused.
    pub over_request: bool,
}

/// The most entries an asset id list of the envelope may hold.
const MAX_IDS: usize = 256;

/// The asset id lists of the envelope.
const ID_LISTS: [&str; 2] = ["allowDynamicImage", "denyDynamicImage"];

/// Whether `scale` is within the envelope's `0 < scale <= 10`.
fn scale_in_range(scale: f64) -> bool {
    scale > 0.0 && scale <= 10.0
}

/// Validates one fuzz input through the C ABI and asserts the properties
/// in the module documentation.
///
/// # Panics
///
/// Panics when a property fails; the message names it.
pub fn request(data: &[u8]) -> RequestPaths {
    let (given, data) = options::split(data);
    let mut paths = RequestPaths::default();
    let limits = match options::limits(given, &mut paths) {
        Ok(limits) => limits,
        Err((status, kind)) => {
            assert_failed(&call_with(given, data), status, kind);
            return paths;
        }
    };
    let data = options::envelope(&limits, data);
    let outcome = call_with(given, data);
    let again = match given {
        Some(_) => call_with(given, data),
        None => call(data),
    };
    assert_eq!(outcome, again, "the same request gave a different result");
    assert_ne!(
        outcome.status, SHOJIKU_ERR_PANIC,
        "the call panicked: {}",
        outcome.error
    );
    if data.len() > limits.request.cap().max {
        assert_failed(&outcome, SHOJIKU_ERR_TOO_LARGE, "too_large");
        paths.over_request = true;
        return paths;
    }
    let Ok(text) = std::str::from_utf8(data) else {
        assert_failed(&outcome, SHOJIKU_ERR_INVALID_UTF8, "invalid_utf8");
        paths.invalid_utf8 = true;
        return paths;
    };
    if Request::parse(text).is_err() {
        assert_failed(&outcome, SHOJIKU_ERR_INVALID_REQUEST, "invalid_request");
        paths.invalid_request = true;
        record_bounds(text, &mut paths);
        return paths;
    }
    assert_accepted_bounds(text);
    assert_eq!(
        outcome.status, SHOJIKU_OK,
        "an accepted envelope did not give SHOJIKU_OK"
    );
    let diagnostics: Diagnostics = serde_json::from_str(&outcome.diagnostics)
        .expect("the diagnostics are not diagnostics JSON");
    assert_eq!(
        outcome.success == 0,
        diagnostics.has_errors(),
        "the success flag disagrees with the diagnostics"
    );
    if outcome.success == 0 {
        assert_eq!(
            error_field(&outcome, "kind"),
            "document",
            "a refused document has another kind"
        );
        paths.refused = true;
    } else {
        assert!(
            outcome.error.is_empty(),
            "a valid document carries an error"
        );
        paths.valid = true;
    }
    paths
}

/// Asserts that an envelope the parser accepted holds a `scale` within
/// `0 < scale <= 10` and asset id lists of at most 256 entries, read from
/// the JSON itself rather than through the parser.
fn assert_accepted_bounds(text: &str) {
    let envelope: Value = serde_json::from_str(text).expect("an accepted envelope is JSON");
    if let Some(scale) = envelope.get("scale").and_then(Value::as_f64) {
        assert!(scale_in_range(scale), "a scale of {scale} was accepted");
    }
    for key in ID_LISTS {
        let count = envelope
            .get(key)
            .and_then(Value::as_array)
            .map_or(0, Vec::len);
        assert!(
            count <= MAX_IDS,
            "`{key}` with {count} entries was accepted"
        );
    }
}

/// Records whether an envelope that serde reads was refused by exactly
/// one of the two bounds `Request::parse` adds: a parser without that
/// bound would accept the envelope, and [`assert_accepted_bounds`] would
/// fail on it.
fn record_bounds(text: &str, paths: &mut RequestPaths) {
    let Ok(request) = serde_json::from_str::<Request>(text) else {
        return;
    };
    match (
        request.check_asset_ids().is_ok(),
        request.check_scale().is_ok(),
    ) {
        (true, false) => paths.scale_refused = true,
        (false, true) => paths.too_many_ids = true,
        _ => {}
    }
}
