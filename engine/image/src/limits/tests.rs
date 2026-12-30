//! The table of the image limits: its rows as literal numbers, what `set`
//! accepts, and that every field has exactly one row.

use super::*;
use shojiku_core::OutOfRange;

/// Every field, taken apart without `..`: a field added to [`ImageLimits`]
/// does not compile here until it is listed, and a field listed here with no
/// row fails [`every_field_has_one_row_that_sets_it_alone`].
fn fields(limits: &ImageLimits) -> [u64; 4] {
    let ImageLimits {
        max_bytes,
        max_pixels,
        max_svg_nodes,
        max_cell_images,
    } = *limits;
    [
        max_bytes as u64,
        max_pixels,
        max_svg_nodes as u64,
        max_cell_images as u64,
    ]
}

#[test]
fn the_table_is_these_rows_with_these_numbers() {
    let defaults = ImageLimits::default();
    let rows: Vec<(&str, u64, u64)> = ImageLimits::SPECS
        .iter()
        .map(|spec| (spec.key, spec.value(&defaults), spec.most))
        .collect();
    assert_eq!(
        rows,
        [
            ("maxImageBytes", 8_388_608, 2_147_483_647),
            ("maxImagePixels", 40_000_000, 178_956_970),
            ("maxSvgNodes", 10_000, 4_294_967_295),
            ("maxCellImages", 1_000, 1_000_000),
        ]
    );
    assert!(
        ImageLimits::SPECS
            .iter()
            .all(|spec| spec.doc.ends_with('.'))
    );
    assert_eq!(defaults.max_bytes(), 8_388_608);
    assert_eq!(defaults.max_pixels(), 40_000_000);
    assert_eq!(defaults.max_svg_nodes(), 10_000);
    assert_eq!(defaults.max_cell_images(), 1_000);
    assert_eq!(MAX_CELL_IMAGE_ASSETS, 1_000);
}

#[test]
fn no_most_is_past_u32_max() {
    // A `usize` field holds no more on a 32-bit target.
    for spec in ImageLimits::SPECS {
        assert!(spec.most <= 4_294_967_295, "{}", spec.key);
    }
}

#[test]
fn the_most_pixels_are_24_bytes_each_of_u32_max() {
    let most = ImageLimits::SPECS[1].most;
    assert!(most * 24 <= 4_294_967_295);
    assert!((most + 1) * 24 > 4_294_967_295);
}

#[test]
fn the_most_cell_images_are_the_elements_looked_at_for_one() {
    assert_eq!(ImageLimits::SPECS[3].key, "maxCellImages");
    assert_eq!(
        ImageLimits::SPECS[3].most,
        crate::prepare::cells::MAX_CHECKED_ELEMENTS as u64
    );
}

#[test]
fn every_field_has_one_row_that_sets_it_alone() {
    let defaults = ImageLimits::default();
    assert_eq!(ImageLimits::SPECS.len(), fields(&defaults).len());
    let mut written = vec![false; fields(&defaults).len()];
    for spec in ImageLimits::SPECS {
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
    assert_eq!(written, [true; 4]);
}

#[test]
fn set_accepts_one_to_the_most() {
    for spec in ImageLimits::SPECS {
        for value in [1, 999, 1_000, 1_001, spec.most] {
            let mut limits = ImageLimits::default();
            assert_eq!(limits.set(spec.key, value), Set::Done, "{}", spec.key);
            assert_eq!(spec.value(&limits), value, "{}", spec.key);
        }
    }
    let mut limits = ImageLimits::default();
    for (key, value) in [
        ("maxImageBytes", 2),
        ("maxImagePixels", 3),
        ("maxSvgNodes", 4),
        ("maxCellImages", 5),
    ] {
        assert_eq!(limits.set(key, value), Set::Done);
    }
    assert_eq!((limits.max_bytes(), limits.max_pixels()), (2, 3));
    assert_eq!((limits.max_svg_nodes(), limits.max_cell_images()), (4, 5));
}

#[test]
fn set_refuses_zero_and_one_past_the_most_and_keeps_the_value() {
    for (key, most) in [
        ("maxImageBytes", 2_147_483_647),
        ("maxImagePixels", 178_956_970),
        ("maxSvgNodes", 4_294_967_295),
        ("maxCellImages", 1_000_000),
    ] {
        for given in [0, most + 1, u64::MAX] {
            let mut limits = ImageLimits::default();
            assert_eq!(
                limits.set(key, given),
                Set::OutOfRange(OutOfRange { key, given, most })
            );
            assert_eq!(limits, ImageLimits::default());
        }
    }
}

#[test]
fn a_key_of_another_crate_is_not_mine() {
    for key in ["maxPreviewPixels", "maxsvgnodes", "max_pixels", ""] {
        let mut limits = ImageLimits::default();
        assert_eq!(limits.set(key, 10), Set::NotMine);
        assert_eq!(limits, ImageLimits::default());
    }
}

#[test]
fn the_table_answers_through_the_trait_as_through_set() {
    fn offer<T: Table>(table: &mut T, key: &str, value: u64) -> (bool, Set) {
        (T::has(key), table.set(key, value))
    }
    let mut limits = ImageLimits::default();
    assert_eq!(offer(&mut limits, "maxSvgNodes", 9), (true, Set::Done));
    assert_eq!(limits.max_svg_nodes(), 9);
    assert_eq!(
        offer(&mut limits, "maxSvgNodes", 0),
        (
            true,
            Set::OutOfRange(OutOfRange {
                key: "maxSvgNodes",
                given: 0,
                most: 4_294_967_295
            })
        )
    );
    assert_eq!(
        offer(&mut limits, "maxPreviewPixels", 9),
        (false, Set::NotMine)
    );
    assert_eq!(limits.max_svg_nodes(), 9);
}
