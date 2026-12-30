//! The table of the layout limits: its rows as literal numbers, what `set`
//! accepts, and that every field has exactly one row.

use super::*;
use shojiku_core::OutOfRange;

/// Every field, taken apart without `..`: a field added to [`LayoutLimits`]
/// does not compile here until it is listed, and a field listed here with no
/// row fails [`every_field_has_one_row_that_sets_it_alone`].
fn fields(limits: &LayoutLimits) -> [u64; 2] {
    let LayoutLimits {
        max_pages,
        max_list_entries,
    } = *limits;
    [max_pages as u64, max_list_entries as u64]
}

#[test]
fn the_table_is_these_rows_with_these_numbers() {
    let defaults = LayoutLimits::default();
    let rows: Vec<(&str, u64, u64)> = LayoutLimits::SPECS
        .iter()
        .map(|spec| (spec.key, spec.value(&defaults), spec.most))
        .collect();
    assert_eq!(
        rows,
        [
            ("maxPages", 500, 4_294_967_294),
            ("maxListEntries", 1_000, 4_294_967_295),
        ]
    );
    assert!(
        LayoutLimits::SPECS
            .iter()
            .all(|spec| spec.doc.ends_with('.'))
    );
    assert_eq!(defaults.max_pages(), 500);
    assert_eq!(defaults.max_list_entries(), 1_000);
}

#[test]
fn no_most_is_past_u32_max() {
    // Both fields are a `usize`, which on a 32-bit target holds no more.
    for spec in LayoutLimits::SPECS {
        assert!(spec.most <= 4_294_967_295, "{}", spec.key);
    }
}

#[test]
fn one_page_more_than_the_most_fits_32_bits() {
    // The sheets of a char grid are counted one past the page limit.
    let most = LayoutLimits::SPECS[0].most;
    assert_eq!(most + 1, u64::from(u32::MAX));
}

#[test]
fn every_field_has_one_row_that_sets_it_alone() {
    let defaults = LayoutLimits::default();
    assert_eq!(LayoutLimits::SPECS.len(), fields(&defaults).len());
    let mut written = vec![false; fields(&defaults).len()];
    for spec in LayoutLimits::SPECS {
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
    assert_eq!(written, [true, true]);
}

#[test]
fn set_accepts_one_to_the_most() {
    for spec in LayoutLimits::SPECS {
        for value in [1, 499, 500, 501, 1_000, 1_001, spec.most] {
            let mut limits = LayoutLimits::default();
            assert_eq!(limits.set(spec.key, value), Set::Done, "{}", spec.key);
            assert_eq!(spec.value(&limits), value, "{}", spec.key);
        }
    }
    let mut limits = LayoutLimits::default();
    assert_eq!(limits.set("maxPages", 2), Set::Done);
    assert_eq!(limits.set("maxListEntries", 3), Set::Done);
    assert_eq!((limits.max_pages(), limits.max_list_entries()), (2, 3));
}

#[test]
fn set_refuses_zero_and_one_past_the_most_and_keeps_the_value() {
    for (key, most) in [
        ("maxPages", 4_294_967_294),
        ("maxListEntries", 4_294_967_295),
    ] {
        for given in [0, most + 1, u64::MAX] {
            let mut limits = LayoutLimits::default();
            assert_eq!(
                limits.set(key, given),
                Set::OutOfRange(OutOfRange { key, given, most })
            );
            assert_eq!(limits, LayoutLimits::default());
        }
    }
}

#[test]
fn a_key_of_another_crate_is_not_mine() {
    for key in ["maxPreviewPixels", "maxpages", "max_pages", ""] {
        let mut limits = LayoutLimits::default();
        assert_eq!(limits.set(key, 10), Set::NotMine);
        assert_eq!(limits, LayoutLimits::default());
    }
}

#[test]
fn the_table_answers_through_the_trait_as_through_set() {
    fn offer<T: Table>(table: &mut T, key: &str, value: u64) -> (bool, Set) {
        (T::has(key), table.set(key, value))
    }
    let mut limits = LayoutLimits::default();
    assert_eq!(offer(&mut limits, "maxPages", 9), (true, Set::Done));
    assert_eq!(limits.max_pages(), 9);
    assert_eq!(
        offer(&mut limits, "maxPages", 0),
        (
            true,
            Set::OutOfRange(OutOfRange {
                key: "maxPages",
                given: 0,
                most: 4_294_967_294
            })
        )
    );
    assert_eq!(
        offer(&mut limits, "maxPreviewPixels", 9),
        (false, Set::NotMine)
    );
    assert_eq!(limits.max_pages(), 9);
}
