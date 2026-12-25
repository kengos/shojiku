//! The `/Rect` of a link inside clip groups: cut to the area the groups
//! leave visible, and no link at all when nothing is left.

use super::*;
use shojiku_image::AssetStore;
use shojiku_layout::ClipShape;

/// Every `/Rect` array of the PDF, in order: left, bottom, right, top in pt
/// from the bottom-left corner of the page. Only links have one here.
fn link_rects(bytes: &[u8]) -> Vec<[f64; 4]> {
    let content = String::from_utf8_lossy(bytes);
    content
        .split("/Rect")
        .skip(1)
        .map(|tail| {
            let array = tail.trim_start().strip_prefix('[').expect("an array");
            let nums: Vec<f64> = array[..array.find(']').expect("a closed array")]
                .split_whitespace()
                .map(|n| n.parse().expect("rect number"))
                .collect();
            nums.try_into().expect("four numbers")
        })
        .collect()
}

/// `items` (YAML, indented by 6) placed freely on a page 200pt wide and
/// 100pt high.
fn page(items: &str) -> String {
    format!(
        "page: {{ size: {{ w: 200, h: 100 }}, margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n{items}"
    )
}

fn rects_of(items: &str) -> Vec<[f64; 4]> {
    link_rects(&render_template(&page(items), json!({})))
}

/// The link rectangles of `HELLO_IN_A_BOX` with its clip group changed by
/// `edit`, for a group that no template gives.
fn rects_with_clip(edit: impl FnOnce(&mut ClipShape)) -> Vec<[f64; 4]> {
    let mut doc = laid_out(&page(HELLO_IN_A_BOX));
    let LayoutItem::Clip(clip) = &mut doc.pages[0].items[0] else {
        panic!("the first item must be the clip group");
    };
    edit(clip);
    let (_pack, fonts) = shared_fonts();
    link_rects(&render_pdf(&doc, fonts, &AssetStore::empty()).expect("render"))
}

/// A linked text whose right half lies outside its container.
const HELLO_IN_A_BOX: &str = r#"
      - type: container
        box: { x: 0, y: 40, w: 60, h: 30 }
        style: { overflow: hidden }
        items:
          - { type: text, text: hello, link: { url: "https://example.com/" }, box: { x: 40, y: 0, w: 50 }, style: { fontSize: 10, lineHeight: 1.4 } }
"#;

/// A container with `overflow: hidden` and a linked 20x20 image in it.
fn image_in_a_box(container: &str, image: &str) -> String {
    format!(
        r#"
      - type: container
        box: {{ {container} }}
        style: {{ overflow: hidden }}
        items:
          - type: image
            box: {{ {image} }}
            src: "<svg viewBox=\"0 0 10 10\"><rect width=\"10\" height=\"10\"/></svg>"
            link: {{ url: "https://example.com/" }}
"#
    )
}

#[test]
fn a_link_that_is_fully_hidden_is_not_written() {
    let rects = rects_of(
        r#"
      - type: container
        box: { x: 0, y: 0, w: 60, h: 30 }
        style: { overflow: hidden }
        items:
          - { type: text, text: hello, link: { url: "https://example.com/" }, box: { x: 100, y: 0, w: 50 } }
"#,
    );
    assert_eq!(rects, Vec::<[f64; 4]>::new());
}

#[test]
fn a_link_that_is_half_hidden_ends_at_the_edge_of_the_container() {
    assert_eq!(rects_of(HELLO_IN_A_BOX), vec![[40.0, 46.0, 60.0, 60.0]]);
}

#[test]
fn an_image_link_is_cut_on_each_side() {
    // The container covers x 50..80 and y 30..60 from the page top.
    let container = "x: 50, y: 30, w: 30, h: 30";
    for (image, rect) in [
        ("x: 5, y: 5, w: 20, h: 20", [55.0, 45.0, 75.0, 65.0]),
        ("x: -5, y: 5, w: 20, h: 20", [50.0, 45.0, 65.0, 65.0]),
        ("x: 5, y: -5, w: 20, h: 20", [55.0, 55.0, 75.0, 70.0]),
        ("x: 15, y: 5, w: 20, h: 20", [65.0, 45.0, 80.0, 65.0]),
        ("x: 5, y: 15, w: 20, h: 20", [55.0, 40.0, 75.0, 55.0]),
    ] {
        assert_eq!(
            rects_of(&image_in_a_box(container, image)),
            vec![rect],
            "{image}"
        );
    }
}

#[test]
fn an_image_link_that_only_touches_the_container_is_not_written() {
    let container = "x: 50, y: 30, w: 30, h: 30";
    for image in [
        "x: -20, y: 5, w: 20, h: 20",
        "x: 5, y: -20, w: 20, h: 20",
        "x: 30, y: 5, w: 20, h: 20",
        "x: 5, y: 30, w: 20, h: 20",
    ] {
        assert_eq!(
            rects_of(&image_in_a_box(container, image)),
            Vec::<[f64; 4]>::new(),
            "{image}"
        );
    }
}

