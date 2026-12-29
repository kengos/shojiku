//! Stroke-only shapes on the PNG backend: a stroke-only rect of zero width
//! paints nothing, a stroke-only path of positive width paints its stroke,
//! and a line paints pixels.

use super::*;

fn page_of(item: LayoutItem) -> (u32, Vec<u8>) {
    let mut doc = base_doc();
    doc.pages[0].items.push(item);
    let pages = render_png(
        &doc,
        fonts(),
        &AssetStore::empty(),
        &PngOptions {
            scale: 1.0,
            ..PngOptions::default()
        },
    )
    .expect("render");
    let (w, _, rgba) = decode(&pages[0]);
    (w, rgba)
}

#[test]
fn a_stroke_only_rect_of_zero_width_paints_no_pixels() {
    // tiny-skia draws a hairline for a stroke width of 0, so the painter must
    // not hand it one.
    let (_, rgba) = page_of(LayoutItem::Rect(RectShape {
        x: 10.0,
        y: 10.0,
        w: 30.0,
        h: 30.0,
        stroke: Some((0.0, 0.0, 0.0)),
        stroke_width: 0.0,
        fill: None,
        opacity: 1.0,
        ..Default::default()
    }));
    assert!(rgba.chunks(4).all(|p| p == [255, 255, 255, 255]));
}

#[test]
fn a_stroke_only_path_of_positive_width_paints_its_stroke() {
    let (w, rgba) = page_of(LayoutItem::Path(shojiku_layout::PathShape {
        cmds: vec![
            PathCmd::MoveTo(10.0, 10.0),
            PathCmd::LineTo(40.0, 10.0),
            PathCmd::LineTo(40.0, 40.0),
            PathCmd::LineTo(10.0, 40.0),
            PathCmd::Close,
        ],
        stroke: Some((0.0, 0.0, 0.0)),
        stroke_width: 4.0,
        fill: None,
        opacity: 1.0,
    }));
    // The top edge is centred on y = 10 and 4pt wide: rows 8..12 are black.
    assert_eq!(pixel(&rgba, w, 25, 9), [0, 0, 0, 255]);
    assert_eq!(pixel(&rgba, w, 25, 10), [0, 0, 0, 255]);
    // No fill: the inside of the square stays white.
    assert_eq!(pixel(&rgba, w, 25, 25), [255, 255, 255, 255]);
}

#[test]
fn a_line_paints_pixels_along_its_length() {
    let (w, rgba) = page_of(LayoutItem::Line(LineShape {
        x1: 10.0,
        y1: 50.0,
        x2: 90.0,
        y2: 50.0,
        width: 4.0,
        color: (0.0, 0.0, 0.0),
        opacity: 1.0,
        ..Default::default()
    }));
    assert_eq!(pixel(&rgba, w, 50, 49), [0, 0, 0, 255]);
    assert_eq!(pixel(&rgba, w, 50, 50), [0, 0, 0, 255]);
    assert_eq!(pixel(&rgba, w, 50, 70), [255, 255, 255, 255]);
}
