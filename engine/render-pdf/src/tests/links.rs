//! `link` annotations on the PDF backend: URI actions per line/run,
//! image draw boxes, and links inside clip groups.

use super::*;

fn lossy(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).to_string()
}

fn link_count(content: &str) -> usize {
    content.matches("/Subtype /Link").count() + content.matches("/Subtype/Link").count()
}

#[test]
fn linked_text_emits_one_uri_annotation_per_line() {
    // `box.w: 40` wraps three identical words onto three lines: one
    // borderless URI annotation per line rect.
    let bytes = render_template(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 600 }
    items:
      - type: text
        text: "aaa aaa aaa"
        box: { w: 40 }
        link: { url: "https://example.com/shop" }
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({}),
    );
    let content = lossy(&bytes);
    assert!(content.contains("/Annots"), "no /Annots array in output");
    assert!(content.contains("/URI"), "no URI action in output");
    assert!(content.contains("https://example.com/shop"));
    assert_eq!(link_count(&content), 3, "one annotation per wrapped line");
}

#[test]
fn span_link_annotates_only_that_run() {
    let bytes = render_template(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 600 }
    items:
      - type: text
        box: { w: 400 }
        spans:
          - text: "see "
          - text: terms
            link: { url: "https://example.com/terms" }
"#,
        json!({}),
    );
    let content = lossy(&bytes);
    assert_eq!(link_count(&content), 1, "only the linked run annotates");
    assert!(content.contains("https://example.com/terms"));
}

#[test]
fn image_and_clipped_text_links_annotate() {
    // An inline-SVG image link plus a `textOverflow: clip` text link:
    // the annotation walk covers image boxes and recurses into the clip
    // group the block was wrapped in.
    let bytes = render_template(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 600 }
    items:
      - type: image
        box: { w: 40, h: 40 }
        src: "<svg viewBox=\"0 0 10 10\"><rect width=\"10\" height=\"10\"/></svg>"
        link: { url: "https://example.com/logo" }
      - type: text
        text: "aaa aaa aaa aaa"
        box: { w: 40, h: 12 }
        link: { url: "https://example.com/clipped" }
        style: { fontSize: 10, lineHeight: 1.0, textOverflow: clip }
"#,
        json!({}),
    );
    let content = lossy(&bytes);
    assert!(content.contains("https://example.com/logo"));
    assert!(content.contains("https://example.com/clipped"));
    assert!(link_count(&content) >= 2);
}

#[test]
fn linkless_documents_carry_no_annotations() {
    let bytes = render_template(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 600 }
    items:
      - type: text
        text: plain
"#,
        json!({}),
    );
    let content = lossy(&bytes);
    assert_eq!(link_count(&content), 0);
    assert!(!content.contains("/URI"));
}

const VERTICAL_RICH_LINK: &str = r#"
page: { size: { w: 200, h: 260 }, margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: text
        box: { x: 0, y: 0, w: 200, h: 260 }
        style: { fontSize: 24, lineHeight: 1.5, writingMode: vertical_rl }
        spans:
          - { text: "吾輩は" }
          - { text: "猫", link: { url: "https://example.com/cat" } }
"#;

#[test]
fn a_vertical_rich_line_annotates_only_the_runs_that_carry_a_link() {
    let bytes = render_template(VERTICAL_RICH_LINK, json!({}));
    let content = lossy(&bytes);
    assert_eq!(link_count(&content), 1, "only the linked run annotates");
    assert!(content.contains("https://example.com/cat"));
}

#[test]
fn a_vertical_line_with_no_runs_in_a_block_without_a_link_is_not_annotated() {
    // The block has no block-level link and its first line has no runs; only
    // the second line's run carries a link, so exactly one annotation exists.
    let mut doc = laid_out(VERTICAL_RICH_LINK);
    let LayoutItem::Text(block) = &mut doc.pages[0].items[0] else {
        panic!("the first item must be the text block");
    };
    assert!(block.link.is_none());
    let mut empty = block.lines[0].clone();
    empty.runs.clear();
    block.lines.insert(0, empty);
    let (_pack, fonts) = shared_fonts();
    let bytes = render_pdf(&doc, fonts, &shojiku_image::AssetStore::empty()).expect("render");
    let content = lossy(&bytes);
    assert_eq!(link_count(&content), 1, "only the linked run annotates");
}

#[test]
fn a_vertical_rich_link_annotates_the_rectangle_of_its_run() {
    // The linked 猫 is the second run, so its offset down the column is
    // greater than 0. x 164..200 is the right-most column, one line height
    // (36) wide; PDF y points up from the page bottom, so each y is the page
    // height (260) minus the run's bottom (95.53125) and top (71.53125).
    let bytes = render_template(VERTICAL_RICH_LINK, json!({}));
    let content = lossy(&bytes);
    let rect = content
        .split("/Rect")
        .nth(1)
        .and_then(|tail| tail.split('[').nth(1))
        .and_then(|tail| tail.split(']').next())
        .expect("a /Rect array in the annotation dict");
    let nums: Vec<f64> = rect
        .split_whitespace()
        .map(|n| n.parse().expect("rect number"))
        .collect();
    assert_eq!(nums, vec![164.0, 164.46875, 200.0, 188.46875]);
}
