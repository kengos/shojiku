//! `maxPreviewPixels` in effect: a canvas of exactly the limit renders and
//! one pixel more is refused with the limit as the cap, for a lowered and a
//! raised value, on each of the four entry points; the default refuses one
//! pixel past 64,000,000.

use super::*;

/// A blank document of one page, `width` by `height` pt.
fn blank(width: f64, height: f64) -> LayoutDocument {
    LayoutDocument {
        metadata: Default::default(),
        page_width: width,
        page_height: height,
        pages: vec![LayoutPage { items: vec![] }],
    }
}

/// Options at scale 1 (one pixel per pt) under `max_pixels`.
fn capped(max_pixels: u64) -> PngOptions {
    let mut limits = PngLimits::default();
    assert_eq!(
        limits.set("maxPreviewPixels", max_pixels),
        shojiku_core::limit::Set::Done
    );
    PngOptions { scale: 1.0, limits }
}

/// The size of the one page `render_raw_page` makes, or the error.
fn raw_size(doc: &LayoutDocument, options: &PngOptions) -> Result<(u32, u32), RenderPngError> {
    render_raw_page(doc, fonts(), &AssetStore::empty(), options, 0)
        .map(|page| (page.width_px, page.height_px))
}

#[test]
fn a_lowered_limit_admits_exactly_its_pixel_count() {
    // 100 x 100 pt at scale 1 is 10,000 pixels.
    let doc = blank(100.0, 100.0);
    assert_eq!(raw_size(&doc, &capped(10_000)).expect("at"), (100, 100));
    match raw_size(&doc, &capped(9_999)) {
        Err(RenderPngError::TooManyPixels { width, height, cap }) => {
            assert_eq!((width, height, cap), (100, 100, 9_999));
        }
        other => panic!("{other:?}"),
    }
}

#[test]
fn a_raised_limit_admits_a_canvas_the_default_refuses() {
    // 8,000 x 8,001 pt at scale 1 is 64,008,000 pixels: 8,000 over the
    // default of 64,000,000.
    let doc = blank(8_000.0, 8_001.0);
    let default_options = PngOptions {
        scale: 1.0,
        ..PngOptions::default()
    };
    match raw_size(&doc, &default_options) {
        Err(RenderPngError::TooManyPixels { width, height, cap }) => {
            assert_eq!((width, height, cap), (8_000, 8_001, 64_000_000));
        }
        other => panic!("{other:?}"),
    }
    match raw_size(&doc, &capped(64_007_999)) {
        Err(RenderPngError::TooManyPixels { width, height, cap }) => {
            assert_eq!((width, height, cap), (8_000, 8_001, 64_007_999));
        }
        other => panic!("{other:?}"),
    }
    assert_eq!(
        raw_size(&doc, &capped(64_008_000)).expect("at"),
        (8_000, 8_001)
    );
}

#[test]
fn the_default_refuses_one_pixel_past_64_000_000() {
    // 1 x 64,000,000 pt at scale 1 is exactly the default and 1 x 64,000,001
    // is one pixel more; the refusal comes before any canvas is made.
    let options = PngOptions {
        scale: 1.0,
        ..PngOptions::default()
    };
    match raw_size(&blank(1.0, 64_000_001.0), &options) {
        Err(RenderPngError::TooManyPixels { width, height, cap }) => {
            assert_eq!((width, height, cap), (1, 64_000_001, 64_000_000));
        }
        other => panic!("{other:?}"),
    }
}

#[test]
fn every_entry_point_reads_the_limit_of_its_options() {
    let doc = blank(100.0, 100.0);
    let (fonts, assets) = (fonts(), AssetStore::empty());
    let over = capped(9_999);
    let refused = |result: Result<(), RenderPngError>| match result {
        Err(RenderPngError::TooManyPixels { cap, .. }) => cap,
        other => panic!("{other:?}"),
    };
    let caps = [
        refused(render_png(&doc, fonts, &assets, &over).map(drop)),
        refused(render_raw(&doc, fonts, &assets, &over).map(drop)),
        refused(render_png_page(&doc, fonts, &assets, &over, 0).map(drop)),
        refused(render_raw_page(&doc, fonts, &assets, &over, 0).map(drop)),
    ];
    assert_eq!(caps, [9_999; 4]);

    let at = capped(10_000);
    assert_eq!(render_png(&doc, fonts, &assets, &at).expect("png").len(), 1);
    assert_eq!(render_raw(&doc, fonts, &assets, &at).expect("raw").len(), 1);
    assert!(render_png_page(&doc, fonts, &assets, &at, 0).is_ok());
    assert!(render_raw_page(&doc, fonts, &assets, &at, 0).is_ok());
}

/// The text of the refusal of a page of 1 by `height` pixels.
fn refusal(height: f64, options: &PngOptions) -> String {
    raw_size(&blank(1.0, height), options)
        .expect_err("over")
        .to_string()
}

#[test]
fn the_error_names_the_cap_in_effect_and_the_setting_that_raises_it() {
    assert_eq!(
        refusal(10_000.0, &capped(9_999)),
        "canvas 1x10000px exceeds the 9999 pixel cap (`maxPreviewPixels`)"
    );
    assert_eq!(
        refusal(536_870_912.0, &capped(536_870_910)),
        "canvas 1x536870912px exceeds the 536870910 pixel cap (`maxPreviewPixels`)"
    );
}

#[test]
fn the_error_names_no_setting_at_the_largest_value() {
    assert_eq!(
        refusal(536_870_912.0, &capped(536_870_911)),
        "canvas 1x536870912px exceeds the 536870911 pixel cap"
    );
}
