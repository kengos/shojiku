//! Dashed strokes and rounded corners on the PDF backend. Pixel-exact
//! behavior is asserted on the PNG backend (both consume the same tree);
//! here the concern is that the krilla calls are well-formed.

use super::*;

#[test]
fn renders_dashed_dotted_and_rounded_boxes() {
    let bytes = render_template(
        r##"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: rect
        box: { x: 20, y: 20, w: 160, h: 60 }
        style: { borderWidth: 2, borderStyle: dashed, borderRadius: 8 }
      - type: rect
        box: { x: 20, y: 100, w: 160, h: 60 }
        style: { borderWidth: 2, borderStyle: dotted }
      - type: rect
        box: { x: 20, y: 180, w: 160, h: 60 }
        style: { backgroundColor: '#eeeeee', borderRadius: "50%" }
      - type: line
        from: { x: 20, y: 260 }
        to: { x: 180, y: 260 }
        style: { width: 0.8, style: dashed }
"##,
        json!({}),
    );
    assert!(bytes.starts_with(b"%PDF-"));
    let content = String::from_utf8_lossy(&bytes);
    let pages = content.matches("/Type /Page").count() + content.matches("/Type/Page").count();
    assert!(pages >= 1, "the dashed/rounded page is written");
}