#[test]
fn a_text_link_that_ends_at_the_top_of_the_container_is_not_written() {
    // The hidden line is 12.6pt high and ends where the container starts, at
    // coordinates that f32 cannot hold: the link and the container must round
    // that shared edge alike.
    for y in ["5", "40.3", "70.7"] {
        let rects = rects_of(&format!(
            r#"
      - type: container
        box: {{ x: 0, y: {y}, w: 100, h: 20 }}
        style: {{ overflow: hidden }}
        items:
          - {{ type: text, text: hello, link: {{ url: "https://example.com/" }}, box: {{ x: 0, y: -12.6, w: 50 }}, style: {{ fontSize: 9, lineHeight: 1.4 }} }}
"#
        ));
        assert_eq!(rects, Vec::<[f64; 4]>::new(), "y: {y}");
    }
}

#[test]
fn a_link_that_fills_the_container_exactly_keeps_its_rectangle() {
    let items = image_in_a_box("x: 50, y: 30, w: 20, h: 20", "x: 0, y: 0, w: 20, h: 20");
    assert_eq!(rects_of(&items), vec![[50.0, 50.0, 70.0, 70.0]]);
}

/// A linked 100x100 image in two nested containers with `overflow: hidden`.
/// The outer one covers x 10..60 and y 10..50 from the page top; `inner` is
/// placed in it.
fn image_in_two_boxes(inner: &str) -> String {
    format!(
        r#"
      - type: container
        box: {{ x: 10, y: 10, w: 50, h: 40 }}
        style: {{ overflow: hidden }}
        items:
          - type: container
            box: {{ {inner} }}
            style: {{ overflow: hidden }}
            items:
              - type: image
                box: {{ x: 0, y: 0, w: 100, h: 100 }}
                src: "<svg viewBox=\"0 0 10 10\"><rect width=\"10\" height=\"10\"/></svg>"
                link: {{ url: "https://example.com/" }}
"#
    )
}

#[test]
fn nested_containers_leave_the_area_they_share() {
    // The outer container cuts the right edge, the inner one the other three.
    assert_eq!(
        rects_of(&image_in_two_boxes("x: 20, y: 5, w: 90, h: 15")),
        vec![[30.0, 70.0, 60.0, 85.0]]
    );
    // They share no area.
    assert_eq!(
        rects_of(&image_in_two_boxes("x: 60, y: 5, w: 90, h: 15")),
        Vec::<[f64; 4]>::new()
    );
}

#[test]
fn an_item_after_a_clip_group_is_not_cut() {
    let items = format!(
        r#"{HELLO_IN_A_BOX}
      - type: image
        box: {{ x: 100, y: 0, w: 20, h: 20 }}
        src: "<svg viewBox=\"0 0 10 10\"><rect width=\"10\" height=\"10\"/></svg>"
        link: {{ url: "https://example.com/" }}
"#
    );
    assert_eq!(
        rects_of(&items),
        vec![[40.0, 46.0, 60.0, 60.0], [100.0, 80.0, 120.0, 100.0]]
    );
}

#[test]
fn text_overflow_clip_cuts_the_last_line_and_drops_the_hidden_ones() {
    // Four words on four lines of 10pt; the box shows the first line and
    // 2pt of the second.
    let rects = rects_of(
        r#"
      - type: text
        text: "aaa aaa aaa aaa"
        box: { x: 0, y: 0, w: 20, h: 12 }
        link: { url: "https://example.com/" }
        style: { fontSize: 10, lineHeight: 1.0, textOverflow: clip }
"#,
    );
    assert_eq!(
        rects,
        vec![[0.0, 90.0, 19.49707, 100.0], [0.0, 88.0, 19.49707, 90.0]]
    );
}

#[test]
fn an_image_that_covers_its_box_is_linked_in_the_box_only() {
    // The square image is drawn 40x40 and cut to the 40x20 box.
    let rects = rects_of(
        r#"
      - type: image
        box: { x: 10, y: 30, w: 40, h: 20 }
        fit: cover
        src: "<svg viewBox=\"0 0 10 10\"><rect width=\"10\" height=\"10\"/></svg>"
        link: { url: "https://example.com/" }
"#,
    );
    assert_eq!(rects, vec![[10.0, 50.0, 50.0, 70.0]]);
}

#[test]
fn a_rounded_container_cuts_to_the_rectangle_around_it() {
    let items = HELLO_IN_A_BOX.replace("overflow: hidden", "overflow: hidden, borderRadius: 15");
    assert_eq!(rects_of(&items), vec![[40.0, 46.0, 60.0, 60.0]]);
}

#[test]
fn a_clip_group_with_no_usable_outline_writes_no_link() {
    // The unchanged group writes one, so each edit is what removes it.
    assert_eq!(rects_with_clip(|_| {}), vec![[40.0, 46.0, 60.0, 60.0]]);
    let none = Vec::<[f64; 4]>::new();
    // Finite in f64, infinite in the PDF's f32: no path can be made.
    assert_eq!(rects_with_clip(|clip| clip.w = 1e39), none);
    assert_eq!(rects_with_clip(|clip| clip.h = 1e39), none);
    assert_eq!(rects_with_clip(|clip| clip.x = f64::NAN), none);
    // Positive in f64, 0 in f32.
    assert_eq!(
        rects_with_clip(|clip| {
            clip.x = 45.0;
            clip.w = 1e-50;
        }),
        none
    );
}

#[test]
fn a_visible_part_that_is_0_wide_or_high_in_f32_writes_no_link() {
    // The link starts at x 40 and at y 40 from the page top.
    let none = Vec::<[f64; 4]>::new();
    assert_eq!(rects_with_clip(|clip| clip.w = 40.0 + 1e-9), none);
    assert_eq!(rects_with_clip(|clip| clip.h = 1e-9), none);
}
