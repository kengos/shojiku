//! Unit tests for the mask of a clip inside another clip.

use super::*;
use crate::canvas::new_canvas;
use shojiku_image::AssetStore;

/// A 256x256 mask whose value is the column.
fn ramp() -> Mask {
    let data = (0..256 * 256).map(|i| (i % 256) as u8).collect();
    let size = tiny_skia::IntSize::from_wh(256, 256).expect("size");
    Mask::from_vec(data, size).expect("mask")
}

/// A triangle whose long side crosses every column at a shallow slope, so
/// its edge covers pixels to every degree.
fn triangle() -> tiny_skia::Path {
    let mut pb = PathBuilder::new();
    pb.move_to(0.0, 100.0);
    pb.line_to(256.0, 113.7);
    pb.line_to(0.0, 256.0);
    pb.close();
    pb.finish().expect("path")
}

#[test]
fn a_mask_is_cut_down_to_its_parent_as_tiny_skia_does_it() {
    let identity = Transform::identity();
    let mut expected = ramp();
    expected.intersect_path(&triangle(), FillRule::Winding, true, identity);

    let mut mask = Mask::new(256, 256).expect("mask");
    mask.fill_path(&triangle(), FillRule::Winding, true, identity);
    let partly = mask.data().iter().filter(|c| !matches!(c, 0 | 255)).count();
    assert!(partly > 200, "the edge is drawn in {partly} partial pixels");
    intersect(&mut mask, &ramp());
    assert!(mask == expected, "the two masks differ");
}

#[test]
fn a_clip_covers_the_pixels_of_its_edge_in_part() {
    // Without a parent the mask is the clip's own coverage: half a pixel
    // covered is half drawn.
    let fonts = crate::tests::fonts();
    let assets = AssetStore::empty();
    let mut painter = Painter {
        fonts,
        assets: &assets,
        transform: Transform::identity(),
        glyph_cache: HashMap::new(),
    };
    let mut pixmap = new_canvas(4, 1).expect("canvas");
    pixmap.fill(Color::WHITE);
    let clip = ClipShape {
        x: 0.0,
        y: 0.0,
        w: 2.5,
        h: 1.0,
        items: vec![LayoutItem::Rect(RectShape {
            w: 4.0,
            h: 1.0,
            fill: Some((0.0, 0.0, 0.0)),
            opacity: 1.0,
            ..Default::default()
        })],
        ..Default::default()
    };
    painter
        .draw_item(&mut pixmap, &LayoutItem::Clip(clip), None, 0)
        .expect("drawn");
    let red: Vec<u8> = pixmap.pixels().iter().map(|p| p.red()).collect();
    assert_eq!((red[0], red[1], red[3]), (0, 0, 255));
    assert!((126..=129).contains(&red[2]), "half covered: {red:?}");
}
