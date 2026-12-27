//! Strokes that paint nothing and dashes that cannot be used. A page with
//! such a stroke is compared pixel for pixel with the page without it.

use super::*;
use shojiku_image::{Asset, AssetStore, SvgPaint, SvgPath, SvgTree};
use shojiku_layout::{Dash, PathShape, rect_cmds};

/// An absolute 100x100pt page holding `items`, each a YAML flow mapping.
fn page(items: &[&str]) -> Pixels {
    let mut template = String::from(
        "page: { size: { w: 100, h: 100 }, margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n",
    );
    for item in items {
        template.push_str(&format!("      - {item}\n"));
    }
    decode(&render(&template, json!({}))[0])
}

/// A text item every page starts with, so no page is empty.
const TEXT: &str = "{ type: text, text: \"あい\", box: { x: 10, y: 70, w: 60 } }";

#[test]
fn a_form_mark_with_border_width_0_and_no_fill_draws_nothing() {
    let blank = page(&[TEXT]);
    for (zero, one) in [
        (
            "{ type: ellipse, box: { x: 10, y: 10, w: 40, h: 40 }, style: { borderWidth: 0 } }",
            "{ type: ellipse, box: { x: 10, y: 10, w: 40, h: 40 }, style: { borderWidth: 1 } }",
        ),
        (
            "{ type: checkbox, box: { x: 10, y: 10, w: 12, h: 12 }, style: { borderWidth: 0 } }",
            "{ type: checkbox, box: { x: 10, y: 10, w: 12, h: 12 }, style: { borderWidth: 1 } }",
        ),
    ] {
        assert_eq!(page(&[TEXT, zero]), blank, "{zero}");
        assert_ne!(page(&[TEXT, one]), blank, "{one}");
    }
}

#[test]
fn a_text_mark_with_border_width_0_and_no_fill_draws_only_the_text() {
    let marked = |width: u32| {
        page(&[&format!(
            "{{ type: text, text: \"あい\", box: {{ x: 10, y: 70, w: 60 }}, mark: {{ style: {{ borderWidth: {width} }} }} }}"
        )])
    };
    assert_eq!(marked(0), page(&[TEXT]));
    assert_ne!(marked(1), page(&[TEXT]));
}

#[test]
fn a_filled_ellipse_with_border_width_0_keeps_its_fill() {
    let (w, _, rgba) = page(&[
        "{ type: ellipse, box: { x: 10, y: 10, w: 40, h: 40 }, style: { backgroundColor: \"#ff0000\", borderWidth: 0 } }",
    ]);
    // Two pixels inside the oval, two just outside its left and top ends.
    assert_eq!(
        [(60, 60), (22, 60), (18, 60), (60, 18)].map(|(x, y)| pixel(&rgba, w, x, y)),
        [
            [255, 0, 0, 255],
            [255, 0, 0, 255],
            [255, 255, 255, 255],
            [255, 255, 255, 255],
        ]
    );
    // Red over white keeps the red channel full; a black outline would not.
    assert!(rgba.as_chunks::<4>().0.iter().all(|p| p[0] == 255));
}

#[test]
fn a_line_with_style_width_0_draws_nothing() {
    let line = |style: &str| {
        page(&[
            TEXT,
            &format!(
                "{{ type: line, from: {{ x: 10, y: 10 }}, to: {{ x: 90, y: 40 }}, style: {{ {style} }} }}"
            ),
        ])
    };
    let blank = page(&[TEXT]);
    for style in ["solid", "dashed", "dotted", "double"] {
        assert_eq!(line(&format!("width: 0, style: {style}")), blank, "{style}");
        assert_ne!(line(&format!("width: 1, style: {style}")), blank, "{style}");
    }
}

#[test]
fn an_svg_path_with_stroke_width_0_draws_only_its_fill() {
    let svg = |paths: &str| {
        page(&[&format!(
            "{{ type: image, box: {{ x: 10, y: 10, w: 40, h: 40 }}, src: \"<svg viewBox='0 0 10 10'>{paths}</svg>\" }}"
        )])
    };
    assert_eq!(
        svg("<path d='M1 1 L9 9 L1 9 Z' fill='none' stroke='#000000' stroke-width='0'/>"),
        svg("")
    );
    assert_ne!(
        svg("<path d='M1 1 L9 9 L1 9 Z' fill='none' stroke='#000000' stroke-width='1'/>"),
        svg("")
    );
    assert_eq!(
        svg("<path d='M1 1 L9 9 L1 9 Z' fill='#00ff00' stroke='#000000' stroke-width='0'/>"),
        svg("<path d='M1 1 L9 9 L1 9 Z' fill='#00ff00'/>")
    );
    assert_ne!(svg("<path d='M1 1 L9 9 L1 9 Z' fill='#00ff00'/>"), svg(""));
}

