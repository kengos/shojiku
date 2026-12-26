//! Unit tests for the image fit math, its length cap, and the image item
//! centered in a content box.

use super::*;
use shojiku_diagnostics::Diagnostics;

#[test]
fn each_fit_sizes_the_asset_against_the_content_box() {
    let mut diags = Diagnostics::new();
    let mut fit = |f| fitted_size(f, (20.0, 10.0), 100.0, 100.0, &mut diags);
    assert_eq!(fit(ImageFit::Contain), (100.0, 50.0));
    assert_eq!(fit(ImageFit::Cover), (200.0, 100.0));
    assert_eq!(fit(ImageFit::Stretch), (100.0, 100.0));
    assert_eq!(fit(ImageFit::None), (20.0, 10.0));
    // A drawn size exactly at the cap is kept.
    assert_eq!(
        fitted_size(
            ImageFit::None,
            (MAX_RESOLVED_PT, 1.0),
            10.0,
            10.0,
            &mut diags
        ),
        (MAX_RESOLVED_PT, 1.0)
    );
    assert!(diags.is_empty());
}

#[test]
fn a_drawn_size_over_the_cap_falls_back_to_contain_with_a_warning() {
    // `none` at an intrinsic size past the cap, and `cover` of a 1e5:1
    // asset in a 100 pt box (the drawn width is 1e7 pt).
    for (fit, intrinsic) in [(ImageFit::None, (2e6, 1.0)), (ImageFit::Cover, (1e5, 1.0))] {
        let mut diags = Diagnostics::new();
        let size = fitted_size(fit, intrinsic, 100.0, 100.0, &mut diags);
        assert_eq!(size, fit_size(ImageFit::Contain, intrinsic, 100.0, 100.0));
        assert!(
            diags.iter().any(|d| d.code == "length_out_of_range"),
            "{fit:?}: {diags:?}"
        );
    }
}

fn drawn_image(content: (f64, f64, f64, f64), drawn: (f64, f64), clip: bool) -> LayoutItem {
    fitted_image_item(
        "logo".to_string(),
        drawn,
        clip,
        content,
        0.5,
        Some("https://example.com".to_string()),
    )
}

/// The whole image shape as JSON, so every field is compared.
fn image_json(x: f64, y: f64, w: f64, h: f64) -> serde_json::Value {
    serde_json::json!({
        "asset_id": "logo",
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "opacity": 0.5,
        "link": "https://example.com",
    })
}

#[test]
fn a_raster_inside_the_content_box_is_a_bare_image_centered_in_it() {
    let item = drawn_image((10.0, 20.0, 100.0, 60.0), (40.0, 20.0), false);
    let LayoutItem::Image(shape) = item else {
        panic!("expected a bare image, got {item:?}");
    };
    assert_eq!(
        serde_json::to_value(&shape).unwrap(),
        image_json(40.0, 40.0, 40.0, 20.0)
    );
}

/// A clip over `(x, y, w, h)` holding one image, as the whole item's JSON
/// (a square clip has no `radius` key).
fn clip_json(clip: (f64, f64, f64, f64), image: (f64, f64, f64, f64)) -> serde_json::Value {
    let mut inner = image_json(image.0, image.1, image.2, image.3);
    inner["kind"] = serde_json::json!("image");
    serde_json::json!({
        "kind": "clip",
        "x": clip.0,
        "y": clip.1,
        "w": clip.2,
        "h": clip.3,
        "items": [inner],
    })
}

#[test]
fn an_image_wider_than_the_content_box_is_wrapped_in_a_clip_over_the_content_box() {
    // Drawn 200 wide in a 100 wide content box at x 10: image x =
    // 10 + (100 - 200) / 2 = -40; drawn height 60 fills the content
    // height, so image y = 20.
    let item = drawn_image((10.0, 20.0, 100.0, 60.0), (200.0, 60.0), false);
    assert_eq!(
        serde_json::to_value(&item).unwrap(),
        clip_json((10.0, 20.0, 100.0, 60.0), (-40.0, 20.0, 200.0, 60.0))
    );
}

#[test]
fn an_image_taller_than_the_content_box_is_wrapped_in_a_clip() {
    // Drawn 90 tall in a 60 tall content box at y 0: image y =
    // 0 + (60 - 90) / 2 = -15; drawn width 100 fills the content width,
    // so image x = 0.
    let item = drawn_image((0.0, 0.0, 100.0, 60.0), (100.0, 90.0), false);
    assert_eq!(
        serde_json::to_value(&item).unwrap(),
        clip_json((0.0, 0.0, 100.0, 60.0), (0.0, -15.0, 100.0, 90.0))
    );
}

#[test]
fn an_image_that_clips_to_its_viewport_is_wrapped_in_a_clip_even_when_it_fits() {
    // Drawn 40 by 20 in a 100 by 60 content box at (10, 20): image x =
    // 10 + (100 - 40) / 2 = 40, image y = 20 + (60 - 20) / 2 = 40.
    let item = drawn_image((10.0, 20.0, 100.0, 60.0), (40.0, 20.0), true);
    assert_eq!(
        serde_json::to_value(&item).unwrap(),
        clip_json((10.0, 20.0, 100.0, 60.0), (40.0, 40.0, 40.0, 20.0))
    );
}
