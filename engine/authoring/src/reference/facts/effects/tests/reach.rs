//! What a key reaches: whether `box.padding` moves anything, whether an
//! `opacity` fades what an item holds, and whether a value inherited from the
//! document's style arrives.

use super::*;
use shojiku_core::ItemKind;

/// The items with a `box:`, and the container shape a repeat fills.
fn boxed() -> Vec<String> {
    let mut catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let defs = catalog["$defs"].as_object_mut().expect("$defs");
    let mut nodes: Vec<String> = ItemKind::ALL
        .iter()
        .map(|kind| format!("Item.{}", kind.as_str()))
        .filter(|node| locate(defs, &format!("{node}.box")).is_some())
        .collect();
    nodes.push("ContainerItem".to_string());
    nodes
}

#[test]
fn padding_moves_nothing_exactly_where_it_is_marked_ignored() {
    let nodes = boxed();
    assert_eq!(nodes.len(), 12, "{nodes:?}");
    let mut wrong = Vec::new();
    for node in nodes {
        let in_box = "padding: 5";
        let bordered = Written {
            style: "borderWidth: 1",
            ..Written::default()
        };
        let moved = drawn(&node, bordered) != drawn(&node, Written { in_box, ..bordered });
        let ignored = keyword(&node, "x-shojiku-ignores-padding") == json!(true);
        if moved == ignored {
            wrong.push(format!("`{node}`: moved {moved}"));
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// Without a fill or a border, an `opacity` that still changes the drawing
/// fades the content. A `rect` holds nothing, and draws nothing then.
#[test]
fn an_opacity_leaves_the_content_opaque_exactly_where_it_is_marked() {
    let plain = Written::default();
    let faded = Written {
        style: "opacity: 0.5",
        ..plain
    };
    let mut wrong = Vec::new();
    let nothing = shapes("Item.rect", "{ type: rect, box: { w: 40, h: 40 } }", "");
    for node in surfaces_taking(StyleKey::Opacity) {
        if drawn(&node, plain) == nothing {
            assert_eq!(node, "Item.rect");
            continue;
        }
        let marked = keyword(&node, "x-shojiku-decoration-only") == json!(["opacity"]);
        if (drawn(&node, plain) == drawn(&node, faded)) != marked {
            wrong.push(format!("`{node}`: marked {marked}"));
        }
        let [bordered, both] = ["borderWidth: 1", "borderWidth: 1, opacity: 0.5"]
            .map(|style| drawn(&node, Written { style, ..plain }));
        assert_ne!(
            bordered, both,
            "`{node}`: `opacity` changes nothing with a border"
        );
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// The other two places that take a `ContainerItem`, laid out by code of
/// their own: a `repeat`'s cell and a table column's.
#[test]
fn a_repeat_cell_and_a_table_cell_reach_as_far_as_a_repeat_flow_item() {
    const CELL: &str = "cell: { box: { w: 60, BOX }, style: { STYLE }, items: [{ type: text, text: TEXT, box: { w: 40, h: 40 } }] }";
    let repeat = "{ type: repeat, data: { key: rows }, CELL }";
    let table = "{ type: table, data: { key: rows }, columns: [{ label: x, CELL }] }";
    for template in [repeat, table] {
        let drawn = |in_box: &str, style: &str| {
            let item = template
                .replace("CELL", CELL)
                .replace("BOX", in_box)
                .replace("STYLE", style)
                .replace("TEXT", TEXT);
            shapes("ContainerItem", &item, "")
        };
        assert_eq!(drawn("", ""), drawn("", "opacity: 0.5"), "{template}");
        let bordered = drawn("", "borderWidth: 1");
        let faded = drawn("", "borderWidth: 1, opacity: 0.5");
        assert_ne!(bordered, faded, "{template}");
        assert_ne!(drawn("", ""), drawn("padding: 5", ""), "{template}");
    }
}

/// A value of each inherited key other than its initial one.
const INHERITED: [(StyleKey, &str, bool); 14] = [
    (StyleKey::FontSize, "13", false),
    (StyleKey::FontFamily, "ipamj-mincho", false),
    (StyleKey::LineHeight, "3", false),
    (StyleKey::Color, "\"#ff0000\"", false),
    (StyleKey::TextAlign, "right", false),
    (StyleKey::LineBreak, "anywhere", false),
    (StyleKey::TextSpacingTrim, "trim_start", false),
    (StyleKey::HangingPunctuation, "allow_end", true),
    (StyleKey::FontWeight, "bold", false),
    (StyleKey::FontStyle, "italic", false),
    (StyleKey::LetterSpacing, "3", false),
    (StyleKey::WritingMode, "vertical_rl", false),
    (StyleKey::TextOrientation, "upright", true),
    (StyleKey::TextCombineUpright, "{ digits: 2 }", true),
];

#[test]
fn an_inherited_value_arrives_except_where_it_is_marked_not_inherited() {
    let inherited: Vec<StyleKey> = facts::keys().filter(|key| facts::inherits(*key)).collect();
    assert_eq!(inherited.len(), INHERITED.len());
    let mut wrong = Vec::new();
    for (key, value, vertical) in INHERITED {
        assert!(inherited.contains(&key));
        let name = key.as_str();
        let outer = format!("{name}: {value}");
        for node in surfaces_taking(key) {
            let marked = keyword(&node, "x-shojiku-not-inherited")
                .as_array()
                .is_some_and(|keys| keys.contains(&json!(name)));
            let plain = Written {
                vertical,
                ..Written::default()
            };
            let arrived = drawn(&node, plain)
                != drawn(
                    &node,
                    Written {
                        outer: &outer,
                        ..plain
                    },
                );
            if arrived == marked {
                wrong.push(format!("`{node}` {outer}: arrived {arrived}"));
            }
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}