/// The same square as a rect and as a path, with a black stroke of `width`.
fn shapes(width: f64, fill: Option<(f32, f32, f32)>) -> [LayoutItem; 2] {
    let black = Some((0.0, 0.0, 0.0));
    [
        LayoutItem::Rect(RectShape {
            x: 10.0,
            y: 10.0,
            w: 30.0,
            h: 30.0,
            stroke: black,
            stroke_width: width,
            fill,
            ..Default::default()
        }),
        LayoutItem::Path(PathShape {
            cmds: rect_cmds(10.0, 10.0, 30.0, 30.0).to_vec(),
            stroke: black,
            stroke_width: width,
            fill,
            opacity: 1.0,
        }),
    ]
}

/// Widths that paint no stroke: zero, negative, not finite, and beyond the
/// range of f32 on either side.
const NO_STROKE: [f64; 7] = [
    0.0,
    -1.0,
    f64::NAN,
    f64::INFINITY,
    f64::NEG_INFINITY,
    1e-60,
    1e60,
];

#[test]
fn a_hand_built_rect_or_path_without_a_visible_stroke_or_a_fill_draws_nothing() {
    for width in NO_STROKE {
        for item in shapes(width, None) {
            assert_eq!(drawn(vec![item.clone()]), drawn(vec![]), "{item:?}");
        }
    }
    for item in shapes(2.0, None) {
        assert_ne!(drawn(vec![item.clone()]), drawn(vec![]), "{item:?}");
    }
}

#[test]
fn a_hand_built_rect_or_path_without_a_visible_stroke_keeps_its_fill() {
    let red = Some((1.0, 0.0, 0.0));
    let [mut rect, mut path] = shapes(1.0, red);
    if let LayoutItem::Rect(shape) = &mut rect {
        shape.stroke = None;
    }
    if let LayoutItem::Path(shape) = &mut path {
        shape.stroke = None;
    }
    let filled = [rect, path].map(|item| drawn(vec![item]));
    for width in NO_STROKE {
        assert_eq!(
            shapes(width, red).map(|item| drawn(vec![item])),
            filled,
            "{width}"
        );
    }
    assert_ne!(filled[0], drawn(vec![]));
}

fn dashed(dash: Option<Dash>) -> [Pixels; 2] {
    let line = LineShape {
        x1: 10.0,
        y1: 50.0,
        x2: 90.0,
        y2: 50.0,
        width: 4.0,
        dash,
        ..Default::default()
    };
    let rect = RectShape {
        x: 10.0,
        y: 10.0,
        w: 60.0,
        h: 30.0,
        stroke: Some((0.0, 0.0, 0.0)),
        stroke_width: 4.0,
        dash,
        ..Default::default()
    };
    [
        drawn(vec![LayoutItem::Line(line)]),
        drawn(vec![LayoutItem::Rect(rect)]),
    ]
}

#[test]
fn a_dash_with_an_empty_part_is_drawn_solid() {
    let solid = dashed(None);
    for (on, off) in [
        (0.0, 3.0),
        (3.0, 0.0),
        (0.0, 0.0),
        (-1.0, 3.0),
        (1e-60, 3.0),
    ] {
        assert_eq!(dashed(Some(Dash { on, off })), solid, "{on} {off}");
    }
    let [line, rect] = dashed(Some(Dash { on: 6.0, off: 3.0 }));
    assert_ne!(line, solid[0]);
    assert_ne!(rect, solid[1]);
}

