//! Strokes that paint nothing and dashes that cannot be used. A page with
//! such a stroke is compared byte for byte with the page without it (the
//! writer sets no dates or ids, so equal trees give equal bytes).

use super::invisible::{content_streams, find};
use super::*;
use shojiku_image::AssetStore;
use shojiku_layout::{
    Dash, LayoutDocument, LayoutPage, LineShape, PathShape, RectShape, rect_cmds,
};

/// An absolute 100x100pt page holding `items`, each a YAML flow mapping.
fn page(items: &[&str]) -> Vec<u8> {
    let mut template = String::from(
        "page: { size: { w: 100, h: 100 }, margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n",
    );
    for item in items {
        template.push_str(&format!("      - {item}\n"));
    }
    render_template(&template, json!({}))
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
    let ellipse = |width: u32| {
        page(&[&format!(
            "{{ type: ellipse, box: {{ x: 10, y: 10, w: 40, h: 40 }}, style: {{ backgroundColor: \"#ff0000\", borderWidth: {width} }} }}"
        )])
    };
    assert_eq!(
        content(&ellipse(0)),
        "q 1 0 0 -1 0 100 cm 1 0 0 rg 50 30 m \
         50 41.045696 41.045696 50 30 50 c 18.954306 50 10 41.045696 10 30 c \
         10 18.954306 18.954306 10 30 10 c 41.045696 10 50 18.954306 50 30 c\nh\nf\nQ"
    );
    assert_ne!(ellipse(0), ellipse(1));
}

/// The one content stream of a page without text.
fn content(pdf: &[u8]) -> String {
    let streams = content_streams(pdf);
    assert_eq!(streams.len(), 1);
    String::from_utf8(streams[0].clone()).expect("ASCII operators")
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

#[test]
fn a_hand_built_path_is_stroked_with_round_caps_and_joins() {
    let [_, path] = shapes(2.0, None);
    assert_eq!(
        content(&drawn(vec![path])),
        "q 1 0 0 -1 0 100 cm 0 0 0 RG 2 w 1 J 1 j 10 10 m 40 10 l 40 40 l 10 40 l\nh\nS\nQ"
    );
}

#[test]
fn a_hand_built_line_rect_or_path_is_stroked_at_its_opacity() {
    let at = |opacity: f32| {
        let line = LineShape {
            x1: 10.0,
            y1: 50.0,
            x2: 90.0,
            y2: 50.0,
            width: 4.0,
            opacity,
            ..Default::default()
        };
        let rect = RectShape {
            x: 10.0,
            y: 10.0,
            w: 60.0,
            h: 30.0,
            stroke: Some((0.0, 0.0, 0.0)),
            stroke_width: 4.0,
            opacity,
            ..Default::default()
        };
        let [_, mut path] = shapes(4.0, None);
        if let LayoutItem::Path(shape) = &mut path {
            shape.opacity = opacity;
        }
        [LayoutItem::Line(line), LayoutItem::Rect(rect), path].map(|item| drawn(vec![item]))
    };
    // The stroke alpha is `/CA` in the page's graphics state.
    let half = |pdf: &Vec<u8>| find(pdf, b"/CA 0.5").is_some();
    assert_eq!(at(0.5).each_ref().map(half), [true, true, true]);
    assert_eq!(at(1.0).each_ref().map(half), [false, false, false]);
}

#[test]
fn an_svg_path_is_stroked_opaque() {
    let pdf = page(&[
        "{ type: image, box: { x: 10, y: 10, w: 40, h: 40 }, src: \"<svg viewBox='0 0 10 10'><path d='M1 1 L9 9' fill='none' stroke='#000000' stroke-width='1'/></svg>\" }",
    ]);
    // No `gs` operator: the stroke is at full alpha.
    assert_eq!(
        content(&pdf),
        "q 10 90 m 50 90 l 50 50 l 10 50 l\nh\nW\nn\nq 4 0 0 -4 10 90 cm 0 0 0 RG 1 1 m 9 9 l\nS\nQ\nQ"
    );
}

fn dashed(dash: Option<Dash>) -> [Vec<u8>; 2] {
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

fn drawn(items: Vec<LayoutItem>) -> Vec<u8> {
    let doc = LayoutDocument {
        metadata: Default::default(),
        page_width: 100.0,
        page_height: 100.0,
        pages: vec![LayoutPage { items }],
    };
    render_pdf(&doc, shared_fonts().1, &AssetStore::empty()).expect("render")
}

#[test]
fn a_dashed_line_is_written_with_its_pattern_starting_painted() {
    let [line, _] = dashed(Some(Dash { on: 6.0, off: 3.0 }));
    assert_eq!(
        content(&line),
        "q 1 0 0 -1 0 100 cm 0 0 0 RG 4 w[6 3]0 d 10 50 m 90 50 l\nS\nQ"
    );
}
