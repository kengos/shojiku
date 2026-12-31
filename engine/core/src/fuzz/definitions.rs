//! The harness of the definitions door, which the `core_definitions` fuzz
//! target and the corpus replay test both run.

use docdefs::{Definitions, SchemaLimits, SchemaType};

use crate::limit::Set;
use crate::{Catalog, InputLimits};

/// Parses `text` as definitions under the default limits, then with the
/// deepest schema a host can allow, and builds the catalog of each it parses:
/// the walk over the schema is the recursive half. Answers whether each
/// parsed.
///
/// # Panics
///
/// Panics when the largest depth is not accepted, when the default limits read
/// a text that the largest depth refuses, and when a catalog does not have a
/// top-level field.
pub fn definitions_at_both_depths(text: &str) -> [bool; 2] {
    let mut deepest = InputLimits::default();
    let set = deepest.set("maxSchemaDepth", SchemaLimits::MOST_DEPTH as u64);
    assert_eq!(set, Set::Done, "the largest depth is accepted");
    let parsed = [InputLimits::default(), deepest].map(|limits| {
        crate::parse_definitions_with(text, &limits)
            .map(|definitions| {
                assert_fields_found(&definitions, &Catalog::from_definitions(&definitions));
            })
            .is_ok()
    });
    assert!(parsed[1] || !parsed[0], "a higher limit refuses more");
    parsed
}

/// Asserts that `catalog` has each top-level field of `definitions`. An object
/// has no entry of its own, only its fields have.
fn assert_fields_found(definitions: &Definitions, catalog: &Catalog) {
    for (name, schema) in &definitions.properties {
        let found = catalog.contains(name) || schema.schema_type == SchemaType::Object;
        assert!(found, "a field is not in the catalog");
    }
}

#[cfg(test)]
mod tests;
