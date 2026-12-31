//! The parse entry points of definitions and params, for what this crate adds
//! to the readers in `docdefs`: the v1 migration hint, and the catalog and
//! validation over a definitions document at its caps.

use super::*;
use crate::{Limit, MAX_SCHEMA_DEPTH};

/// A chain of `depth` nested objects ending in one string leaf.
fn nested(depth: usize) -> String {
    let mut yaml = String::from("type: object\nproperties:\n");
    let mut indent = String::from("  ");
    for level in 0..depth.saturating_sub(1) {
        yaml.push_str(&format!(
            "{indent}n{level}:\n{indent}  type: object\n{indent}  properties:\n"
        ));
        indent.push_str("    ");
    }
    yaml.push_str(&format!("{indent}leaf:\n{indent}  type: string\n"));
    yaml
}

#[test]
fn depth_at_the_cap_parses_and_flattens() {
    // The cap's admitted maximum must WORK downstream, not just parse.
    let defs = parse_definitions(&nested(MAX_SCHEMA_DEPTH)).expect("parse at cap");
    let catalog = crate::Catalog::from_definitions(&defs);
    let key = (0..MAX_SCHEMA_DEPTH - 1)
        .map(|level| format!("n{level}"))
        .chain(std::iter::once("leaf".to_string()))
        .collect::<Vec<_>>()
        .join(".");
    assert!(catalog.scalar(&key).is_some(), "missing {key}");

    // The params walk also works at the admitted maximum: a params tree
    // mirroring the at-cap schema with a type violation at the leaf is
    // still found (and nothing overflows).
    let mut value = serde_json::json!({ "leaf": 42 });
    for level in (0..MAX_SCHEMA_DEPTH - 1).rev() {
        value = serde_json::json!({ (format!("n{level}")): value });
    }
    let template = crate::parse_template("sections:\n  body:\n    type: flow\n    items: []\n")
        .expect("template");
    let diags = crate::validate(Some(&defs), &template, Some(&value));
    assert!(
        diags.iter().any(|d| d.code == "params_type_mismatch"),
        "{diags:?}"
    );
}

#[test]
fn arrays_inside_array_rows_parse_and_skip_the_row_fields() {
    // A row can carry a list (a `list` item inside a repeat cell binds it):
    // the schema stays params-isomorphic, so this parses; the catalog
    // registers the row's SCALAR fields only — row-scoped array bindings
    // are layout's check, not the catalog's.
    let defs = parse_definitions(
        "type: object\nproperties:\n  rows:\n    type: array\n    items:\n      type: object\n      properties:\n        name:\n          type: string\n        inner:\n          type: array\n          items:\n            type: string\n",
    )
    .expect("parse");
    let catalog = crate::Catalog::from_definitions(&defs);
    assert!(catalog.array_field("rows", "name").is_some());
    assert!(catalog.array_field("rows", "inner").is_none());
    assert!(catalog.row_array("rows", "inner"));
    assert!(!catalog.row_array("rows", "name"));
    assert!(!catalog.row_array("ghost", "inner"));
}

#[test]
fn array_of_arrays_parses() {
    let defs = parse_definitions(
        "type: object\nproperties:\n  grid:\n    type: array\n    items:\n      type: array\n      items:\n        type: number\n",
    )
    .expect("parse");
    assert!(crate::Catalog::from_definitions(&defs).is_array("grid"));
}

#[test]
fn v1_groups_form_gets_a_migration_hint() {
    let err = parse_definitions("groups:\n  - id: g\n    fields: []\n").expect_err("reject");
    let CoreError::Located { path, message, .. } = &err else { panic!("{err:?}") };
    assert_eq!(path, "groups");
    assert!(message.contains("v1 form"), "message: {message}");
    assert!(
        message.contains("docs/engine/definitions.md"),
        "message: {message}"
    );
}

#[test]
fn an_oversize_definitions_document_is_not_re_parsed_by_the_v1_hint() {
    // The door's error arm calls `v1_form_hint`, which once parsed the whole
    // input again with no bound of its own; it now reads the tree the YAML
    // door returned, and an oversize input never becomes one.
    //
    // This fixture is VALID YAML whose top-level key is the one the hint
    // looks for. That is what makes the test fire: if the hint runs, it
    // finds `groups` and returns `Located`, so seeing `OverLimit` proves the
    // second parse did not happen. A BROKEN fixture would not do: the
    // hint returns `None` on it either way, and `OverLimit` would surface
    // whether or not the parse ran.
    let doc = "groups:\n  - name: a\n";
    let oversize = format!("{doc}{}", "#".repeat(crate::MAX_INPUT_BYTES));
    let err = parse_definitions(&oversize).expect_err("must refuse");
    assert!(
        matches!(
            err,
            CoreError::OverLimit {
                what: "definitions",
                limit: Limit::InputBytes,
                most: 16_777_216,
                given: Some(bytes),
                ..
            } if bytes == oversize.len()
        ),
        "the v1 hint re-parsed the input: {err:?}"
    );
    // Positive control: the same document UNDER the cap does reach the hint,
    // so the assertion above is the cap talking and not a dead code path.
    let hint = parse_definitions(doc).expect_err("the v1 form is refused");
    assert!(matches!(hint, CoreError::Located { .. }), "got: {hint:?}");
}

#[test]
fn a_key_path_at_the_cap_parses_and_flattens_and_a_longer_one_is_refused() {
    let named =
        |name: &str| format!("type: object\nproperties: {{ {name}: {{ type: string }} }}\n");
    let key = "k".repeat(1000);
    let defs = parse_definitions(&named(&key)).expect("parse at cap");
    assert!(
        crate::Catalog::from_definitions(&defs)
            .scalar(&key)
            .is_some()
    );

    let err = parse_definitions(&named(&"k".repeat(1001))).expect_err("one over the cap");
    let at = "k".repeat(189);
    assert_eq!(
        err.to_string(),
        format!(
            "definitions is over a limit at `properties.{at}…`: a key path is longer than 1000 characters (`maxSchemaKeyPathChars`)"
        )
    );
}

#[test]
fn a_field_takes_256_display_formats_and_one_more_is_refused() {
    let listing = |n: usize| {
        let ids: Vec<String> = (0..n).map(|i| format!("{{ id: f{i} }}")).collect();
        format!(
            "type: object\nproperties:\n  total:\n    type: number\n    displayFormats: [{}]\n",
            ids.join(", ")
        )
    };
    let defs = parse_definitions(&listing(crate::MAX_DISPLAY_FORMATS)).expect("parse at cap");
    let catalog = crate::Catalog::from_definitions(&defs);
    let spec = catalog.scalar("total").expect("declared");
    assert_eq!(spec.formats.len(), 256);

    let err = parse_definitions(&listing(257)).expect_err("one over the cap");
    assert_eq!(
        err.to_string(),
        "definitions is over a limit at `properties.total`: `displayFormats` lists more than 256 formats (`maxSchemaDisplayFormats`)"
    );
}
