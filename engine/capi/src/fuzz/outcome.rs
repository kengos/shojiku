//! One call of the C ABI as the harness makes it: the entry point, the
//! accessors an SDK reads the result through and the free, and the shape
//! every failure has.

use crate::result::{
    ShojikuResult, shojiku_result_diagnostics_json, shojiku_result_error_json, shojiku_result_free,
    shojiku_result_success,
};
use crate::status::SHOJIKU_OK;
use crate::{shojiku_validate, shojiku_validate_with};
use serde_json::Value;
use shojiku_diagnostics::{MAX_MESSAGE, sanitize};

/// What one call returned, read through the accessors.
#[derive(Debug, PartialEq)]
pub(super) struct Outcome {
    pub(super) status: i32,
    pub(super) success: i32,
    pub(super) diagnostics: String,
    pub(super) error: String,
}

/// Asserts a call-level failure: `status`, a zero success flag, no
/// diagnostics, and an error of `kind`.
pub(super) fn assert_failed(outcome: &Outcome, status: i32, kind: &str) {
    assert_eq!(outcome.status, status, "a refused call gave another status");
    assert_eq!(outcome.success, 0, "a refused call reports success");
    assert!(
        outcome.diagnostics.is_empty(),
        "a refused call carries diagnostics"
    );
    assert_eq!(
        error_field(outcome, "kind"),
        kind,
        "a refused call has another kind"
    );
}

/// One string field of the error JSON, after asserting the error's shape
/// and the bound on its message.
pub(super) fn error_field(outcome: &Outcome, field: &str) -> String {
    let error: Value = serde_json::from_str(&outcome.error).expect("the error is not JSON");
    let message = error["message"].as_str().expect("the error has no message");
    assert!(error["step"].is_string(), "the error has no step");
    assert_eq!(
        sanitize(message, MAX_MESSAGE),
        message,
        "the error message is over MAX_MESSAGE characters or holds a stripped character"
    );
    error[field].as_str().unwrap_or_default().to_string()
}

/// Calls `shojiku_validate` with `data`.
pub(super) fn call(data: &[u8]) -> Outcome {
    let mut handle: *mut ShojikuResult = std::ptr::null_mut();
    // SAFETY: `data` is `data.len()` readable bytes for the whole call, and
    // `handle` is one writable slot.
    let status = unsafe { shojiku_validate(data.as_ptr(), data.len(), &raw mut handle) };
    taken(status, handle)
}

/// Calls `shojiku_validate_with` with `options`, a null pointer for none, and
/// `data`.
pub(super) fn call_with(options: Option<&[u8]>, data: &[u8]) -> Outcome {
    let (ptr, len) = options.map_or((std::ptr::null(), 0), |raw| (raw.as_ptr(), raw.len()));
    let mut handle: *mut ShojikuResult = std::ptr::null_mut();
    let out = &raw mut handle;
    // SAFETY: `ptr` is null or `len` readable bytes, and the rest is as in
    // `call`.
    let status = unsafe { shojiku_validate_with(ptr, len, data.as_ptr(), data.len(), out) };
    taken(status, handle)
}

/// Reads a returned handle back through the accessors an SDK uses, then frees
/// it.
fn taken(status: i32, handle: *mut ShojikuResult) -> Outcome {
    assert!(!handle.is_null(), "the call returned no result handle");
    let mut success = -1;
    // SAFETY: `handle` is the live handle the call returned, and `success`
    // is one writable `int32_t`.
    let read = unsafe { shojiku_result_success(handle, &raw mut success) };
    assert_eq!(read, SHOJIKU_OK, "reading the success flag failed");
    let outcome = Outcome {
        status,
        success,
        diagnostics: text(handle, shojiku_result_diagnostics_json),
        error: text(handle, shojiku_result_error_json),
    };
    // SAFETY: `handle` is live and freed exactly once, here.
    unsafe { shojiku_result_free(handle) };
    outcome
}

/// The accessor signature shared by the JSON texts of a result.
type Accessor = unsafe extern "C" fn(*const ShojikuResult, *mut *const u8, *mut usize) -> i32;

/// Reads one text of a live result through `accessor`, as UTF-8.
fn text(handle: *const ShojikuResult, accessor: Accessor) -> String {
    let mut ptr: *const u8 = std::ptr::null();
    let mut len = 0;
    // SAFETY: `handle` is live, and `ptr` and `len` are writable slots.
    let read = unsafe { accessor(handle, &raw mut ptr, &raw mut len) };
    assert_eq!(read, SHOJIKU_OK, "reading a result text failed");
    let bytes = if len == 0 {
        &[][..]
    } else {
        // SAFETY: the accessor points `ptr` at `len` bytes owned by the
        // handle, which stays live until `taken` frees it.
        unsafe { std::slice::from_raw_parts(ptr, len) }
    };
    String::from_utf8(bytes.to_vec()).expect("a result text is not UTF-8")
}
