//! Turning the caller's raw pointers into Rust slices.
//!
//! This is the ONE module that dereferences anything the caller handed over,
//! which is why the caps live here too: an argument is measured before its
//! bytes are ever looked at, so a hostile length cannot drive an allocation
//! ahead of the check.
//!
//! What this module cannot check is the caller lying about a length — no FFI
//! can. `include/shojiku.h` states that contract; everything short of it is
//! checked here.

use crate::limits::Cap;
use crate::status::Failure;

/// Longest accepted `options` of a call. It holds a value for each limit, so
/// this leaves room for every one many times over, and it is not a limit a
/// caller sets: it is read before any is.
pub(crate) const MAX_OPTIONS_BYTES: Cap = Cap::fixed(64 * 1024);
/// Longest accepted PDF to sign. Comfortably past anything this engine
/// renders, and still a bound.
pub(crate) const MAX_PDF_BYTES: Cap = Cap::fixed(64 * 1024 * 1024);
/// Longest accepted PEM key or certificate. A PEM key is a few kilobytes.
pub(crate) const MAX_KEY_BYTES: Cap = Cap::fixed(64 * 1024);
/// Longest accepted trust-anchor bundle. The same order of magnitude as a
/// certificate, with room for a chain of them; named for its own argument so
/// a refusal says which one was too big.
pub(crate) const MAX_ANCHOR_BYTES: Cap = Cap::fixed(64 * 1024);
/// Longest accepted passphrase.
pub(crate) const MAX_PASSPHRASE_BYTES: Cap = Cap::fixed(1024);
/// Longest accepted signature-algorithm name. The accepted spellings are two
/// short kebab-case words; this leaves room for a mistyped one to be reported
/// as unsupported rather than as oversized.
pub(crate) const MAX_ALGORITHM_BYTES: Cap = Cap::fixed(64);

/// Borrows a required `(pointer, length)` argument as bytes.
///
/// Null is rejected whatever the length says: an argument the surface calls
/// required is never satisfied by a null pointer, and `(NULL, 0)` meaning
/// "empty" would be a second way to say something the caller can already say
/// with a valid pointer. A zero length then never touches the pointer at all,
/// because `slice::from_raw_parts` demands a dereferenceable pointer even for
/// an empty slice.
///
/// The cap is checked before the bytes are looked at, so a hostile length
/// cannot drive work ahead of its own rejection. It is never more than a slice
/// can hold ([`within_a_slice`]).
///
/// # Safety
///
/// When `len` is non-zero, `ptr` must point at `len` initialised bytes that
/// stay valid and unwritten for the duration of the call.
pub(crate) unsafe fn bytes<'a>(
    ptr: *const u8,
    len: usize,
    cap: Cap,
    what: &'static str,
) -> Result<&'a [u8], Failure> {
    if ptr.is_null() {
        return Err(Failure::NullArg(what));
    }
    let cap = within_a_slice(cap);
    if len > cap.max {
        return Err(Failure::TooLarge { what, len, cap });
    }
    if len == 0 {
        return Ok(&[]);
    }
    // SAFETY: `ptr` is non-null, `len` is non-zero and at most `isize::MAX`
    // (all checked just above); the caller's contract, restated in the header,
    // covers validity and immutability of that range for this call.
    Ok(unsafe { std::slice::from_raw_parts(ptr, len) })
}

/// `cap`, or `isize::MAX` bytes when it is higher: a slice may not be longer.
/// Only a cap a caller raised can be, and only on a 32-bit target. No setting
/// raises this one, so it names none.
fn within_a_slice(cap: Cap) -> Cap {
    const MOST: usize = isize::MAX as usize;
    if cap.max > MOST {
        return Cap::fixed(MOST);
    }
    cap
}

/// Borrows an OPTIONAL `(pointer, length)` argument: a null pointer means the
/// argument was not supplied, which is different from an empty one.
///
/// # Safety
///
/// As [`bytes`].
pub(crate) unsafe fn opt_bytes<'a>(
    ptr: *const u8,
    len: usize,
    cap: Cap,
    what: &'static str,
) -> Result<Option<&'a [u8]>, Failure> {
    if ptr.is_null() {
        return Ok(None);
    }
    // SAFETY: the caller's contract, as in `bytes`.
    unsafe { bytes(ptr, len, cap, what) }.map(Some)
}

/// Reads borrowed bytes as UTF-8.
pub(crate) fn text<'a>(bytes: &'a [u8], what: &'static str) -> Result<&'a str, Failure> {
    std::str::from_utf8(bytes).map_err(|_| Failure::InvalidUtf8(what))
}

#[cfg(test)]
mod tests;
