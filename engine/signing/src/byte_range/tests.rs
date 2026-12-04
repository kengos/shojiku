//! Unit tests for `signed_parts`: the two parts a `/ByteRange` selects and
//! the errors for a range that does not lie inside the document.

use super::*;

#[test]
fn signed_parts_returns_the_bytes_of_both_ranges_first_range_first() {
    let bytes = b"AAAA<00>BBBB";
    assert_eq!(
        signed_parts(bytes, [0, 4, 8, 4]),
        Ok([b"AAAA".as_slice(), b"BBBB".as_slice()])
    );
}

#[test]
fn signed_parts_refuses_a_range_whose_end_overflows_usize() {
    assert_eq!(
        signed_parts(b"AAAA", [1, usize::MAX, 0, 0]),
        Err(SigningError::OutOfRange {
            offset: 1,
            what: "a signed range that runs past the end of the address space",
        })
    );
    assert_eq!(
        signed_parts(b"AAAA", [0, 1, 2, usize::MAX]),
        Err(SigningError::OutOfRange {
            offset: 2,
            what: "a signed range that runs past the end of the address space",
        })
    );
}

#[test]
fn signed_parts_refuses_a_first_range_that_ends_past_the_document() {
    assert_eq!(
        signed_parts(b"AAAA", [1, 4, 0, 0]),
        Err(SigningError::OutOfRange {
            offset: 1,
            what: "a signed range that lies outside the prepared document",
        })
    );
}

#[test]
fn signed_parts_refuses_a_second_range_that_ends_past_the_document() {
    assert_eq!(
        signed_parts(b"AAAA", [0, 1, 3, 2]),
        Err(SigningError::OutOfRange {
            offset: 3,
            what: "a signed range that lies outside the prepared document",
        })
    );
}

#[test]
fn signed_parts_returns_an_empty_part_for_a_zero_length_range_at_the_end() {
    assert_eq!(
        signed_parts(b"AAAA", [0, 4, 4, 0]),
        Ok([b"AAAA".as_slice(), b"".as_slice()])
    );
}

#[test]
fn signed_parts_reports_the_first_range_when_both_ranges_lie_outside_the_document() {
    assert_eq!(
        signed_parts(b"AAAA", [1, 4, 2, usize::MAX]),
        Err(SigningError::OutOfRange {
            offset: 1,
            what: "a signed range that lies outside the prepared document",
        })
    );
}
