//! The `/ByteRange` value a signature declares, and the bytes it selects.
//!
//! The signer digests, and the verifier concatenates, the two slices that
//! [`signed_parts`] returns, so selecting the bytes of a document by a
//! `/ByteRange` value is implemented in one function for both crates. Which
//! `/ByteRange` value is acceptable is decided elsewhere: the signer computes
//! the value in `compute_byte_range`, and the verifier checks the value in
//! its own `check_coverage`.

use crate::error::{Result, SigningError};

#[cfg(test)]
mod tests;

/// The four `/ByteRange` fields: the first range's offset, the first range's
/// length, the second range's offset, and the second range's length.
pub type ByteRange = [usize; 4];

/// The two parts of `bytes` that `range` selects, first range first.
///
/// # Errors
///
/// Returns [`SigningError::OutOfRange`], carrying the offset of the range
/// that failed, when the offset plus the length of a range overflows
/// `usize`, or when a range ends past the end of `bytes`. The first range is
/// checked before the second; for each range, the overflow is checked before
/// the end of `bytes`. The `what` text names "the prepared document" because
/// the signer, the first caller, prepared the document; every other caller
/// receives the same text.
pub fn signed_parts(bytes: &[u8], range: ByteRange) -> Result<[&[u8]; 2]> {
    let [first_at, first_len, second_at, second_len] = range;
    Ok([
        part(bytes, first_at, first_len)?,
        part(bytes, second_at, second_len)?,
    ])
}

/// The `len` bytes of `bytes` that start at offset `at`.
fn part(bytes: &[u8], at: usize, len: usize) -> Result<&[u8]> {
    let end = at.checked_add(len).ok_or(SigningError::OutOfRange {
        offset: at,
        what: "a signed range that runs past the end of the address space",
    })?;
    bytes.get(at..end).ok_or(SigningError::OutOfRange {
        offset: at,
        what: "a signed range that lies outside the prepared document",
    })
}
