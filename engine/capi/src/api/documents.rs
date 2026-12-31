//! The entry points that read a document: `validate`, `render` and `preview`,
//! which take one request envelope and differ in the operation they run, and
//! the `…_with` form of each, which takes the host's `options` before it.

use super::deliver;
use super::work::{Arg, Work};
use crate::ops;
use crate::result::ShojikuResult;

/// The `options` of the operations that have no such argument.
const NO_OPTIONS: Arg = (std::ptr::null(), 0);

/// Validates the sources in the request envelope.
///
/// # Safety
///
/// `request` must point at `request_len` readable bytes for the duration of
/// the call, and `out` must be null or point at one writable slot.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shojiku_validate(
    request: *const u8,
    request_len: usize,
    out: *mut *mut ShojikuResult,
) -> i32 {
    let work = Work::document(NO_OPTIONS, (request, request_len), ops::validate::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}

/// Renders the document to PDF bytes, readable with `shojiku_result_pdf`.
///
/// # Safety
///
/// As [`shojiku_validate`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shojiku_render(
    request: *const u8,
    request_len: usize,
    out: *mut *mut ShojikuResult,
) -> i32 {
    let work = Work::document(NO_OPTIONS, (request, request_len), ops::render::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}

/// Rasterizes the document to PNG pages, readable with
/// `shojiku_result_page_count` and `shojiku_result_page_png`.
///
/// # Safety
///
/// As [`shojiku_validate`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shojiku_preview(
    request: *const u8,
    request_len: usize,
    out: *mut *mut ShojikuResult,
) -> i32 {
    let work = Work::document(NO_OPTIONS, (request, request_len), ops::preview::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}

/// [`shojiku_validate`] under the limits that `options` sets, one JSON object
/// such as `{"limits": {"maxTemplateBytes": 1000000}}`. A null `options` is
/// every default.
///
/// The limits are an argument of their own, and a request that has a `limits`
/// key is refused, because the request may come from whoever the limits guard
/// against.
///
/// # Safety
///
/// As [`shojiku_validate`]; `options` must be null or point at `options_len`
/// readable bytes for the duration of the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shojiku_validate_with(
    options: *const u8,
    options_len: usize,
    request: *const u8,
    request_len: usize,
    out: *mut *mut ShojikuResult,
) -> i32 {
    let options = (options, options_len);
    let work = Work::document(options, (request, request_len), ops::validate::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}

/// [`shojiku_render`] under the limits that `options` sets, as
/// [`shojiku_validate_with`] takes them.
///
/// # Safety
///
/// As [`shojiku_validate_with`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shojiku_render_with(
    options: *const u8,
    options_len: usize,
    request: *const u8,
    request_len: usize,
    out: *mut *mut ShojikuResult,
) -> i32 {
    let options = (options, options_len);
    let work = Work::document(options, (request, request_len), ops::render::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}

/// [`shojiku_preview`] under the limits that `options` sets, as
/// [`shojiku_validate_with`] takes them.
///
/// # Safety
///
/// As [`shojiku_validate_with`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shojiku_preview_with(
    options: *const u8,
    options_len: usize,
    request: *const u8,
    request_len: usize,
    out: *mut *mut ShojikuResult,
) -> i32 {
    let options = (options, options_len);
    let work = Work::document(options, (request, request_len), ops::preview::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}
