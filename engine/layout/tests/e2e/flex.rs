//! Flex placement (box-model Phase 2), split by axis/concern:
//! `column` (stacking, justify/align, auto margins), `row` (side-by-side
//! placement and shares), and `mixed` (absolute escape hatch, flow auto
//! margins, repeat cells, box index, hostile degradations). Shared
//! template builders live here.

use crate::common::*;

mod baseline;
mod column;
mod freeze;
mod intrinsic;
mod mixed;
mod overflow;
mod row;

pub(crate) fn container_body(container_box: &str, children: &str) -> String {
    let mut yaml = format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: {container_box}\n        items:\n"
    );
    for line in children.lines() {
        yaml.push_str(&format!("          {line}\n"));
    }
    yaml
}

fn rect_ys(yaml: &str) -> Vec<f64> {
    let (doc, diags) = run(yaml, json!({}));
    assert!(!diags.has_errors(), "{:?}", diags);
    rect_shapes(&doc.pages[0]).iter().map(|r| r.y).collect()
}

const TWO_RECTS: &str = "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 200, h: 20 }\n- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 200, h: 20 }";

/// The layout [`text_grower_layout`] returns: every rect as `(x, y, w, h)`,
/// every clip box as `(x, y, w, h)`, the `y` of every line of the four-line
/// text, and every diagnostic code.
#[derive(Debug, PartialEq)]
pub(crate) struct TextGrowerLayout {
    pub(crate) rects: Vec<(f64, f64, f64, f64)>,
    pub(crate) clips: Vec<(f64, f64, f64, f64)>,
    pub(crate) lines: Vec<f64>,
    pub(crate) codes: Vec<String>,
}

/// The layout of a four-line, 40pt-tall bordered text (`fontSize: 10`,
/// `lineHeight: 1.0`, plus `extra_style`) followed by a 20 x 20 bordered
/// container, both children of `container_box`.
pub(crate) fn text_grower_layout(
    container_box: &str,
    text_box: &str,
    extra_style: &str,
) -> TextGrowerLayout {
    let children = format!(
        "- type: text\n  text: \"a\\nb\\nc\\nd\"\n  box: {text_box}\n  style: {{ borderWidth: 1, fontSize: 10, lineHeight: 1.0{extra_style} }}\n\
         - type: container\n  box: {{ h: 20, w: 20 }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: z"
    );
    let (doc, diags) = run(&container_body(container_box, &children), json!({}));
    let mut layout = TextGrowerLayout {
        rects: rect_shapes(&doc.pages[0])
            .iter()
            .map(|r| (r.x, r.y, r.w, r.h))
            .collect(),
        clips: Vec::new(),
        lines: Vec::new(),
        codes: diags.iter().map(|d| d.code.to_string()).collect(),
    };
    collect_grower_text(&doc.pages[0].items, &mut layout);
    layout
}

/// Adds the line `y` values of the four-line text of [`text_grower_layout`]
/// and every clip box to `layout`, descending into `clip` items (a
/// `textOverflow: clip` text is wrapped in one).
fn collect_grower_text(items: &[LayoutItem], layout: &mut TextGrowerLayout) {
    for item in items {
        match item {
            LayoutItem::Text(b) if b.lines[0].text != "z" => {
                layout.lines.extend(b.lines.iter().map(|l| l.y));
            }
            LayoutItem::Clip(c) => {
                layout.clips.push((c.x, c.y, c.w, c.h));
                collect_grower_text(&c.items, layout);
            }
            _ => {}
        }
    }
}
