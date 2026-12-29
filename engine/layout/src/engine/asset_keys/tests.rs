//! `AssetKeys` works a key out once for each item.

use super::*;

fn image(src: Option<&str>) -> ImageItem {
    serde_json::from_value(serde_json::json!({ "src": src })).expect("image item")
}

#[test]
fn the_key_of_an_item_is_worked_out_once() {
    let mut keys = AssetKeys::default();
    let mut item = image(Some("logo.png"));
    assert_eq!(keys.get(&item).as_deref(), Some("src:logo.png"));
    // The template does not change during a layout; here it does, to show
    // that the second answer is the first one.
    item.src = Some("other.png".to_owned());
    assert_eq!(keys.get(&item).as_deref(), Some("src:logo.png"));
}

#[test]
fn each_item_has_its_own_key() {
    let mut keys = AssetKeys::default();
    let items = [image(Some("a.png")), image(Some("b.png")), image(None)];
    let found: Vec<_> = items.iter().map(|item| keys.get(item)).collect();
    assert_eq!(
        found,
        [
            Some("src:a.png".to_owned()),
            Some("src:b.png".to_owned()),
            None
        ]
    );
}
