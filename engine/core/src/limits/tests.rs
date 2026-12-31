//! The table of the input limits: its rows as literal numbers, what `set`
//! accepts, that every field and every limit of the reader has exactly one
//! row, and that each of the three doors reads under its own.

use super::*;
use crate::{
    CoreError, Limit, OutOfRange, parse_definitions, parse_definitions_with, parse_params,
    parse_params_with, parse_template, parse_template_with,
};

/// Every limit in effect. [`InputLimits`] is taken apart without `..`, so a
/// field added to it does not compile here until it is listed. The reader's
/// own two types are read through their getters, and
/// [`every_limit_of_the_reader_is_listed`] holds those to all it has.
fn fields(limits: &InputLimits) -> [u64; 12] {
    let InputLimits {
        template_bytes,
        definitions_bytes,
        params_bytes,
        document,
        schema,
    } = *limits;
    [
        template_bytes,
        definitions_bytes,
        params_bytes,
        document.input_bytes(),
        document.depth(),
        document.nodes(),
        document.alias_events(),
        schema.depth(),
        schema.nodes(),
        schema.enum_values(),
        schema.display_formats(),
        schema.key_path(),
    ]
    .map(|value| value as u64)
}

#[test]
fn the_table_is_these_rows_with_these_numbers() {
    let defaults = InputLimits::default();
    let rows: Vec<(&str, u64, u64)> = InputLimits::SPECS
        .iter()
        .map(|spec| (spec.key, spec.value(&defaults), spec.most))
        .collect();
    assert_eq!(
        rows,
        [
            ("maxTemplateBytes", 16_777_216, 4_294_967_295),
            ("maxDefinitionsBytes", 16_777_216, 4_294_967_295),
            ("maxParamsBytes", 16_777_216, 4_294_967_295),
            ("maxInputDepth", 120, 120),
            ("maxInputNodes", 4_000_000, 4_294_967_295),
            ("maxInputAliasEvents", 100_000, 4_294_967_295),
            ("maxSchemaDepth", 16, 16),
            ("maxSchemaNodes", 4_096, 4_294_967_295),
            ("maxSchemaEnumValues", 256, 4_294_967_295),
            ("maxSchemaDisplayFormats", 256, 4_294_967_295),
            ("maxSchemaKeyPathChars", 1_000, 4_294_967_295),
        ]
    );
    assert!(
        InputLimits::SPECS
            .iter()
            .all(|spec| spec.doc.ends_with('.'))
    );
}

#[test]
fn every_limit_of_the_reader_is_listed() {
    let text = format!("{:?}{:?}", yaml::Limits::default(), SchemaLimits::default());
    // `Debug` names every field: four of a document, five of a schema.
    assert_eq!(text.matches(": ").count(), 9, "{text}");
}

