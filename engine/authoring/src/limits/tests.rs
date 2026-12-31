//! A host's `(key, value)` pairs: which make a `Limits`, the refusal of each
//! kind and their order, the JSON values that are not whole numbers, and the
//! list of limits as literal numbers.

use super::*;
use serde_json::json;
use shojiku_core::{Input, OutOfRange};
use shojiku_diagnostics::Echo;
use std::collections::BTreeSet;

fn echo(key: &str) -> Echo {
    Echo::inline(key)
}

fn out_of_range(key: &'static str, given: u64, most: u64) -> LimitError {
    LimitError::OutOfRange(OutOfRange { key, given, most })
}

fn json_pairs(pairs: &[(&str, Value)]) -> Vec<(String, Value)> {
    pairs
        .iter()
        .map(|(key, value)| ((*key).to_string(), value.clone()))
        .collect()
}

#[test]
fn the_list_of_limits_is_this_table() {
    let rows: Vec<(&str, u64, u64)> = Limits::specs()
        .map(|row| (row.key, row.default, row.most))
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
            ("maxSchemaDepth", 16, 64),
            ("maxSchemaNodes", 4_096, 4_294_967_295),
            ("maxSchemaEnumValues", 256, 4_294_967_295),
            ("maxSchemaDisplayFormats", 256, 4_294_967_295),
            ("maxSchemaKeyPathChars", 1_000, 4_294_967_295),
            ("maxPages", 500, 4_294_967_294),
            ("maxListEntries", 1_000, 4_294_967_295),
            ("maxImageBytes", 8_388_608, 2_147_483_647),
            ("maxImagePixels", 40_000_000, 178_956_970),
            ("maxSvgNodes", 10_000, 4_294_967_295),
            ("maxCellImages", 1_000, 1_000_000),
            ("maxPreviewPixels", 64_000_000, 536_870_911),
        ]
    );
    assert!(Limits::specs().all(|row| row.doc.ends_with('.')));
}

#[test]
fn the_engines_table_has_the_listed_keys_and_no_other() {
    for row in Limits::specs() {
        assert!(Limits::has(row.key), "{}", row.key);
    }
    for key in ["", "maxpreviewpixels", "maxPreviewPixels ", "maxPagez"] {
        assert!(!Limits::has(key), "{key:?}");
    }
}

#[test]
fn no_key_is_listed_twice() {
    let keys: Vec<&str> = Limits::specs().map(|row| row.key).collect();
    let distinct: BTreeSet<&str> = keys.iter().copied().collect();
    assert_eq!(distinct.len(), keys.len(), "{keys:?}");
}

#[test]
fn every_owner_is_listed_and_every_listed_limit_can_be_set() {
    // Taken apart without `..`: a crate bundled into `Limits` does not
    // compile here until its table is counted.
    let Limits {
        input: _,
        layout: _,
        image: _,
        png: _,
    } = Limits::default();
    let owned = InputLimits::SPECS.len()
        + LayoutLimits::SPECS.len()
        + ImageLimits::SPECS.len()
        + PngLimits::SPECS.len();
    assert_eq!(Limits::specs().count(), owned);

    for row in Limits::specs() {
        assert_eq!(
            Limits::from_pairs([(row.key, row.default)]),
            Ok(Limits::default()),
            "{}",
            row.key
        );
        let lowered = Limits::from_pairs([(row.key, 1)]).expect(row.key);
        assert_ne!(lowered, Limits::default(), "{}", row.key);
        assert!(
            Limits::from_pairs([(row.key, row.most)]).is_ok(),
            "{}",
            row.key
        );
        assert_eq!(
            Limits::from_pairs([(row.key, 0)]),
            Err(vec![out_of_range(row.key, 0, row.most)])
        );
    }
}

#[test]
fn no_pairs_are_the_defaults() {
    assert_eq!(Limits::from_pairs([]), Ok(Limits::default()));
    assert_eq!(Limits::from_json_pairs(&[]), Ok(Limits::default()));
    assert_eq!(Limits::default().png.max_pixels(), 64_000_000);
}

#[test]
fn a_value_in_range_is_in_effect() {
    let limits = Limits::from_pairs([("maxPreviewPixels", 123)]).expect("limits");
    assert_eq!(limits.png.max_pixels(), 123);
    let most = Limits::from_pairs([("maxPreviewPixels", 536_870_911)]).expect("limits");
    assert_eq!(most.png.max_pixels(), 536_870_911);
}

#[test]
fn each_key_reaches_its_owner_and_leaves_the_others() {
    let limits = Limits::from_pairs([
        ("maxPages", 1),
        ("maxListEntries", 2),
        ("maxImageBytes", 3),
        ("maxImagePixels", 4),
        ("maxSvgNodes", 5),
        ("maxCellImages", 6),
        ("maxPreviewPixels", 7),
        ("maxTemplateBytes", 8),
        ("maxDefinitionsBytes", 9),
        ("maxParamsBytes", 10),
    ])
    .expect("limits");
    let Limits {
        input,
        layout,
        image,
        png,
    } = limits;
    assert_eq!(input.bytes(Input::Template), 8);
    assert_eq!(input.bytes(Input::Definitions), 9);
    assert_eq!(input.bytes(Input::Params), 10);
    assert_eq!((layout.max_pages(), layout.max_list_entries()), (1, 2));
    assert_eq!((image.max_bytes(), image.max_pixels()), (3, 4));
    assert_eq!((image.max_svg_nodes(), image.max_cell_images()), (5, 6));
    assert_eq!(png.max_pixels(), 7);
}

