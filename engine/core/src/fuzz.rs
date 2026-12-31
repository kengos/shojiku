//! The fuzz harnesses of the core crate: a template through the parse and the
//! validation (`template`). The fuzz target and its corpus replay test call
//! the same function, so CI runs the assertions the fuzzer does.
//!
//! Doc-hidden `pub` rather than feature-gated, for the reason
//! `shojiku_verify`'s fuzz module gives: a feature-gated entry point is
//! compiled by `clippy --all-features` but invisible to the coverage gate.
//! Nothing here is API.

mod template;

pub use template::template;