#[test]
fn every_row_sets_one_limit_alone() {
    let defaults = fields(&InputLimits::default());
    let mut written = [0; 12];
    for spec in InputLimits::SPECS {
        let mut limits = InputLimits::default();
        assert_eq!(limits.set(spec.key, 7), Set::Done, "{}", spec.key);
        assert_eq!(spec.value(&limits), 7, "{}", spec.key);
        let after = fields(&limits);
        let changed: Vec<usize> = (0..12).filter(|&i| after[i] != defaults[i]).collect();
        assert_eq!(changed.len(), 1, "{} wrote {changed:?}", spec.key);
        assert_eq!(after[changed[0]], 7, "{}", spec.key);
        written[changed[0]] += 1;
    }
    // The size limit all three documents would share is the one with no row.
    assert_eq!(written, [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
}

#[test]
fn set_accepts_one_to_the_most_and_nothing_else() {
    for spec in InputLimits::SPECS {
        // A `usize` holds no more on a 32-bit target.
        assert!(spec.most <= 4_294_967_295, "{}", spec.key);
        for value in [1, spec.most - 1, spec.most] {
            let mut limits = InputLimits::default();
            assert_eq!(limits.set(spec.key, value), Set::Done, "{}", spec.key);
            assert_eq!(spec.value(&limits), value, "{}", spec.key);
        }
        for given in [0, spec.most + 1, u64::MAX] {
            let mut limits = InputLimits::default();
            let refused = Set::OutOfRange(OutOfRange {
                key: spec.key,
                given,
                most: spec.most,
            });
            assert_eq!(limits.set(spec.key, given), refused);
            assert_eq!(limits, InputLimits::default(), "{}", spec.key);
        }
    }
}

#[test]
fn a_key_of_another_table_is_not_set() {
    let mut limits = InputLimits::default();
    for key in ["maxPages", "maxtemplatebytes", ""] {
        assert_eq!(Table::set(&mut limits, key, 1), Set::NotMine, "{key:?}");
        assert!(!<InputLimits as Table>::has(key), "{key:?}");
    }
    assert_eq!(limits, InputLimits::default());
    assert_eq!(Table::set(&mut limits, "maxParamsBytes", 1), Set::Done);
    assert!(<InputLimits as Table>::has("maxParamsBytes"));
}

const TEMPLATE: &str = "page: {}\nsections: { body: { type: flow, items: [] } }\n";
const DEFINITIONS: &str = "type: object\nproperties: { code: { type: string } }\n";
const PARAMS: &str = "{ \"code\": \"A-1\" }";

/// Whether each document is read under `limits`; a refusal as what it names,
/// the limit's value and the size given.
fn read(limits: &InputLimits) -> [Option<(&'static str, usize, Option<usize>)>; 3] {
    fn refusal<T>(result: Result<T, CoreError>) -> Option<(&'static str, usize, Option<usize>)> {
        match result {
            Ok(_) => None,
            Err(CoreError::OverLimit {
                what,
                limit: Limit::InputBytes,
                most,
                given,
                ..
            }) => Some((what, most, given)),
            Err(other) => panic!("{other:?}"),
        }
    }
    [
        refusal(parse_template_with(TEMPLATE, limits)),
        refusal(parse_definitions_with(DEFINITIONS, limits)),
        refusal(parse_params_with(PARAMS, limits)),
    ]
}

#[test]
fn each_document_is_held_to_its_own_size() {
    let documents = [
        (Input::Template, "template", "maxTemplateBytes", TEMPLATE),
        (
            Input::Definitions,
            "definitions",
            "maxDefinitionsBytes",
            DEFINITIONS,
        ),
        (Input::Params, "params", "maxParamsBytes", PARAMS),
    ];
    for (at, (input, what, key, text)) in documents.into_iter().enumerate() {
        assert_eq!(input.what(), what);
        let len = text.len();
        let mut limits = InputLimits::default();
        assert_eq!(limits.bytes(input), 16_777_216);
        assert_eq!(limits.set(key, len as u64), Set::Done);
        assert_eq!(limits.bytes(input), len);
        assert_eq!(read(&limits), [None; 3], "{key}");

        assert_eq!(limits.set(key, len as u64 - 1), Set::Done);
        let mut expected = [None; 3];
        expected[at] = Some((what, len - 1, Some(len)));
        assert_eq!(read(&limits), expected, "{key}");
    }
}

#[test]
fn the_functions_without_limits_read_under_the_default() {
    assert_eq!(read(&InputLimits::default()), [None; 3]);
    let over = " ".repeat(16_777_217);
    for (key, plain, with) in [
        (
            "maxTemplateBytes",
            parse_template(&over).map(|_| ()),
            parse_template_with(&over, &InputLimits::default()).map(|_| ()),
        ),
        (
            "maxDefinitionsBytes",
            parse_definitions(&over).map(|_| ()),
            parse_definitions_with(&over, &InputLimits::default()).map(|_| ()),
        ),
        (
            "maxParamsBytes",
            parse_params(&over).map(|_| ()),
            parse_params_with(&over, &InputLimits::default()).map(|_| ()),
        ),
    ] {
        let plain = plain.expect_err("one byte over").to_string();
        let end = format!("16777217 bytes, over the 16777216-byte input cap (`{key}`)");
        assert!(plain.ends_with(&end), "{plain}");
        assert_eq!(plain, with.expect_err("one byte over").to_string());
    }
}

#[test]
fn a_retired_form_is_named_under_any_limits() {
    let mut limits = InputLimits::default();
    assert_eq!(limits.set("maxSchemaNodes", 1), Set::Done);
    let refused = parse_definitions_with("groups: []\n", &limits).expect_err("retired");
    assert!(
        refused.to_string().contains("the retired v1 form"),
        "{refused}"
    );
}

#[test]
fn definitions_are_read_under_the_schema_limits_set() {
    let two = "type: object\nproperties: { n: { type: integer, enum: [1, 2] } }\n";
    let mut limits = InputLimits::default();
    assert_eq!(limits.set("maxSchemaEnumValues", 2), Set::Done);
    assert!(parse_definitions_with(two, &limits).is_ok());
    assert_eq!(limits.set("maxSchemaEnumValues", 1), Set::Done);
    let refused = parse_definitions_with(two, &limits).expect_err("one value over");
    let CoreError::OverLimit { limit, most, .. } = refused else { panic!("{refused:?}") };
    assert_eq!((limit, most), (Limit::EnumValues, 1));
}