#[test]
fn an_unknown_key_is_refused_by_name() {
    assert_eq!(
        Limits::from_pairs([("maxPagez", 10)]),
        Err(vec![LimitError::UnknownKey {
            key: echo("maxPagez")
        }])
    );
    // Keys are matched whole and by case.
    for key in [
        "",
        "maxpreviewpixels",
        "maxPreviewPixels ",
        "max_preview_pixels",
    ] {
        assert_eq!(
            Limits::from_pairs([(key, 10)]),
            Err(vec![LimitError::UnknownKey { key: echo(key) }]),
            "{key:?}"
        );
    }
}

#[test]
fn zero_and_one_past_the_most_are_out_of_range() {
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 0)]),
        Err(vec![out_of_range("maxPreviewPixels", 0, 536_870_911)])
    );
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 536_870_912)]),
        Err(vec![out_of_range(
            "maxPreviewPixels",
            536_870_912,
            536_870_911
        )])
    );
}

#[test]
fn a_key_given_twice_is_refused_once_at_the_second() {
    let duplicate = LimitError::Duplicate {
        key: echo("maxPreviewPixels"),
    };
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 1), ("maxPreviewPixels", 2)]),
        Err(vec![duplicate.clone()])
    );
    // The same value twice is still twice, and so is a third time.
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 5); 3]),
        Err(vec![duplicate.clone(), duplicate.clone()])
    );
    // The repeat is reported as a repeat whatever its value is, and the
    // first is still judged on its own.
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 0), ("maxPreviewPixels", 0)]),
        Err(vec![
            out_of_range("maxPreviewPixels", 0, 536_870_911),
            duplicate
        ])
    );
    // An unknown key repeated is unknown once, then a repeat.
    assert_eq!(
        Limits::from_pairs([("maxPagez", 1), ("maxPagez", 1)]),
        Err(vec![
            LimitError::UnknownKey {
                key: echo("maxPagez")
            },
            LimitError::Duplicate {
                key: echo("maxPagez")
            }
        ])
    );
}

#[test]
fn every_refusal_comes_back_in_the_order_given() {
    assert_eq!(
        Limits::from_pairs([("maxPagez", 10), ("maxPreviewPixels", 0)]),
        Err(vec![
            LimitError::UnknownKey {
                key: echo("maxPagez")
            },
            out_of_range("maxPreviewPixels", 0, 536_870_911),
        ])
    );
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 0), ("maxPagez", 10)]),
        Err(vec![
            out_of_range("maxPreviewPixels", 0, 536_870_911),
            LimitError::UnknownKey {
                key: echo("maxPagez")
            },
        ])
    );
    // One refusal among good pairs still refuses the whole.
    assert_eq!(
        Limits::from_pairs([("maxPreviewPixels", 10), ("other", 1)]),
        Err(vec![LimitError::UnknownKey { key: echo("other") }])
    );
}

#[test]
fn json_whole_numbers_are_read_like_pairs() {
    let limits = Limits::from_json_pairs(&json_pairs(&[("maxPreviewPixels", json!(123))]));
    assert_eq!(limits, Limits::from_pairs([("maxPreviewPixels", 123)]));
    assert_eq!(limits.expect("limits").png.max_pixels(), 123);
    assert_eq!(
        Limits::from_json_pairs(&json_pairs(&[("maxPreviewPixels", json!(0))])),
        Err(vec![out_of_range("maxPreviewPixels", 0, 536_870_911)])
    );
    assert_eq!(
        Limits::from_json_pairs(&json_pairs(&[(
            "maxPreviewPixels",
            json!(18_446_744_073_709_551_615_u64)
        )])),
        Err(vec![out_of_range(
            "maxPreviewPixels",
            18_446_744_073_709_551_615,
            536_870_911
        )])
    );
}

#[test]
fn a_json_value_that_is_not_a_whole_number_is_refused() {
    let not_whole = [
        json!("10"),
        json!(1.5),
        json!(-1),
        json!(true),
        json!(null),
        json!([10]),
        json!({ "value": 10 }),
    ];
    for value in not_whole {
        assert_eq!(
            Limits::from_json_pairs(&json_pairs(&[("maxPreviewPixels", value.clone())])),
            Err(vec![LimitError::NotAnInteger {
                key: echo("maxPreviewPixels")
            }]),
            "{value}"
        );
    }
}

