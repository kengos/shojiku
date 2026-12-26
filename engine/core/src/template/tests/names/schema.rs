//! The JSON Schema half of the length limit: every string the schema of a
//! template takes, and every place that takes any value, either states the
//! limit or is listed here with the reason it has none, and the fields that
//! state it are the ones the parser refuses a long name in
//! ([`super::NAMES`]).

use super::NAMES;
use crate::Template;
use schemars::generate::SchemaSettings;
use serde_json::{Map, Value, json};
use std::collections::{BTreeSet, VecDeque};

const CONTENT: &str = "text the document draws, which may be long";
const LIMITED_ELSEWHERE: &str = "layout or validation applies a smaller limit";
const REFUSED_ELSEWHERE: &str =
    "layout or validation refuses a long one with a diagnostic of its own";

/// The strings without the limit, and why.
const UNLIMITED: &[(&str, &str)] = &[
    ("text.text", CONTENT),
    ("Span.text", CONTENT),
    ("qr_code.text", CONTENT),
    ("char_grid.text", CONTENT),
    ("list.text", CONTENT),
    ("list.overflowText", CONTENT),
    ("page_number.format", CONTENT),
    ("Column.label", CONTENT),
    ("HeaderGroup.label", CONTENT),
    ("Binding.placeholder", CONTENT),
    ("Link.url", "a URL with data in it may be long"),
    ("image.src", "the image itself may be written here"),
    ("EqualsValue", "a value of the params, which may be long"),
    ("RubyPair.base", LIMITED_ELSEWHERE),
    ("RubyPair.text", LIMITED_ELSEWHERE),
    ("DocumentMeta.title", REFUSED_ELSEWHERE),
    ("DocumentMeta.description", REFUSED_ELSEWHERE),
    ("DocumentMeta.keywords[]", REFUSED_ELSEWHERE),
    ("DocumentMeta.language", REFUSED_ELSEWHERE),
    ("DocumentMeta.authors[]", REFUSED_ELSEWHERE),
];

/// The keys of which a schema has at least one when it does not take every
/// value.
const SHAPES: [&str; 7] = ["type", "$ref", "oneOf", "anyOf", "allOf", "enum", "const"];

/// The open strings of a schema, and the places that take any value, each with
/// the `maxLength` it states.
#[derive(Default)]
struct Strings {
    found: Vec<(String, Option<u64>)>,
    /// The types met so far, in the order to read them.
    types: VecDeque<String>,
}

impl Strings {
    /// Reads `node`, the schema at the place `at`.
    fn read(&mut self, node: &Value, at: &str) {
        if let Some(target) = node["$ref"].as_str() {
            let name = target.rsplit('/').next().expect("a definition name");
            self.types.push_back(name.to_string());
        }
        if *node != Value::Bool(false) && SHAPES.iter().all(|key| node.get(key).is_none()) {
            self.found.push((at.to_string(), None));
        }
        let is_string = |kind: &Value| kind == "string";
        let closed = ["enum", "const", "pattern"];
        if (is_string(&node["type"])
            || node["type"]
                .as_array()
                .is_some_and(|k| k.iter().any(is_string)))
            && closed.iter().all(|key| node.get(key).is_none())
        {
            self.found
                .push((at.to_string(), node["maxLength"].as_u64()));
        }
        if let Some(element) = node.get("items") {
            self.read(element, &format!("{at}[]"));
        }
        if let Some(value) = node.get("additionalProperties")
            && *value != Value::Bool(false)
        {
            let limit = node["propertyNames"]["maxLength"].as_u64();
            self.found.push((format!("{at}{{}}"), limit));
            self.read(value, &format!("{at}{{}}.value"));
        }
        for arm in ["oneOf", "anyOf", "allOf"]
            .iter()
            .filter_map(|key| node[*key].as_array())
            .flatten()
        {
            let tag = arm["properties"]["type"]["const"].as_str();
            self.read(arm, tag.unwrap_or(at));
        }
        for (key, value) in node["properties"].as_object().into_iter().flatten() {
            self.read(value, &format!("{at}.{key}"));
        }
    }
}

/// Every open string of a template, by its place.
fn strings() -> Vec<(String, Option<u64>)> {
    let mut generator = SchemaSettings::draft2020_12()
        .for_deserialize()
        .into_generator();
    let root = generator.subschema_for::<Template>().to_value();
    let definitions: Map<String, Value> = generator.take_definitions(true);
    let mut strings = Strings::default();
    strings.read(&root, "Template");
    let mut read = BTreeSet::new();
    while let Some(name) = strings.types.pop_front() {
        if read.insert(name.clone()) {
            strings.read(&definitions[&name], &name);
        }
    }
    strings.found
}

fn places(limited: bool) -> BTreeSet<String> {
    strings()
        .into_iter()
        .filter(|(_, limit)| (*limit == Some(1000)) == limited)
        .map(|(place, _)| place)
        .collect()
}

#[test]
fn every_string_without_the_limit_is_listed_with_its_reason() {
    let listed: BTreeSet<String> = UNLIMITED.iter().map(|(at, _)| at.to_string()).collect();
    assert_eq!(places(false), listed);
    assert!(UNLIMITED.iter().all(|(_, reason)| !reason.is_empty()));
}

#[test]
fn the_fields_the_schema_limits_are_the_ones_the_parser_limits() {
    let parsed: BTreeSet<String> = NAMES.iter().map(|(at, _)| at.to_string()).collect();
    assert_eq!(places(true), parsed);
}

/// A field that takes any value has no `type` to find it by, so it is reported
/// for the place itself.
#[test]
fn a_place_that_takes_any_value_is_reported() {
    let schema = json!({
        "type": "object",
        "properties": {
            "any": true,
            "described": { "description": "any value" },
            "list": { "type": "array", "items": true },
            "map": { "type": "object", "additionalProperties": true },
            "never": false,
            "number": { "type": "number" },
            "reference": { "$ref": "#/$defs/Other" },
        },
        "additionalProperties": false,
    });
    let mut strings = Strings::default();
    strings.read(&schema, "T");
    let found: BTreeSet<_> = strings.found.into_iter().collect();
    let expected = [
        "T.any",
        "T.described",
        "T.list[]",
        "T.map{}",
        "T.map{}.value",
    ];
    assert_eq!(found, expected.map(|at| (at.to_string(), None)).into());
}
