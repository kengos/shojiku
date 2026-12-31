//! Stack: a document at the YAML door's depth bound, and definitions at the
//! largest `maxSchemaDepth`, read from a caller thread whose stack is far
//! smaller than that read needs.
//!
//! The host decides how big its threads' stacks are, and an FFI SDK calls in
//! from whichever thread its user is on. So the library cannot assume the
//! caller's stack, and this suite calls it from one too small for the read.

use super::*;
use shojiku_core::yaml::MAX_DEPTH;

/// Smaller than either build needs, so the read only fits because the
/// library does not run it on this thread.
const SMALL_CALLER_STACK: usize = 256 << 10;

const TEMPLATE: &str =
    "sections:\n  body:\n    type: flow\n    items: [ { type: text, text: deep } ]\n";

/// Params nested to the depth bound, as arrays and as objects, validated from
/// a thread of [`SMALL_CALLER_STACK`].
#[test]
fn params_at_the_depth_bound_read_from_a_small_caller_stack() {
    for params in [
        format!("{}1{}", "[".repeat(MAX_DEPTH), "]".repeat(MAX_DEPTH)),
        format!("{}1{}", "{\"a\":".repeat(MAX_DEPTH), "}".repeat(MAX_DEPTH)),
    ] {
        let request = envelope(json!({ "template": TEMPLATE, "params": params }));
        assert_eq!(validated_from_a_small_stack(request, None), clean());
    }
}

/// The same with definitions of 64 levels, the most `maxSchemaDepth` can be:
/// 31 lists of objects, each in a row of the one before, a list and a string.
#[test]
fn definitions_at_the_largest_schema_depth_read_from_a_small_caller_stack() {
    let row = "type: array, items: { type: object, properties: { n: { ".repeat(31);
    let definitions = format!(
        "type: object\nproperties: {{ n: {{ {row}type: array, items: {{ type: string }}{} }} }}\n",
        " } } }".repeat(31)
    );
    let params = format!(
        "{}{{\"n\": [\"x\"]}}{}",
        "{\"n\": [".repeat(31),
        "]}".repeat(31)
    );
    let request = envelope(json!({
        "template": TEMPLATE, "definitions": definitions, "params": params,
    }));
    let at = |options| validated_from_a_small_stack(request.clone(), Some(options));
    assert_eq!(at(br#"{"limits":{"maxSchemaDepth":64}}"#), clean());

    // One level less refuses them, so they do have 64.
    let (status, success, diagnostics) = at(br#"{"limits":{"maxSchemaDepth":63}}"#);
    assert_eq!((status, success), (SHOJIKU_OK, false));
    assert!(
        diagnostics.contains("schema nests deeper than 63 levels"),
        "{diagnostics}"
    );
}

/// The status, the success and the diagnostics of one call.
type Validated = (i32, bool, String);

/// What a call with nothing to report gives back.
fn clean() -> Validated {
    (SHOJIKU_OK, true, r#"{"items":[]}"#.to_string())
}

/// Validates `request` on a thread of [`SMALL_CALLER_STACK`].
fn validated_from_a_small_stack(request: Vec<u8>, options: Option<&'static [u8]>) -> Validated {
    std::thread::Builder::new()
        .stack_size(SMALL_CALLER_STACK)
        .spawn(move || {
            let (status, out) = match options {
                None => call(shojiku_validate, &request),
                Some(options) => {
                    let mut out: *mut ShojikuResult = std::ptr::null_mut();
                    let (ptr, len) = (options.as_ptr(), options.len());
                    // SAFETY: both pairs are live buffers, and `out` is a
                    // local slot.
                    let status = unsafe {
                        shojiku_validate_with(ptr, len, request.as_ptr(), request.len(), &mut out)
                    };
                    (status, out)
                }
            };
            let read = (status, succeeded(out), diagnostics_of(out));
            // SAFETY: this thread owns the handle it just received, and
            // what the caller needs was copied out of it above.
            unsafe { shojiku_result_free(out) };
            read
        })
        .expect("a small-stack caller thread")
        .join()
        .expect("the caller thread returns")
}
