//! `maxSchemaDepth` through the same calls: at its default, one higher and at
//! its largest value, three shapes of definitions of 64 levels with params that
//! go as deep, where the templates of two of them bind a key inside the
//! objects, and the most objects one document can nest.

use super::*;

/// Runs `test` on the stack a deep document needs in a debug build.
fn on_a_deep_document_stack(test: impl FnOnce() + Send + 'static) {
    std::thread::Builder::new()
        .stack_size(shojiku_core::yaml::DEEP_DOCUMENT_STACK)
        .spawn(test)
        .expect("spawn")
        .join()
        .expect("no panic");
}

/// `open` and `close` `count` times around `inside`.
fn around(count: usize, open: &str, inside: &str, close: &str) -> String {
    format!("{}{inside}{}", open.repeat(count), close.repeat(count))
}

/// The first 200 characters of `path`, which is longer, as an error has it.
fn cut(path: &str) -> String {
    format!("{}…", &path[..200])
}

/// Definitions of `levels` levels: lists, each in the one before, and a string.
fn lists(levels: usize) -> String {
    let open = "type: array, items: { ";
    field(&around(levels - 1, open, "type: string", " }"))
}

#[test]
fn definitions_nested_exactly_as_deep_as_the_limit_are_read() {
    on_a_deep_document_stack(|| {
        for (value, detail) in [
            (3, "schema nests deeper than 3 levels"),
            (16, "schema nests deeper than 16 levels"),
            (17, "schema nests deeper than 17 levels"),
        ] {
            let path = format!("properties.n{}", ".items".repeat(value as usize));
            assert_schema_limit(
                "maxSchemaDepth",
                u64::from(value),
                &lists(value as usize),
                &lists(value as usize + 1),
                &of_definitions(&path, detail, ("maxSchemaDepth", value)),
            );
        }
        // The default is 16.
        assert_read(with_definitions(&lists(16)), &Limits::default());
        assert!(render(with_definitions(&lists(17)), &Limits::default()).is_err());
    });
}

#[test]
fn a_depth_at_its_largest_value_names_no_setting() {
    on_a_deep_document_stack(|| {
        let limits = limit("maxSchemaDepth", 64);
        assert_read(with_definitions(&lists(64)), &limits);
        let path = cut(&format!("properties.n{}", ".items".repeat(64)));
        assert_refused(
            with_definitions(&lists(65)),
            &limits,
            &Refused {
                what: "definitions",
                path: Some(&path),
                place: None,
                detail: "schema nests deeper than 64 levels",
                setting: None,
            },
        );
    });
}

/// One shape of definitions of 64 levels, with a template and params for it.
struct Deepest {
    definitions: String,
    template: String,
    /// The params with this text as their deepest value.
    params: fn(&str) -> String,
    /// The deepest value, as a diagnostic names it.
    deepest_key: String,
}

/// The keys of an object with a string `code` and a list `n`, which holds
/// lists `depth` deep and then strings.
fn innermost(depth: usize) -> String {
    let lists = around(depth, "type: array, items: { ", "type: string", " }");
    format!("type: object, properties: {{ code: {{ type: string }}, n: {{ {lists} }} }}")
}

/// A value of [`innermost`].
fn innermost_value(depth: usize, deepest: &str) -> String {
    let lists = around(depth, "[", deepest, "]");
    format!("{{ \"code\": \"A-1\", \"n\": {lists} }}")
}

const OBJECT: &str = "type: object, properties: { n: { ";

fn template(item: &str) -> String {
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 500, h: 700 }}\n    items:\n      - {{ {item} }}\n"
    )
}

/// 54 objects, each in the one before, 9 lists and a string.
fn objects() -> Deepest {
    let key = "n.".repeat(54);
    Deepest {
        definitions: field(&around(53, OBJECT, &innermost(9), " } }")),
        template: template(&format!("type: text, data: {{ key: {key}code }}")),
        params: |deepest| around(54, "{ \"n\": ", &innermost_value(9, deepest), " }"),
        deepest_key: format!("{key}n{}", "[0]".repeat(9)),
    }
}

/// A list, whose row has 54 objects, each in the one before, 8 lists and a
/// string.
fn objects_in_a_row() -> Deepest {
    let row = around(53, OBJECT, &innermost(8), " } }");
    let key = "n.".repeat(53);
    Deepest {
        definitions: field(&format!("type: array, items: {{ {row} }}")),
        template: template(&format!(
            "type: table, data: {{ key: n }}, \
             columns: [{{ data: {{ key: {key}code }}, width: 100 }}]"
        )),
        params: |deepest| {
            let row = around(53, "{ \"n\": ", &innermost_value(8, deepest), " }");
            format!("{{ \"n\": [{row}] }}")
        },
        deepest_key: format!("n[0].{key}n{}", "[0]".repeat(8)),
    }
}

/// 31 lists of objects, each in a row of the one before, a list and a string.
fn lists_in_rows() -> Deepest {
    let open = format!("type: array, items: {{ {OBJECT}");
    let last = format!("type: array, items: {{ {} }}", innermost(1));
    Deepest {
        definitions: field(&around(30, &open, &last, " } } }")),
        template: SIMPLE.to_string(),
        params: |deepest| {
            let last = format!("[{}]", innermost_value(1, deepest));
            format!("{{ \"n\": {} }}", around(30, "[{ \"n\": ", &last, " }]"))
        },
        deepest_key: format!("{}n[0]", "n[0].".repeat(31)),
    }
}

/// Where a template binds a key inside the objects, it finds it in the
/// definitions, or there would be a diagnostic. The params are compared with
/// the definitions down to the last level, which the diagnostic names.
#[test]
fn definitions_of_64_levels_are_laid_out_and_checked() {
    on_a_deep_document_stack(|| {
        for deepest in [objects(), objects_in_a_row(), lists_in_rows()] {
            let right = (deepest.params)("\"x\"");
            let documents = Documents {
                definitions: Some(&deepest.definitions),
                template: &deepest.template,
                params: &right,
            };
            let limits = limit("maxSchemaDepth", 64);
            assert_read(documents, &limits);
            assert!(render(documents, &limit("maxSchemaDepth", 63)).is_err());
            assert!(render(documents, &Limits::default()).is_err());

            let wrong = (deepest.params)("1");
            let found = validated(
                Documents {
                    params: &wrong,
                    ..documents
                },
                &limits,
            );
            let key = &deepest.deepest_key;
            assert_eq!(
                found,
                json!([{
                    "severity": "warning",
                    "code": "params_type_mismatch",
                    "category": "data",
                    "message": format!("`{key}` expects string, got number"),
                    "args": { "key": key, "expected": "string", "actual": "number" },
                }])
            );
        }
    });
}

/// `maxInputDepth` ends objects in objects before `maxSchemaDepth` can: a level
/// of `properties` takes two levels of the file.
#[test]
fn objects_in_objects_nest_59_levels_at_the_largest_depth() {
    on_a_deep_document_stack(|| {
        let objects = |levels: usize| field(&around(levels - 1, OBJECT, "type: string", " } }"));
        let limits = limit("maxSchemaDepth", 64);
        assert_read(with_definitions(&objects(59)), &limits);
        let path = cut(&"properties.n.".repeat(60));
        assert_refused(
            with_definitions(&objects(60)),
            &limits,
            &Refused {
                what: "definitions",
                path: Some(&path),
                place: Some((3, 1953)),
                detail: "the document nests deeper than 120 levels",
                setting: None,
            },
        );
    });
}
