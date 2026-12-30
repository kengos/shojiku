//! The four types whose `Deserialize` runs a `*Repr` and THEN validates.
//!
//! The plan called these "forwarded" and expected the schema to equal the
//! Repr's. The first gate run falsified it: `BasisRepr` is `number | string`
//! while `flexBasis` accepts `0` and `"content"` and nothing else, so an
//! equality assertion would have PINNED a too-wide schema. A too-wide
//! catalog is the failure mode this artifact exists to prevent — it teaches
//! an agent to emit input the engine rejects — so each is pinned the same
//! two-clause way as the rest: every declared form parses, and a form the
//! schema excludes does not.

use super::{parses, pin, schema_admits_string, schema_narrower, schema_of, strings_agree};
use crate::edges::EdgeMapRepr;
use crate::schema::{PageLength, SpacingLength};
use crate::{EdgeSpec, FlexBasis, GridTrack, Length, PageSize, Style};
use serde_json::json;

#[test]
fn length_takes_a_number_or_a_unit_suffixed_string() {
    pin::<Length>(
        &[
            "10", "\"10mm\"", "\"5%\"", "\"2em\"", "\"1rem\"", "\"3pt\"", "\"1in\"", "\"2cm\"",
        ],
        // A bare numeric STRING has no unit and is refused — which is the
        // whole reason the schema carries a pattern rather than `"string"`.
        &["\"10\"", "\"10px\"", "\"abc\""],
    );
}

/// The string arm's pattern against the parser, both ways. `abc10mm`,
/// `10 10mm` and `x5%` all END in a unit, which is what an unanchored
/// pattern admitted; `inf`/`nan` parse as numbers and are then refused as
/// non-finite; `1e2em`/`1eem` sit where the exponent's `e` meets the unit's;
/// a leading byte-order mark is matched by a JavaScript `\s` but kept by
/// `trim`; and Arabic-Indic digits are matched by a Python `\d`. Those last
/// two are refused here by the regex-lite classes whatever the spelling (they
/// are ASCII): what keeps the spelling portable is
/// [`patterns_use_only_portable_classes`]. An overflowing exponent (`"1e400mm"`) is left out on purpose: the pattern
/// states a shape, and that is a value bound.
#[test]
fn length_pattern_agrees_with_the_parser() {
    strings_agree::<Length>(&[
        "10mm",
        "+.5mm",
        "-3pt",
        "5.em",
        "1e2pt",
        "1e2em",
        "2.5E-1in",
        " 5 mm ",
        "50%",
        "1rem",
        "abc10mm",
        "10 10mm",
        "x5%",
        "10",
        "10PT",
        "1fr",
        "infpt",
        "nanmm",
        "- 3pt",
        "1eem",
        "\u{feff}10mm",
        "\u{661}\u{660}mm",
    ]);
    // `trim` drops a no-break space; the pattern's ASCII class does not offer
    // one. Narrower, the direction that never teaches a rejected input.
    schema_narrower::<Length>(&["\u{a0}10mm"]);
}

/// Each length type lists its units, and they are the ones its pattern and the
/// parser take: a tool offers these and no other. A `SpacingLength` is read
/// through `letterSpacing`, the one key of that type, and a `PageLength`
/// through the width of a custom page size.
#[test]
fn a_length_type_lists_the_units_it_takes() {
    const ALL: [&str; 7] = ["pt", "mm", "cm", "in", "em", "rem", "%"];
    let lists = |schema: &serde_json::Value, listed: &[&str], parsed: fn(&str) -> bool| {
        assert_eq!(schema["x-shojiku-units"], json!(listed));
        for unit in ALL.into_iter().chain(["px", "fr", ""]) {
            let text = format!("1{unit}");
            let taken = listed.contains(&unit);
            assert_eq!(schema_admits_string(schema, &text), taken, "`{text}`");
            assert_eq!(parsed(&text), taken, "`{text}`");
        }
    };
    lists(&schema_of::<Length>(), &ALL, |text| {
        parses::<Length>(&format!("\"{text}\""))
    });
    lists(&schema_of::<SpacingLength>(), &ALL[..6], |text| {
        parses::<Style>(&format!("{{ letterSpacing: \"{text}\" }}"))
    });
    lists(&schema_of::<PageLength>(), &ALL[..4], |text| {
        parses::<PageSize>(&format!("{{ w: \"{text}\", h: 100 }}"))
    });
}

/// `letterSpacing` takes every length but a percentage. `SpacingLength` is a
/// type of the schema only, so it is held to the parser through the key.
#[test]
fn letter_spacing_takes_any_length_but_a_percentage() {
    let schema = schema_of::<SpacingLength>();
    for (text, taken) in [
        ("1pt", true),
        ("-3mm", true),
        ("0.5cm", true),
        ("1in", true),
        ("2em", true),
        (" 1.5 rem ", true),
        ("5%", false),
        ("-5 %", false),
        ("5em%", false),
        ("5", false),
        ("5px", false),
    ] {
        assert_eq!(schema_admits_string(&schema, text), taken, "`{text}`");
        let style = format!("{{ letterSpacing: \"{text}\" }}");
        assert_eq!(parses::<Style>(&style), taken, "{style}");
    }
    assert_eq!(schema["oneOf"][0], json!({ "type": "number" }));
    assert!(parses::<Style>("{ letterSpacing: -2 }"));
    let mut generator = super::generator();
    let style = <Style as schemars::JsonSchema>::json_schema(&mut generator).to_value();
    // Not a choice with `null`: the parser refuses it, unlike at other keys.
    let key = &style["properties"]["letterSpacing"];
    assert_eq!(key["$ref"], json!("#/$defs/SpacingLength"));
    assert_eq!(key.get("anyOf"), None);
    assert_eq!(style.get("required"), None, "the key may be left out");
    assert!(!parses::<Style>("{ letterSpacing: null }"));
}

