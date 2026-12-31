//! The entry points that read a document: `validate`, `render` and `preview`,
//! which take one request envelope and differ in the operation they run.

use super::deliver;
use super::work::Work;
use crate::ops;
use crate::result::ShojikuResult;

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
    let work = Work::document((request, request_len), ops::validate::run);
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
    let work = Work::document((request, request_len), ops::render::run);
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
    let work = Work::document((request, request_len), ops::preview::run);
    // SAFETY: the caller's contract, as documented above and in the header.
    unsafe { deliver(out, work) }
}
