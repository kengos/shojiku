//! The key for each limit of the reader, in each document, and none for a limit
//! at its largest value or one that no key sets.

use super::*;
use std::collections::BTreeSet;

/// The key of each limit that all documents share, or that definitions alone
/// have.
const KEYS: [(Limit, &str); 9] = [
    (Limit::Depth, "maxInputDepth"),
    (Limit::Nodes, "maxInputNodes"),
    (Limit::AliasEvents, "maxInputAliasEvents"),
    (Limit::AnchoredValues, "maxInputAliasEvents"),
    (Limit::SchemaDepth, "maxSchemaDepth"),
    (Limit::SchemaNodes, "maxSchemaNodes"),
    (Limit::EnumValues, "maxSchemaEnumValues"),
    (Limit::DisplayFormats, "maxSchemaDisplayFormats"),
    (Limit::KeyPath, "maxSchemaKeyPathChars"),
];

/// The key of the size of each document.
const SIZES: [(&str, &str); 3] = [
    ("template", "maxTemplateBytes"),
    ("definitions", "maxDefinitionsBytes"),
    ("params", "maxParamsBytes"),
];

/// A row that no limit of the reader is mapped to would be a setting no
/// refusal names.
#[test]
fn every_row_of_the_table_is_the_key_of_a_limit() {
    let named = KEYS
        .map(|(_, key)| key)
        .into_iter()
        .chain(SIZES.map(|(_, key)| key));
    let rows = InputLimits::SPECS.iter().map(|row| row.key);
    assert_eq!(
        named.collect::<BTreeSet<_>>(),
        rows.collect::<BTreeSet<_>>()
    );
}

#[test]
fn a_limit_every_document_shares_has_one_key() {
    for what in ["template", "definitions", "params"] {
        for (limit, key) in KEYS {
            let value = if limit == Limit::AnchoredValues {
                5
            } else {
                10
            };
            let expected = Some((key, value));
            assert_eq!(setting(what, limit, 10), expected, "{what} {limit:?}");
        }
    }
}

#[test]
fn a_size_or_a_total_of_text_has_the_key_of_its_document() {
    for limit in [
        Limit::InputBytes,
        Limit::TextBytes,
        Limit::AnchoredTextBytes,
    ] {
        for (what, key) in SIZES {
            assert_eq!(setting(what, limit, 10), Some((key, 10)), "{limit:?}");
        }
        assert_eq!(setting("locale", limit, 10), None);
    }
}

#[test]
fn a_limit_at_its_largest_value_has_no_key() {
    for (limit, most) in [
        (Limit::InputBytes, 4_294_967_295),
        (Limit::TextBytes, 4_294_967_295),
        (Limit::AnchoredTextBytes, 4_294_967_295),
        (Limit::Depth, 120),
        (Limit::Nodes, 4_294_967_295),
        (Limit::AliasEvents, 4_294_967_295),
        (Limit::SchemaDepth, 64),
        (Limit::SchemaNodes, 4_294_967_295),
        (Limit::EnumValues, 4_294_967_295),
        (Limit::DisplayFormats, 4_294_967_295),
        (Limit::KeyPath, 4_294_967_295),
    ] {
        assert_eq!(setting("params", limit, most), None, "{limit:?}");
        assert!(setting("params", limit, most - 1).is_some(), "{limit:?}");
    }
}

/// The number refused over is twice the value of the key.
#[test]
fn values_under_anchors_are_held_to_twice_the_alias_events() {
    assert_eq!(
        setting("params", Limit::AnchoredValues, 8_589_934_588),
        Some(("maxInputAliasEvents", 4_294_967_294))
    );
    assert_eq!(
        setting("params", Limit::AnchoredValues, 8_589_934_590),
        None
    );
}
