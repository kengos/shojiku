//! Unit tests for the definitions harness: it reads what the door accepts at
//! each depth, and its assertion fails on a catalog that lost a field.

use super::*;

#[test]
fn answers_at_which_depth_the_text_is_definitions() {
    let lists = |levels: usize| {
        let open = "type: array, items: { ".repeat(levels - 1);
        let close = " }".repeat(levels - 1);
        format!("type: object\nproperties: {{ n: {{ {open}type: string{close} }} }}\n")
    };
    crate::testing::on_a_deep_document_stack(move || {
        assert_eq!(definitions_at_both_depths(&lists(16)), [true, true]);
        assert_eq!(definitions_at_both_depths(&lists(17)), [false, true]);
        assert_eq!(definitions_at_both_depths(&lists(64)), [false, true]);
        assert_eq!(definitions_at_both_depths(&lists(65)), [false, false]);
    });
}

fn parsed(field: &str) -> Definitions {
    let text = format!("type: object\nproperties: {{ n: {{ {field} }} }}\n");
    crate::parse_definitions(&text).expect("definitions")
}

#[test]
fn an_object_has_no_entry_of_its_own() {
    let object = parsed("type: object, properties: { a: { type: string } }");
    assert_fields_found(&object, &Catalog::from_definitions(&object));
}

#[test]
#[should_panic(expected = "a field is not in the catalog")]
fn a_catalog_without_a_field_fails() {
    assert_fields_found(&parsed("type: string"), &Catalog::default());
}
