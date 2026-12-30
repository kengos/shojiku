//! The preview limit from `prepare` to the preview: a document prepared under
//! `maxPreviewPixels` previews a page of exactly that many pixels and refuses
//! one pixel more, lowered and raised, on each preview function, and two
//! documents prepared in one thread keep their own limits.

use super::*;
use crate::preview::{preview_page, preview_page_raw, preview_pages, preview_raw};
use crate::test_support::{ja_fonts, run_under};
use shojiku_render_png::RenderPngError;

/// A blank page of `w` by `h` pt. At scale 1 it is `w` x `h` pixels.
fn page(w: u32, h: u32) -> String {
    format!(
        "page: {{ size: {{ w: {w}, h: {h} }}, margin: 0 }}\n\
         sections:\n  body:\n    type: flow\n    box: {{ x: 0, y: 0, w: {w}, h: {h} }}\n    items: []\n"
    )
}

fn limits(max_preview_pixels: u64) -> Limits {
    Limits::from_pairs([("maxPreviewPixels", max_preview_pixels)]).expect("limits")
}

/// `(width, height, cap)` of the refusal.
fn refused<T: std::fmt::Debug>(result: Result<T, RenderPngError>) -> (u64, u64, u64) {
    match result {
        Err(RenderPngError::TooManyPixels { width, height, cap }) => (width, height, cap),
        other => panic!("{other:?}"),
    }
}

#[test]
fn prepare_keeps_the_limits_it_was_given() {
    let template = page(100, 100);
    let prepared = run_under(&template, "{}", &limits(10_000)).expect("prepare");
    assert_eq!(prepared.limits, limits(10_000));
    assert_eq!(
        (prepared.document.page_width, prepared.document.page_height),
        (100.0, 100.0)
    );
    let default = run_under(&template, "{}", &Limits::default()).expect("prepare");
    assert_eq!(default.limits, Limits::default());
}

#[test]
fn a_lowered_limit_admits_a_page_of_exactly_its_pixels() {
    // 100 x 100 pt at scale 1 is 10,000 pixels.
    let template = page(100, 100);
    let fonts = ja_fonts();

    let at = run_under(&template, "{}", &limits(10_000)).expect("prepare");
    let png = preview_page(&at, fonts, 1.0, 0).expect("a page of exactly the limit");
    assert!(png.starts_with(b"\x89PNG"));
    assert_eq!(preview_pages(&at, fonts, 1.0).expect("pages").len(), 1);
    let raw = preview_page_raw(&at, fonts, 1.0, 0).expect("raw page");
    assert_eq!((raw.width_px, raw.height_px), (100, 100));
    assert_eq!(preview_raw(&at, fonts, 1.0).expect("raw").len(), 1);

    let over = run_under(&template, "{}", &limits(9_999)).expect("prepare");
    assert_eq!(
        refused(preview_page(&over, fonts, 1.0, 0)),
        (100, 100, 9_999)
    );
    assert_eq!(refused(preview_pages(&over, fonts, 1.0)), (100, 100, 9_999));
    assert_eq!(
        refused(preview_page_raw(&over, fonts, 1.0, 0)),
        (100, 100, 9_999)
    );
    assert_eq!(refused(preview_raw(&over, fonts, 1.0)), (100, 100, 9_999));
}

#[test]
fn a_raised_limit_admits_a_page_the_default_refuses() {
    // 8,000 x 8,001 pt at scale 1 is 64,008,000 pixels: 8,000 over the
    // default of 64,000,000. The three refusals come before any canvas is
    // made; the one page admitted is taken raw, so nothing encodes it.
    let template = page(8_000, 8_001);
    let fonts = ja_fonts();

    let default = run_under(&template, "{}", &Limits::default()).expect("prepare");
    assert_eq!(
        refused(preview_page_raw(&default, fonts, 1.0, 0)),
        (8_000, 8_001, 64_000_000)
    );
    let over = run_under(&template, "{}", &limits(64_007_999)).expect("prepare");
    assert_eq!(
        refused(preview_page_raw(&over, fonts, 1.0, 0)),
        (8_000, 8_001, 64_007_999)
    );
    let at = run_under(&template, "{}", &limits(64_008_000)).expect("prepare");
    let raw = preview_page_raw(&at, fonts, 1.0, 0).expect("a page of exactly the limit");
    assert_eq!((raw.width_px, raw.height_px), (8_000, 8_001));
}

#[test]
fn two_documents_prepared_in_one_thread_keep_their_own_limits() {
    let template = page(100, 100);
    let fonts = ja_fonts();
    let lowered = run_under(&template, "{}", &limits(9_999)).expect("prepare");
    let default = run_under(&template, "{}", &Limits::default()).expect("prepare");
    let lowered_again = run_under(&template, "{}", &limits(5)).expect("prepare");

    // Each previews under its own limit, in any order, after the others
    // were prepared.
    assert!(preview_page(&default, fonts, 1.0, 0).is_ok());
    assert_eq!(
        refused(preview_page(&lowered, fonts, 1.0, 0)),
        (100, 100, 9_999)
    );
    assert_eq!(
        refused(preview_page(&lowered_again, fonts, 1.0, 0)),
        (100, 100, 5)
    );
    assert!(preview_page(&default, fonts, 1.0, 0).is_ok());
}
