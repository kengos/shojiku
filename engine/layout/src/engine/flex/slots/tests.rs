//! Unit tests for the children that join a flex or grid sequence and the
//! atoms of the slots they produce.

use super::*;
use serde_json::json;
use shojiku_core::Item;

fn item(value: serde_json::Value) -> Item {
    serde_json::from_value(value).unwrap()
}

fn atom(height: f64) -> Atom {
    Atom {
        height,
        items: Vec::new(),
        boxes: Vec::new(),
        rb: None,
    }
}

#[test]
fn flex_participants_skips_collapsed_children_and_absolute_children() {
    let items = vec![
        item(json!({"type": "rect", "box": {}})),
        item(json!({"type": "rect", "box": {"x": 5}})),
        item(json!({"type": "rect", "box": {}})),
        item(json!({"type": "page_break"})),
        item(json!({"type": "text", "text": "a"})),
        item(json!({"type": "rect", "box": {"y": 5}})),
    ];
    let visibility = [
        Visibility::Draw,
        Visibility::Draw,
        Visibility::Collapsed,
        Visibility::Draw,
        Visibility::Hidden,
        Visibility::Draw,
    ];
    let indices: Vec<usize> = flex_participants(&items, &visibility)
        .map(|(i, _)| i)
        .collect();
    assert_eq!(indices, vec![0, 4]);
}

#[test]
fn flex_participants_pairs_each_index_with_its_kind() {
    let items = vec![
        item(json!({"type": "text", "text": "a"})),
        item(json!({"type": "rect", "box": {}})),
    ];
    let visibility = [Visibility::Draw, Visibility::Draw];
    let kinds: Vec<(usize, &str)> = flex_participants(&items, &visibility)
        .map(|(i, kind)| match kind {
            FlexKind::Text(_) => (i, "text"),
            FlexKind::Rect(_) => (i, "rect"),
            _ => (i, "other"),
        })
        .collect();
    assert_eq!(kinds, vec![(0, "text"), (1, "rect")]);
}

#[test]
fn flex_atoms_keeps_the_flex_slots_in_order_and_drops_the_absolute_ones() {
    let slots = vec![
        Slot::Flex(atom(1.0)),
        Slot::Abs(atom(2.0), 7.0),
        Slot::Flex(atom(3.0)),
    ];
    let heights: Vec<f64> = Slot::flex_atoms(&slots).iter().map(|a| a.height).collect();
    assert_eq!(heights, vec![1.0, 3.0]);
}
