//! The walk over the deepest definitions the reader takes, on a thread with a
//! small stack: 64 levels in three shapes, and the most objects a document can
//! nest. The walk does not enter a list of lists, so the shapes that end in
//! them stop it there. The definitions are read with the reader's own limits,
//! so what is tested is the walk alone.

use super::super::*;
use docdefs::{SchemaLimits, yaml};

/// A small part of the stack that reading a document needs, so a walk that
/// took much of a stack would not pass because the reading fits.
const SMALL_STACK: usize = 256 << 10;

/// The keys of `depth` nested objects, each in the one before, with a field
/// `n` of the keys `inside` in the last.
fn objects(depth: usize, inside: &str) -> String {
    let open = "type: object, properties: { n: { ".repeat(depth);
    format!("{open}{inside}{}", " } }".repeat(depth))
}

/// The keys of an object with a string `code` and a list `n`, which holds
/// lists `depth` deep and then strings.
fn innermost(depth: usize) -> String {
    let open = "type: array, items: { ".repeat(depth);
    let lists = format!("{open}type: string{}", " }".repeat(depth));
    format!("type: object, properties: {{ code: {{ type: string }}, n: {{ {lists} }} }}")
}

/// Reads definitions with one field `n` of these keys.
fn read(keys: &str, levels: usize) -> Result<docdefs::Definitions, String> {
    let source = format!("type: object\nproperties:\n  n: {{ {keys} }}\n");
    let schema = SchemaLimits::default().with_depth(levels).expect("a depth");
    crate::testing::on_a_deep_document_stack(move || {
        docdefs::parse_definitions_with(&source, &yaml::Limits::default(), &schema)
            .map_err(|error| error.to_string())
    })
}

/// The catalog of definitions with one field `n` of these keys, which nest
/// exactly `levels` levels.
fn catalog_of(levels: usize, keys: &str) -> Catalog {
    let refused = read(keys, levels - 1).expect_err("one level less");
    let deeper = format!("schema nests deeper than {} levels", levels - 1);
    assert!(refused.contains(&deeper), "{refused}");
    let defs = read(keys, levels).expect("the levels it has");
    std::thread::scope(|scope| {
        std::thread::Builder::new()
            .stack_size(SMALL_STACK)
            .spawn_scoped(scope, || Catalog::from_definitions(&defs))
            .expect("spawn")
            .join()
            .expect("no panic")
    })
}

/// `n` `count` times, joined with `.`.
fn path(count: usize) -> String {
    vec!["n"; count].join(".")
}

#[test]
fn objects_in_objects_flatten_at_64_levels() {
    // 54 objects, 9 lists and a string: the document is as deep as one can be.
    let catalog = catalog_of(64, &objects(53, &innermost(9)));
    assert!(catalog.scalar(&format!("{}.code", path(54))).is_some());
    assert!(catalog.is_array(&path(55)));
    assert!(matches!(
        catalog.array_element(&path(55)),
        Some(ArrayElement::Undeclared)
    ));
}

#[test]
fn objects_in_a_row_flatten_at_64_levels() {
    // A list, 54 objects, 8 lists and a string: as deep as one can be too.
    let row = objects(53, &innermost(8));
    let catalog = catalog_of(64, &format!("type: array, items: {{ {row} }}"));
    let code = format!("{}.code", path(53));
    assert!(catalog.array_field("n", &code).is_some());
    assert!(catalog.row_array("n", &path(54)));
    assert!(catalog.is_array(&path(55)));
}

#[test]
fn lists_in_rows_flatten_at_64_levels() {
    // 31 lists of objects, each in a row of the one before, a list and a string.
    let open = "type: array, items: { type: object, properties: { n: { ".repeat(30);
    let last = format!("type: array, items: {{ {} }}", innermost(1));
    let catalog = catalog_of(64, &format!("{open}{last}{}", " } } }".repeat(30)));
    assert!(catalog.array_field(&path(31), "code").is_some());
    assert!(catalog.row_array(&path(31), "n"));
    assert!(matches!(
        catalog.array_element(&path(32)),
        Some(ArrayElement::Scalar(_))
    ));
}

#[test]
fn a_document_nests_59_objects_at_most() {
    // A level of `properties` takes two of the 120 levels of the document.
    let catalog = catalog_of(59, &objects(58, "type: string"));
    assert!(catalog.scalar(&path(59)).is_some());

    let row = objects(58, "type: string");
    let catalog = catalog_of(60, &format!("type: array, items: {{ {row} }}"));
    assert!(catalog.array_field("n", &path(58)).is_some());

    for refused in [
        read(&objects(59, "type: string"), 64),
        read(
            &format!("type: array, items: {{ {} }}", objects(59, "type: string")),
            64,
        ),
    ] {
        let refused = refused.expect_err("deeper than a document can be");
        assert!(
            refused.contains("the document nests deeper than 120 levels"),
            "{refused}"
        );
    }
}
