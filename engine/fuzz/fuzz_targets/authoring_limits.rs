//! A host's `limits` pairs through `Limits::from_json_pairs`: any key text
//! and any JSON value. The check: the answer is the whole one worked out from
//! the pairs and the listed limits, every refusal in order or every value in
//! effect.
//!
//! The harness is in `shojiku_authoring::fuzz`, where the corpus replay
//! test runs the same code.
#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    if let Ok(text) = std::str::from_utf8(data) {
        let _ = shojiku_authoring::fuzz::limits(text);
    }
});