#[test]
fn a_json_number_that_is_not_written_as_an_integer_is_refused() {
    // Whole in value, and not a JSON integer: written with a fraction, with
    // an exponent, and one past `u64::MAX`.
    for text in ["1000.0", "1e3", "18446744073709551616"] {
        let value: Value = serde_json::from_str(text).expect(text);
        assert_eq!(
            Limits::from_json_pairs(&json_pairs(&[("maxPreviewPixels", value)])),
            Err(vec![LimitError::NotAnInteger {
                key: echo("maxPreviewPixels")
            }]),
            "{text}"
        );
    }
    // The same digits without the fraction are read.
    let value: Value = serde_json::from_str("1000").expect("1000");
    assert_eq!(
        Limits::from_json_pairs(&json_pairs(&[("maxPreviewPixels", value)])),
        Limits::from_pairs([("maxPreviewPixels", 1_000)])
    );
}

#[test]
fn an_unknown_json_key_is_unknown_whatever_its_value() {
    for value in [json!(10), json!("10"), json!(1.5)] {
        assert_eq!(
            Limits::from_json_pairs(&json_pairs(&[("maxPagez", value.clone())])),
            Err(vec![LimitError::UnknownKey {
                key: echo("maxPagez")
            }]),
            "{value}"
        );
    }
}

#[test]
fn json_pairs_keep_a_repeated_key_and_the_order() {
    let pairs = json_pairs(&[
        ("maxPreviewPixels", json!("many")),
        ("maxPagez", json!(1)),
        ("maxPreviewPixels", json!(2)),
    ]);
    assert_eq!(
        Limits::from_json_pairs(&pairs),
        Err(vec![
            LimitError::NotAnInteger {
                key: echo("maxPreviewPixels")
            },
            LimitError::UnknownKey {
                key: echo("maxPagez")
            },
            LimitError::Duplicate {
                key: echo("maxPreviewPixels")
            },
        ])
    );
}

#[test]
fn a_key_is_echoed_clipped_and_without_control_characters() {
    let long = "k".repeat(500);
    let hostile = "max\u{1b}[31mPages\n\u{202e}";
    let errors =
        Limits::from_pairs([(long.as_str(), 1), (hostile, 1), (hostile, 2)]).expect_err("refused");
    let keys: Vec<&str> = errors
        .iter()
        .map(|error| match error {
            LimitError::UnknownKey { key } | LimitError::Duplicate { key } => key.as_str(),
            other => panic!("{other:?}"),
        })
        .collect();
    let clipped = format!("{}…", "k".repeat(80));
    assert_eq!(keys, [clipped.as_str(), "max[31mPages", "max[31mPages"]);
    assert!(matches!(errors[2], LimitError::Duplicate { .. }));
}

#[test]
fn each_refusal_says_what_to_correct() {
    let texts: Vec<String> = [
        LimitError::UnknownKey {
            key: echo("maxPagez"),
        },
        LimitError::NotAnInteger {
            key: echo("maxPreviewPixels"),
        },
        LimitError::Duplicate {
            key: echo("maxPreviewPixels"),
        },
        out_of_range("maxPreviewPixels", 0, 536_870_911),
    ]
    .iter()
    .map(ToString::to_string)
    .collect();
    assert_eq!(
        texts,
        [
            "unknown limit `maxPagez`",
            "the limit `maxPreviewPixels` must be a whole number",
            "the limit `maxPreviewPixels` is given twice",
            "the limit `maxPreviewPixels` is 0; it must be from 1 to 536870911",
        ]
    );
}

#[test]
fn a_limit_is_a_flag_of_a_command_line_under_its_own_key() {
    let flags: Vec<String> = Limits::specs().map(|row| row.flag()).collect();
    assert_eq!(
        flags,
        [
            "max-template-bytes",
            "max-definitions-bytes",
            "max-params-bytes",
            "max-input-depth",
            "max-input-nodes",
            "max-input-alias-events",
            "max-schema-depth",
            "max-schema-nodes",
            "max-schema-enum-values",
            "max-schema-display-formats",
            "max-schema-key-path-chars",
            "max-pages",
            "max-list-entries",
            "max-image-bytes",
            "max-image-pixels",
            "max-svg-nodes",
            "max-cell-images",
            "max-preview-pixels",
        ]
    );
}

#[test]
fn the_help_of_a_flag_is_its_description_with_the_two_numbers() {
    let row = Limits::specs().find(|row| row.key == "maxPages");
    assert_eq!(
        row.expect("a limit").flag_help(),
        "The most pages one document may have. Default 500, at most 4294967294"
    );
}

#[test]
fn the_values_are_the_ones_in_effect_under_every_key() {
    let defaults: Vec<(&str, u64)> = Limits::specs().map(|row| (row.key, row.default)).collect();
    assert_eq!(Limits::default().values().collect::<Vec<_>>(), defaults);

    // One of each owner's.
    let set = [
        ("maxInputDepth", 9),
        ("maxPages", 8),
        ("maxSvgNodes", 7),
        ("maxPreviewPixels", 6),
    ];
    let limits = Limits::from_pairs(set).expect("in range");
    let changed: Vec<(&str, u64)> = limits
        .values()
        .filter(|value| !defaults.contains(value))
        .collect();
    assert_eq!(changed, set);
}