/// The extreme case, and the one that falsified the forwarding premise:
/// two accepted values behind a Repr that admits every number and string.
#[test]
fn flex_basis_takes_content_or_zero_and_nothing_else() {
    pin::<FlexBasis>(&["content", "0"], &["1", "\"50%\"", "auto"]);
    assert_eq!(
        schema_of::<FlexBasis>()["enum"],
        serde_json::json!(["content", 0])
    );
}

#[test]
fn page_size_takes_one_of_eight_names_or_a_custom_pair() {
    pin::<PageSize>(
        &[
            "A3",
            "A4",
            "A5",
            "B4",
            "B5",
            "Letter",
            "Legal",
            "Tabloid",
            "{ w: 100, h: 200 }",
        ],
        // Not a name, and a custom side that is not ABSOLUTE.
        &[
            "A6",
            "letter",
            "{ w: \"50%\", h: 200 }",
            "{ w: 100, h: \"2em\" }",
        ],
    );
    let custom = &schema_of::<PageSize>()["oneOf"][1]["properties"];
    let absolute = json!({ "$ref": "#/$defs/PageLength" });
    assert_eq!(custom["w"], absolute);
    assert_eq!(custom["h"], absolute);
    assert_eq!(
        schema_of::<PageLength>()["oneOf"][0],
        json!({ "type": "number" })
    );
    let names = schema_of::<PageSize>()["oneOf"][0]["enum"]
        .as_array()
        .expect("the name arm is a closed enum")
        .len();
    assert_eq!(names, 8, "the catalog must list every accepted page name");
}

#[test]
fn grid_track_takes_a_number_auto_an_fr_weight_or_a_length() {
    pin::<GridTrack>(
        &["100", "auto", "\"1fr\"", "\"30%\"", "\"20mm\""],
        &["\"1x\"", "\"fill\""],
    );
    // The length is a reference, so the two cannot come apart, and the
    // other two arms are the ones a length never matches.
    let arms = schema_of::<GridTrack>()["oneOf"].clone();
    assert_eq!(arms[0], json!({ "$ref": "#/$defs/Length" }));
    assert_eq!(arms[1], json!({ "const": "auto" }));
    assert_eq!(arms.as_array().map(Vec::len), Some(3));
}

/// The spelling the length and track patterns must keep so every regex
/// dialect reads them alike: no `\d` (non-ASCII digits in Python and .NET),
/// no `\s` (U+FEFF in JavaScript) and no unescaped `-` in a class (a syntax
/// error under JavaScript's `v` flag).
#[test]
fn patterns_use_only_portable_classes() {
    let schemas = [
        schema_of::<Length>(),
        schema_of::<SpacingLength>(),
        schema_of::<PageLength>(),
        schema_of::<GridTrack>(),
    ];
    let patterns: Vec<String> = schemas
        .iter()
        .flat_map(|schema| schema["oneOf"].as_array().expect("a oneOf").clone())
        .filter_map(|arm| arm["pattern"].as_str().map(str::to_owned))
        .collect();
    assert_eq!(patterns.len(), 4, "one arm per length type plus the fr arm");
    for pattern in &patterns {
        for banned in [r"\d", r"\s", "[+-", "+-]"] {
            assert!(!pattern.contains(banned), "`{pattern}` spells `{banned}`");
        }
    }
}

/// Both string patterns of a track, against the parser: the `fr` weight
/// (its non-finite and negative refusals included) and the length arm.
#[test]
fn grid_track_patterns_agree_with_the_parser() {
    strings_agree::<GridTrack>(&[
        "1fr", " 2.5 fr", "+1fr", ".5fr", "auto", "20mm", "30%", "-1fr", "abc1fr", "1 1fr", "1x",
        "fr", "inffr", "nanfr", "infFR",
    ]);
    // Deliberately narrower: a padded `" auto "` (the canonical spelling is
    // the bare keyword) and `"-0fr"` (a negative zero the weight check lets
    // through).
    schema_narrower::<GridTrack>(&[" auto ", "-0fr"]);
}

/// `EdgeSpec` is the one arm that really is delegated: `visit_map` parses
/// through [`EdgeMapRepr`] with no extra validation, so the schema must
/// `$ref` it — a reference, not a copy, which is what makes that arm unable
/// to drift.
#[test]
fn edge_spec_map_arm_refs_its_deserialize_repr() {
    let schema = schema_of::<EdgeSpec>();
    let arms = schema["oneOf"].as_array().expect("EdgeSpec is a oneOf");
    assert_eq!(arms.len(), 2, "a number arm and a map arm");
    assert_eq!(arms[0], json!({ "$ref": "#/$defs/Points" }));
    let reference = arms[1]["$ref"].as_str().expect("the map arm is a $ref");
    assert!(
        reference.ends_with("/EdgeMapRepr"),
        "the map arm must reference EdgeMapRepr, got `{reference}`"
    );
    // The reference resolves: the Repr is a real, generatable shape.
    assert!(schema_of::<EdgeMapRepr>()["properties"]["top"].is_object());

    pin::<EdgeSpec>(
        &["4", "{ top: 4, left: auto }"],
        // The visitor refuses strings by name; the schema offers none.
        &["\"4mm\"", "[1, 2, 3, 4]"],
    );
}
