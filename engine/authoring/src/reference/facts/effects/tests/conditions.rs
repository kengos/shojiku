//! The keys that act in vertical text only, and the values a surface takes
//! and does nothing with.

use super::*;

/// A value of each key that vertical text alone can use on some surface.
const KEYS: [(StyleKey, &str); 3] = [
    (StyleKey::TextOrientation, "textOrientation: upright"),
    (
        StyleKey::TextCombineUpright,
        "textCombineUpright: { digits: 2 }",
    ),
    (
        StyleKey::HangingPunctuation,
        "hangingPunctuation: allow_end",
    ),
];

/// Whether writing `style` changes what `node` draws.
fn acts(node: &str, style: &str, vertical: bool) -> bool {
    let written = Written {
        vertical,
        ..Written::default()
    };
    drawn(node, written) != drawn(node, Written { style, ..written })
}

#[test]
fn a_key_marked_vertical_only_acts_in_vertical_text_only() {
    let vertical = json!({ "writingMode": "vertical_rl" });
    let mut wrong = Vec::new();
    for (key, style) in KEYS {
        let name = key.as_str();
        let everywhere = keyword(&format!("Style.{name}"), "x-shojiku-effective-when");
        for node in surfaces_taking(key) {
            let here = keyword(&node, "x-shojiku-style-effective-when")[name].clone();
            let marked = everywhere == vertical || here == vertical;
            for (vertical, expected) in [(true, true), (false, !marked)] {
                if acts(&node, style, vertical) != expected {
                    wrong.push(format!("`{node}` {style}, vertical: {vertical}"));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// A character grid's direction is its own `writingMode`, so that is the one
/// the condition reads there.
#[test]
fn a_character_grid_does_not_turn_vertical_from_its_style() {
    let combine = "textCombineUpright: { digits: 2 }";
    let turned = "writingMode: vertical_rl, textCombineUpright: { digits: 2 }";
    assert!(acts("Item.char_grid", combine, true));
    assert!(!acts("Item.char_grid", turned, false));
}

/// A span is laid out in the direction of its text item, so a writing mode in
/// the span's own `style:` does not count.
#[test]
fn a_span_does_not_turn_vertical_from_its_own_style() {
    let combine = "textCombineUpright: { digits: 2 }";
    let turned = "writingMode: vertical_rl, textCombineUpright: { digits: 2 }";
    assert!(acts("Span", combine, true));
    assert!(!acts("Span", turned, false));
}

/// The writing mode that counts is the one of the text a value reaches: a
/// horizontal container passes the key on to vertical text inside it.
#[test]
fn a_horizontal_container_passes_a_vertical_only_key_on() {
    let holding = |style: &str| {
        let item = format!(
            "{{ type: container, style: {{ {style} }}, items: [{{ type: text, text: {TEXT}, box: {{ w: 40, h: 40 }}, style: {{ writingMode: vertical_rl }} }}] }}"
        );
        shapes("Item.container", &item, "")
    };
    assert_ne!(holding(""), holding("textOrientation: upright"));
    assert_ne!(holding(""), holding("textCombineUpright: { digits: 2 }"));
}

/// An inert value is the initial one, not an unset key: it replaces what the
/// document's style says.
#[test]
fn an_inert_value_replaces_an_inherited_one() {
    let grid = |style: &str| {
        let outer = "textCombineUpright: { digits: 2 }";
        let written = Written {
            vertical: true,
            style,
            outer,
            ..Written::default()
        };
        drawn("Item.char_grid", written)
    };
    assert_eq!(
        grid("textCombineUpright: all"),
        grid("textCombineUpright: none")
    );
    assert_ne!(grid("textCombineUpright: all"), grid(""));
}

#[test]
fn a_value_marked_inert_draws_what_the_initial_one_draws() {
    let values = [
        (StyleKey::TextCombineUpright, "all", &[true][..]),
        (StyleKey::TextOverflow, "shrink", &[false, true]),
        (StyleKey::TextOverflow, "ellipsis", &[false, true]),
        (StyleKey::TextOverflow, "clip", &[false, true]),
    ];
    let mut wrong = Vec::new();
    for (key, value, modes) in values {
        let name = key.as_str();
        for node in surfaces_taking(key) {
            let inert = keyword(&node, "x-shojiku-inert-values")[name]
                .as_array()
                .is_some_and(|values| values.contains(&json!(value)));
            for vertical in modes {
                if acts(&node, &format!("{name}: {value}"), *vertical) == inert {
                    wrong.push(format!("`{node}` {name}: {value}, vertical: {vertical}"));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}
