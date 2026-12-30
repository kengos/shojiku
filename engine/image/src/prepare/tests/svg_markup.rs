//! SVG markup the engine does not read: more than 1,024 namespace
//! declarations, more than 256 attributes on one element, or a namespace
//! name over 256 bytes. Each is refused as any other unusable image is: an
//! error for a template's `src:`, a warning for a params value.

use super::*;

/// What preparing `svg` reports, once as the template's `src:` and once as a
/// params value, as `code: message`.
fn reported(svg: &str) -> Vec<String> {
    let src = serde_json::to_string(svg).expect("a YAML string");
    let mut out = Vec::new();
    for (source, params) in [
        (format!("        src: {src}"), json!({})),
        (
            "        data: { key: pic }".to_owned(),
            json!({ "pic": svg }),
        ),
    ] {
        let (store, diags) = prepare_assets(
            &template_with_image(&source),
            &params,
            &AssetPolicy::default(),
            &ImageLimits::default(),
            None,
        );
        assert_eq!(store.len(), usize::from(diags.is_empty()));
        out.extend(
            diags
                .iter()
                .map(|d| format!("{}: {}", d.code.as_str(), d.message)),
        );
    }
    out
}

fn refused(reason: &str) -> [String; 2] {
    [
        format!("invalid_image_asset: inline image: invalid svg: {reason}"),
        format!("invalid_image_data: inline image: invalid svg: {reason}"),
    ]
}

fn svg(attributes: &str) -> String {
    format!(r#"<svg viewBox="0 0 8 8" {attributes}><rect width="8" height="8"/></svg>"#)
}

fn declarations(count: usize) -> String {
    (0..count).map(|i| format!("xmlns:n{i}='u' ")).collect()
}

#[test]
fn an_svg_with_1024_namespace_declarations_is_loaded_and_with_1025_refused() {
    assert_eq!(reported(&svg(&declarations(1024))), [""; 0]);
    assert_eq!(
        reported(&svg(&declarations(1025))),
        refused("more than 1024 namespace declarations")
    );
}

#[test]
fn an_element_with_256_attributes_is_loaded_and_with_257_refused() {
    // The `viewBox` is one of them.
    let attributes = |count: usize| -> String { (1..count).map(|i| format!("a{i}='' ")).collect() };
    assert_eq!(reported(&svg(&attributes(256))), [""; 0]);
    assert_eq!(
        reported(&svg(&attributes(257))),
        refused("more than 256 attributes on one element")
    );
}

#[test]
fn a_namespace_name_of_256_bytes_is_loaded_and_of_257_refused() {
    // The XML reader takes both names as a declaration.
    for name in ["xmlns:n", "n:xmlns"] {
        let named = |bytes: usize| svg(&format!("{name}='{}'", "u".repeat(bytes)));
        assert_eq!(reported(&named(256)), [""; 0]);
        assert_eq!(
            reported(&named(257)),
            refused("a namespace name is over 256 bytes")
        );
    }
}
