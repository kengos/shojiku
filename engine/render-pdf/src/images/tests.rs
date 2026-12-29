//! The krilla image of a raster is made once in one render.

use super::*;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;

/// A 1x1 grayscale JPEG. krilla puts a JPEG in the PDF as it is, so an
/// `Image` of one holds the bytes and shows in their reference count.
const JPEG_1X1: &str = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z";

fn jpeg() -> Arc<Vec<u8>> {
    Arc::new(STANDARD.decode(JPEG_1X1).expect("jpeg fixture"))
}

#[test]
fn a_raster_drawn_again_takes_the_image_made_before() {
    let store = AssetStore::empty();
    let bytes = jpeg();
    let mut images = Images::new(&store);
    let first = images
        .raster("a", RasterFormat::Jpeg, &bytes)
        .expect("first");
    let holders = Arc::strong_count(&bytes);
    let second = images
        .raster("b", RasterFormat::Jpeg, &bytes)
        .expect("second");
    assert_eq!(Arc::strong_count(&bytes), holders);
    assert_eq!(first, second);
}

#[test]
fn each_raster_has_its_own_image() {
    let store = AssetStore::empty();
    let (one, other) = (jpeg(), jpeg());
    let mut images = Images::new(&store);
    for bytes in [&one, &other] {
        images
            .raster("a", RasterFormat::Jpeg, bytes)
            .expect("image");
        assert_eq!(Arc::strong_count(bytes), 2);
    }
}

#[test]
fn the_same_bytes_under_another_format_are_read_as_that_format() {
    let store = AssetStore::empty();
    let bytes = jpeg();
    let mut images = Images::new(&store);
    images
        .raster("a", RasterFormat::Jpeg, &bytes)
        .expect("a jpeg");
    let err = images
        .raster("b", RasterFormat::Png, &bytes)
        .expect_err("not a png");
    assert!(matches!(err, RenderError::BadImage { id, .. } if id == "b"));
}

#[test]
fn a_rejected_raster_is_rejected_again_with_the_id_that_asked() {
    let store = AssetStore::empty();
    let junk = Arc::new(b"junk".to_vec());
    let mut images = Images::new(&store);
    for id in ["a", "b"] {
        let err = images
            .raster(id, RasterFormat::Png, &junk)
            .expect_err("junk");
        assert!(matches!(err, RenderError::BadImage { id: named, .. } if named == id));
    }
}