/// A page with a 10x10 SVG drawn 50pt square, holding one red square path
/// stroked as given.
fn svg_square(stroke: Option<(f32, f32, f32)>, stroke_width: f64) -> Pixels {
    let mut store = AssetStore::empty();
    store.insert(Asset {
        id: "svg".to_string(),
        kind: AssetKind::Svg(std::sync::Arc::new(SvgTree {
            width: 10.0,
            height: 10.0,
            paths: vec![SvgPath {
                cmds: rect_cmds(2.0, 2.0, 6.0, 6.0).to_vec(),
                fill: Some(SvgPaint::Solid((1.0, 0.0, 0.0))),
                stroke,
                stroke_width,
            }],
            warnings: Vec::new(),
        })),
    });
    let mut doc = base_doc();
    doc.pages[0].items.push(LayoutItem::Image(ImageShape {
        asset_id: "svg".to_string(),
        x: 10.0,
        y: 10.0,
        w: 50.0,
        h: 50.0,
        opacity: 1.0,
        link: None,
    }));
    decode(&render_png(&doc, fonts(), &store, &PngOptions::default()).expect("render")[0])
}

#[test]
fn an_svg_stroke_that_is_not_drawn_does_not_hide_the_fill() {
    let filled = svg_square(None, 1.0);
    // The path covers 20..50pt of the page, drawn at 2 px per pt.
    assert_eq!(pixel(&filled.2, filled.0, 70, 70), [255, 0, 0, 255]);
    for width in NO_STROKE {
        assert_eq!(svg_square(Some((0.0, 0.0, 0.0)), width), filled, "{width}");
    }
    assert_ne!(svg_square(Some((0.0, 0.0, 0.0)), 1.0), filled);
}

#[test]
fn an_svg_path_whose_stroke_alone_passes_the_device_range_is_not_drawn() {
    let black = Some((0.0, 0.0, 0.0));
    let blank = drawn(vec![]);
    // One viewBox unit is 10 px, and the check reaches twice the stroke
    // width past the path: 800,000 stays within MAX_DEVICE_PX (2^24 px),
    // 1,000,000 passes it.
    assert_ne!(svg_square(black, 800_000.0), blank);
    assert_eq!(svg_square(black, 1_000_000.0), blank);
}

#[test]
fn a_hand_built_path_is_stroked_with_round_caps_and_joins() {
    let (w, _, rgba) = drawn(vec![LayoutItem::Path(PathShape {
        cmds: vec![
            PathCmd::MoveTo(20.0, 50.0),
            PathCmd::LineTo(60.0, 50.0),
            PathCmd::LineTo(60.0, 80.0),
        ],
        stroke: Some((0.0, 0.0, 0.0)),
        stroke_width: 20.0,
        fill: None,
        opacity: 1.0,
    })]);
    // At 2 px per pt: past the start inside the round cap, past the corner
    // of a square cap, inside the round join, and past it where a miter
    // join would reach.
    assert_eq!(
        [(28, 100), (24, 84), (132, 88), (138, 82)].map(|(x, y)| pixel(&rgba, w, x, y)),
        [
            [0, 0, 0, 255],
            [255, 255, 255, 255],
            [0, 0, 0, 255],
            [255, 255, 255, 255],
        ]
    );
}

#[test]
fn a_dashed_line_starts_painted() {
    let (w, _, rgba) = drawn(vec![LayoutItem::Line(LineShape {
        x1: 10.0,
        y1: 50.0,
        x2: 90.0,
        y2: 50.0,
        width: 4.0,
        dash: Some(Dash { on: 3.0, off: 3.0 }),
        ..Default::default()
    })]);
    // At 2 px per pt: the start of the first dash, the first gap, the second
    // dash.
    assert_eq!(
        [(21, 100), (29, 100), (33, 100)].map(|(x, y)| pixel(&rgba, w, x, y)),
        [[0, 0, 0, 255], [255, 255, 255, 255], [0, 0, 0, 255]]
    );
}

#[test]
fn a_hand_built_path_is_stroked_at_its_opacity() {
    let (w, _, rgba) = drawn(vec![LayoutItem::Path(PathShape {
        cmds: vec![PathCmd::MoveTo(10.0, 50.0), PathCmd::LineTo(90.0, 50.0)],
        stroke: Some((0.0, 0.0, 0.0)),
        stroke_width: 4.0,
        fill: None,
        opacity: 0.5,
    })]);
    // Half black over white.
    assert_eq!(pixel(&rgba, w, 100, 100), [127, 127, 127, 255]);
}

/// A decoded page: width, height and straight RGBA8.
type Pixels = (u32, u32, Vec<u8>);

fn drawn(items: Vec<LayoutItem>) -> Pixels {
    let mut doc = base_doc();
    doc.pages[0].items = items;
    let pages = render_png(&doc, fonts(), &AssetStore::empty(), &PngOptions::default());
    decode(&pages.expect("render")[0])
}
