//! `definitions`: the OpenAPI-shaped data dictionary, which carries its own
//! recursive schema walk (depth and node caps) on top of the YAML parse, read
//! under the default limits and with the deepest schema a host can allow.
//!
//! The harness is in `shojiku_core::fuzz`, where the corpus replay test runs
//! the same code.
#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    if let Ok(text) = std::str::from_utf8(data) {
        let _ = shojiku_core::fuzz::definitions_at_both_depths(text);
    }
});
