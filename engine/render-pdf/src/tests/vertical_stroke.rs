//! Vertical text drawn after a stroked shape: the text takes no stroke from
//! the shape before it.

use super::invisible::content_streams;
use super::*;

const TEXT: &str = "{ type: text, text: \"あ\", box: { x: 10, y: 10, w: 40, h: 40 }, style: { writingMode: vertical_rl, color: \"#ff0000\" } }";
const LINE: &str =
    "{ type: line, from: { x: 10, y: 60 }, to: { x: 90, y: 60 }, style: { width: 5 } }";

/// The content stream of an absolute page holding `items`.
fn content(items: &[&str]) -> String {
    let mut template = String::from(
        "page: { size: { w: 100, h: 100 }, margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n",
    );
    for item in items {
        template.push_str(&format!("      - {item}\n"));
    }
    let streams = content_streams(&render_template(&template, json!({})));
    let page = streams.iter().find(|s| s.starts_with(b"q "));
    String::from_utf8(page.expect("page content").clone()).expect("ASCII operators")
}

/// The text's part of a page's content: every graphics operator set for it,
/// from the page transform of its own block.
fn text_part(content: &str) -> &str {
    let before = &content[..content.find("BT").expect("a text object")];
    &content[before.rfind(" cm ").expect("the page transform") + 4..]
}

#[test]
fn vertical_text_after_a_stroked_shape_is_drawn_without_its_stroke() {
    let alone = content(&[TEXT]);
    let alone = text_part(&alone);
    assert!(alone.contains("0 Tr"), "{alone}");
    assert!(!alone.contains(" RG") && !alone.contains(" w "), "{alone}");
    for between in [
        None,
        Some("{ type: ellipse, box: { x: 50, y: 10, w: 40, h: 40 }, style: { borderWidth: 0 } }"),
        Some("{ type: checkbox, box: { x: 50, y: 10, w: 12, h: 12 }, style: { borderWidth: 0 } }"),
    ] {
        let items: Vec<&str> = [Some(LINE), between, Some(TEXT)]
            .into_iter()
            .flatten()
            .collect();
        assert_eq!(text_part(&content(&items)), alone, "{between:?}");
    }
}
