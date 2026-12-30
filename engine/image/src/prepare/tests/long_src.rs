//! The key of a `src:`: the text itself up to 1,000 characters, and the
//! SHA-256 of a longer one.

use super::*;

/// The key of an image item with this `src:`, and the key `prepare_assets`
/// stored its asset under.
fn keys(src: &str) -> (String, Option<String>) {
    let tpl = template_with_image(&format!("        src: {}", json!(src)));
    let Body::Flow(flow) = &tpl.sections.body else { panic!("flow") };
    let Item::Image(image) = &flow.items[0] else { panic!("image") };
    let key = asset_key(image).expect("key");
    let (store, _) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    let stored = store.get(&key).map(|asset| asset.id.clone());
    (key, stored)
}

/// An SVG of exactly `chars` characters, each of its padding one `pad`.
fn svg(chars: usize, pad: char) -> String {
    let (open, close) = ("<svg viewBox='0 0 8 8'><!--", "--></svg>");
    let padding = chars - open.len() - close.len();
    format!("{open}{}{close}", pad.to_string().repeat(padding))
}

#[test]
fn a_src_of_a_thousand_characters_is_its_own_key() {
    // Counted in characters: each of the padding is three bytes.
    let src = svg(1000, '画');
    let key = format!("src:{src}");
    assert_eq!(keys(&src), (key.clone(), Some(key)));
}

#[test]
fn a_longer_src_is_keyed_by_its_digest() {
    let (key, stored) = keys(&svg(1001, 'a'));
    assert_eq!(
        key,
        "src-sha256:69782dfa3e58f8635ba930e9f11184c79f72ae4c5369a3fa7351d4f2cec56d0c"
    );
    assert_eq!(stored, Some(key));
}

#[test]
fn two_long_sources_that_differ_at_the_end_have_two_keys() {
    let long = "a".repeat(2000);
    assert_ne!(
        keys(&format!("{long}.png")).0,
        keys(&format!("{long}.gif")).0
    );
}
