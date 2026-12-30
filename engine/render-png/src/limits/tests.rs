//! The table of the PNG limits: its rows as literal numbers, what `set`
//! accepts, and that every field has exactly one row.

use super::*;
use shojiku_core::OutOfRange;

/// Every field, taken apart without `..`: a field added to [`PngLimits`]
/// does not compile here until it is listed, and a field listed here with no
/// row fails [`every_field_has_one_row_that_sets_it_alone`].
fn fields(limits: &PngLimits) -> [u64; 1] {
    let PngLimits { max_pixels } = *limits;
    [max_pixels]
}

#[test]
fn the_table_is_one_row_with_these_numbers() {
    let defaults = PngLimits::default();
    let rows: Vec<(&str, u64, u64)> = PngLimits::SPECS
        .iter()
        .map(|spec| (spec.key, spec.value(&defaults), spec.most))
        .collect();
    assert_eq!(rows, [("maxPreviewPixels", 64_000_000, 536_870_911)]);
    assert!(PngLimits::SPECS.iter().all(|spec| spec.doc.ends_with('.')));
    assert_eq!(defaults.max_pixels(), 64_000_000);
}

#[test]
fn the_most_is_the_largest_canvas_of_at_most_i32_max_bytes() {
    let most = PngLimits::SPECS[0].most;
    assert!(most * 4 <= 2_147_483_647);
    assert!((most + 1) * 4 > 2_147_483_647);
}

#[test]
fn no_most_is_past_u32_max() {
    // A row whose field is a `usize` converts the value it is given; on a
    // 32-bit target that loses nothing only up to `u32::MAX`.
    for spec in PngLimits::SPECS {
        assert!(spec.most <= 4_294_967_295, "{}", spec.key);
    }
}

#[test]
fn every_field_has_one_row_that_sets_it_alone() {
    let defaults = PngLimits::default();
    assert_eq!(PngLimits::SPECS.len(), fields(&defaults).len());
    let mut written = vec![false; fields(&defaults).len()];
    for spec in PngLimits::SPECS {
        let mut limits = defaults;
        assert_eq!(limits.set(spec.key, 7), Set::Done, "{}", spec.key);
        assert_eq!(spec.value(&limits), 7, "{}", spec.key);
        let changed: Vec<usize> = (0..written.len())
            .filter(|&i| fields(&limits)[i] != fields(&defaults)[i])
            .collect();
        assert_eq!(changed.len(), 1, "{} wrote {changed:?}", spec.key);
        assert_eq!(fields(&limits)[changed[0]], 7, "{}", spec.key);
        assert!(!written[changed[0]], "{} shares a field", spec.key);
        written[changed[0]] = true;
    }
    assert_eq!(written, [true]);
}

#[test]
fn set_accepts_one_to_the_most() {
    for value in [1, 63_999_999, 64_000_000, 64_000_001, 536_870_911] {
        let mut limits = PngLimits::default();
        assert_eq!(limits.set("maxPreviewPixels", value), Set::Done);
        assert_eq!(limits.max_pixels(), value);
    }
}

#[test]
fn set_refuses_zero_and_one_past_the_most_and_keeps_the_value() {
    for given in [0, 536_870_912, 4_294_967_295, u64::MAX] {
        let mut limits = PngLimits::default();
        assert_eq!(
            limits.set("maxPreviewPixels", given),
            Set::OutOfRange(OutOfRange {
                key: "maxPreviewPixels",
                given,
                most: 536_870_911
            })
        );
        assert_eq!(limits, PngLimits::default());
    }
}

#[test]
fn a_key_of_another_crate_is_not_mine() {
    for key in ["maxPages", "maxpreviewpixels", "max_pixels", ""] {
        let mut limits = PngLimits::default();
        assert_eq!(limits.set(key, 10), Set::NotMine);
        assert_eq!(limits, PngLimits::default());
    }
}

#[test]
fn the_table_answers_through_the_trait_as_through_set() {
    fn offer<T: Table>(table: &mut T, key: &str, value: u64) -> (bool, Set) {
        (T::has(key), table.set(key, value))
    }
    let mut limits = PngLimits::default();
    assert_eq!(offer(&mut limits, "maxPreviewPixels", 9), (true, Set::Done));
    assert_eq!(limits.max_pixels(), 9);
    assert_eq!(
        offer(&mut limits, "maxPreviewPixels", 0),
        (
            true,
            Set::OutOfRange(OutOfRange {
                key: "maxPreviewPixels",
                given: 0,
                most: 536_870_911
            })
        )
    );
    assert_eq!(offer(&mut limits, "maxPages", 9), (false, Set::NotMine));
    assert_eq!(limits.max_pixels(), 9);
}
