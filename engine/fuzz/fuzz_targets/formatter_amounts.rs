//! One number formatted as a currency, a quantity and a percentage, rendered
//! against the ja-JP pack with a hostile overlay of its separators, symbols,
//! names, unit words and layouts. The check: each text is the layout with
//! each value put in as written.
//!
//! The harness lives in `shojiku_formatter::fuzz`, where the corpus replay
//! test runs the same code.
#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    if let Ok(text) = std::str::from_utf8(data) {
        let _ = shojiku_formatter::fuzz::number_layouts(text);
    }
});
