//! The input limits through the calls every host makes, `load_sources` and
//! `prepare` for a render and `validate_strings` for a check: a document of
//! exactly the limit is read and one over it is refused, lowered and raised,
//! with the whole diagnostic; each document is held to its own size; and two
//! documents read in one thread do not affect each other.

use super::*;
use crate::prepare::{AssetsInput, PrepareCtx, prepare};
use crate::sources::{load_sources, load_template, validate_strings};
use crate::test_support::{SIMPLE, ja_fonts, ja_pack, wire};
use serde_json::json;
use shojiku_core::{CoreError, OutOfRange};
use shojiku_diagnostics::Diagnostics;
use shojiku_image::AssetPolicy;

/// The three documents of one call.
#[derive(Clone, Copy)]
struct Documents<'a> {
    definitions: Option<&'a str>,
    template: &'a str,
    params: &'a str,
}

const DEFINITIONS: &str = "type: object\nproperties: { code: { type: string } }\n";

/// Documents that are read and laid out with nothing to report.
const GOOD: Documents<'static> = Documents {
    definitions: Some(DEFINITIONS),
    template: SIMPLE,
    params: "{ \"code\": \"A-1\" }",
};

fn limit(key: &str, value: u64) -> Limits {
    Limits::from_pairs([(key, value)]).expect("limits")
}

/// Lays the documents out as a host does, handing one [`Limits`] to both
/// calls. A refusal is that of the read: what is read is always laid out,
/// on one page and with nothing to report.
fn render(documents: Documents<'_>, limits: &Limits) -> Result<(), CoreError> {
    let sources = load_sources(
        documents.definitions,
        documents.template,
        documents.params,
        &limits.input,
    )?;
    let prepared = prepare(
        sources,
        PrepareCtx {
            pack: &ja_pack(),
            fonts: ja_fonts(),
            assets: AssetsInput::Prepare {
                policy: &AssetPolicy::default(),
                root: None,
            },
            limits,
        },
    )
    .expect("prepare");
    assert_eq!(wire(&prepared.diagnostics), json!([]));
    assert_eq!(prepared.document.pages.len(), 1);
    assert_eq!(prepared.limits, *limits);
    Ok(())
}

fn validated(documents: Documents<'_>, limits: &Limits) -> Value {
    wire(&validate_strings(
        documents.definitions,
        documents.template,
        Some(documents.params),
        &limits.input,
    ))
}

fn assert_read(documents: Documents<'_>, limits: &Limits) {
    render(documents, limits).expect("within the limits");
    assert_eq!(validated(documents, limits), json!([]));
}

/// The refusal of a document over a limit: which document, the node that
/// goes over it, its line and column, what is said of it, and the key that
/// raises the limit with its value in effect.
struct Refused<'a> {
    what: &'a str,
    path: Option<&'a str>,
    place: Option<(u32, u32)>,
    detail: &'a str,
    setting: Option<(&'a str, u32)>,
}

impl Refused<'_> {
    /// A refusal of a whole document, which has no place.
    fn whole<'a>(what: &'a str, detail: &'a str, setting: (&'a str, u32)) -> Refused<'a> {
        Refused {
            what,
            path: None,
            place: None,
            detail,
            setting: Some(setting),
        }
    }

    fn text(&self) -> String {
        let at = self.path.map(|path| format!(" at `{path}`"));
        let at = at.unwrap_or_default();
        let setting = self.setting.map(|(key, _)| format!(" (`{key}`)"));
        let setting = setting.unwrap_or_default();
        format!(
            "{} is over a limit{at}: {}{setting}",
            self.what, self.detail
        )
    }

    fn diagnostics(&self) -> Value {
        // An argument has no marker where a long path is cut.
        let shown = self.path.unwrap_or_default().trim_end_matches('…');
        let mut diagnostic = json!({
            "severity": "error",
            "code": "parse_error",
            "category": "parse",
            "message": format!("failed to parse {} at `{shown}`: {}", self.what, self.detail),
            "args": { "what": self.what, "path": shown, "detail": self.detail },
        });
        if let Some(path) = self.path {
            diagnostic["path"] = json!(path);
        }
        if let Some((line, column)) = self.place {
            diagnostic["args"]["line"] = json!(f64::from(line));
            diagnostic["args"]["column"] = json!(f64::from(column));
        }
        if let Some((key, max)) = self.setting {
            diagnostic["args"]["max"] = json!(f64::from(max));
            diagnostic["args"]["setting"] = json!(key);
        }
        json!([diagnostic])
    }
}

/// A render fails with the refusal as its error, and a check lists it alone.
fn assert_refused(documents: Documents<'_>, limits: &Limits, refused: &Refused<'_>) {
    let err = render(documents, limits).expect_err("over the limit");
    assert_eq!(err.to_string(), refused.text());
    let diagnostic = err.to_diagnostic();
    let one = Diagnostics {
        items: vec![diagnostic],
    };
    assert_eq!(wire(&one), refused.diagnostics());
    assert_eq!(validated(documents, limits), refused.diagnostics());
}

/// `text` with spaces after it, `len` bytes in all.
fn padded(text: &str, len: usize) -> String {
    format!("{text}{}", " ".repeat(len - text.len()))
}

/// Each document in turn: its name, its key, its text in [`GOOD`], and
/// [`GOOD`] with another text in its place.
type Replace = for<'a> fn(&'a str) -> Documents<'a>;
const EACH: [(&str, &str, &str, Replace); 3] = [
    ("template", "maxTemplateBytes", GOOD.template, |template| {
        Documents { template, ..GOOD }
    }),
    (
        "definitions",
        "maxDefinitionsBytes",
        DEFINITIONS,
        |definitions| Documents {
            definitions: Some(definitions),
            ..GOOD
        },
    ),
    ("params", "maxParamsBytes", GOOD.params, |params| {
        Documents { params, ..GOOD }
    }),
];

#[test]
fn a_document_of_exactly_its_size_limit_is_read_and_one_byte_more_is_refused() {
    for (what, key, text, replace) in EACH {
        let limits = limit(key, 300);
        assert_read(replace(&padded(text, 300)), &limits);
        let detail = "the input is 301 bytes, over the 300-byte input cap";
        assert_refused(
            replace(&padded(text, 301)),
            &limits,
            &Refused::whole(what, detail, (key, 300)),
        );
    }
}

#[test]
fn a_raised_size_limit_reads_a_document_the_default_refuses() {
    for (what, key, text, replace) in EACH {
        let over = padded(text, 16_777_217);
        assert_refused(
            replace(&over),
            &Limits::default(),
            &Refused::whole(
                what,
                "the input is 16777217 bytes, over the 16777216-byte input cap",
                (key, 16_777_216),
            ),
        );
        let raised = limit(key, 16_777_217);
        assert_read(replace(&over), &raised);
        assert_refused(
            replace(&format!("{over} ")),
            &raised,
            &Refused::whole(
                what,
                "the input is 16777218 bytes, over the 16777217-byte input cap",
                (key, 16_777_217),
            ),
        );
    }
}

#[test]
fn a_size_limit_holds_no_other_document() {
    let template = padded(GOOD.template, 5_000);
    let long = Documents {
        template: &template,
        ..GOOD
    };
    assert_read(long, &limit("maxParamsBytes", 100));
    assert_read(long, &limit("maxDefinitionsBytes", 100));
}

#[test]
fn a_template_read_alone_is_held_to_the_limits() {
    let len = SIMPLE.len();
    let at = limit("maxTemplateBytes", len as u64);
    assert!(load_template(SIMPLE, &at.input).is_ok());
    let below = limit("maxTemplateBytes", len as u64 - 1);
    let err = load_template(SIMPLE, &below.input).expect_err("one byte over");
    assert_eq!(
        err.to_string(),
        format!(
            "template is over a limit: the input is {len} bytes, over the {}-byte input cap (`maxTemplateBytes`)",
            len - 1
        )
    );
}

/// [`GOOD`] with these params and no definitions to check them against.
fn with_params(params: &str) -> Documents<'_> {
    Documents {
        definitions: None,
        params,
        ..GOOD
    }
}

#[test]
fn a_document_nested_exactly_as_deep_as_the_limit_is_read() {
    let ten = limit("maxInputDepth", 10);
    let nested = |levels: usize| format!("{}{}", "[".repeat(levels), "]".repeat(levels));
    // The outermost level is the mapping.
    let at = format!("{{\"code\": {}}}", nested(9));
    assert_read(with_params(&at), &ten);
    let over = format!("{{\"code\": {}}}", nested(10));
    assert_refused(
        with_params(&over),
        &ten,
        &Refused {
            what: "params",
            path: Some("code[0][0][0][0][0][0][0][0][0]"),
            place: Some((1, 19)),
            detail: "the document nests deeper than 10 levels",
            setting: Some(("maxInputDepth", 10)),
        },
    );
}

#[test]
fn a_document_of_exactly_the_node_limit_is_read() {
    let of = |values: usize| format!("[{}]", vec!["1"; values].join(","));
    let limits = limit("maxInputNodes", 100);
    // The list is a node too.
    assert_read(with_params(&of(99)), &limits);
    assert_refused(
        with_params(&of(100)),
        &limits,
        &Refused {
            what: "params",
            path: None,
            place: Some((1, 200)),
            detail: "the document holds more than 100 keys, values, lists and mappings in all, \
                     aliases expanded at line 1, column 200",
            setting: Some(("maxInputNodes", 100)),
        },
    );
}

/// A list of `values` numbers and `aliases` aliases of it. An alias repeats
/// the numbers and the start and the end of the list.
fn aliased(values: usize, aliases: usize) -> String {
    format!(
        "a: &a [{}]\nb: [{}]\n",
        vec!["1"; values].join(", "),
        vec!["*a"; aliases].join(", ")
    )
}

#[test]
fn aliases_that_repeat_exactly_the_event_limit_are_read() {
    let params = aliased(3, 2);
    assert_read(with_params(&params), &limit("maxInputAliasEvents", 10));
    assert_refused(
        with_params(&params),
        &limit("maxInputAliasEvents", 9),
        &Refused {
            what: "params",
            path: None,
            place: Some((2, 9)),
            detail: "alias replay limit exceeded: total_replayed_events=10 > 9 at line 1, column 15 \
                     (defined at line 1, column 7) (used at line 2, column 9)",
            setting: Some(("maxInputAliasEvents", 9)),
        },
    );
}

/// Values under an anchor, the start and the end of the list too, are held to twice the event
/// limit; `max` is the value of the key, not that number.
#[test]
fn values_under_an_anchor_are_refused_with_the_value_of_the_key() {
    let ten = limit("maxInputAliasEvents", 10);
    assert_read(with_params(&aliased(18, 0)), &ten);
    assert_refused(
        with_params(&aliased(19, 0)),
        &ten,
        &Refused {
            what: "params",
            path: None,
            place: Some((1, 63)),
            detail: "the anchors (&name) of the document hold more than 20 values in all; anchor \
                     less content, or remove the anchors that no alias uses at line 1, column 63",
            setting: Some(("maxInputAliasEvents", 10)),
        },
    );
}

#[test]
fn a_raised_event_limit_reads_aliases_the_default_refuses() {
    let params = aliased(1_000, 100);
    assert!(render(with_params(&params), &Limits::default()).is_err());
    assert_read(with_params(&params), &limit("maxInputAliasEvents", 100_200));
    assert!(render(with_params(&params), &limit("maxInputAliasEvents", 100_199)).is_err());
}

/// Definitions of one field `n` with these keys, and no params.
fn field(keys: &str) -> String {
    format!("type: object\nproperties:\n  n: {{ {keys} }}\n")
}

fn with_definitions(definitions: &str) -> Documents<'_> {
    Documents {
        definitions: Some(definitions),
        params: "{}",
        ..GOOD
    }
}

/// `at` and `over` are definitions of exactly `value` and of one more.
fn assert_schema_limit(key: &str, value: u64, at: &str, over: &str, refused: &Refused<'_>) {
    let limits = limit(key, value);
    assert_read(with_definitions(at), &limits);
    assert_refused(with_definitions(over), &limits, refused);
}

fn of_definitions<'a>(path: &'a str, detail: &'a str, setting: (&'a str, u32)) -> Refused<'a> {
    Refused {
        what: "definitions",
        path: Some(path),
        place: None,
        detail,
        setting: Some(setting),
    }
}

#[test]
fn an_enum_of_exactly_the_limit_is_read() {
    let of = |values: usize| {
        let values: Vec<String> = (0..values).map(|n| n.to_string()).collect();
        field(&format!("type: integer, enum: [{}]", values.join(", ")))
    };
    for (value, detail) in [
        (2, "`enum` lists more than 2 values"),
        (256, "`enum` lists more than 256 values"),
        (257, "`enum` lists more than 257 values"),
    ] {
        assert_schema_limit(
            "maxSchemaEnumValues",
            u64::from(value),
            &of(value as usize),
            &of(value as usize + 1),
            &of_definitions("properties.n", detail, ("maxSchemaEnumValues", value)),
        );
    }
    // The default is 256.
    assert_read(with_definitions(&of(256)), &Limits::default());
    assert!(render(with_definitions(&of(257)), &Limits::default()).is_err());
}

#[test]
fn display_formats_of_exactly_the_limit_are_read() {
    let of = |formats: usize| {
        let formats = vec!["{ id: ja }"; formats].join(", ");
        field(&format!(
            "type: string, format: date, displayFormats: [{formats}]"
        ))
    };
    for (value, detail) in [
        (2, "`displayFormats` lists more than 2 formats"),
        (256, "`displayFormats` lists more than 256 formats"),
        (257, "`displayFormats` lists more than 257 formats"),
    ] {
        assert_schema_limit(
            "maxSchemaDisplayFormats",
            u64::from(value),
            &of(value as usize),
            &of(value as usize + 1),
            &of_definitions("properties.n", detail, ("maxSchemaDisplayFormats", value)),
        );
    }
    assert_read(with_definitions(&of(256)), &Limits::default());
    assert!(render(with_definitions(&of(257)), &Limits::default()).is_err());
}

#[test]
fn definitions_of_exactly_the_field_limit_are_read() {
    let of = |fields: usize| {
        let fields: Vec<String> = (0..fields)
            .map(|n| format!("  f{n:04}: {{ type: string }}\n"))
            .collect();
        format!("type: object\nproperties:\n{}", fields.concat())
    };
    for (value, path, detail) in [
        (
            2,
            "properties.f0002",
            "definitions declare more than 2 schema nodes",
        ),
        (
            4_096,
            "properties.f4096",
            "definitions declare more than 4096 schema nodes",
        ),
        (
            4_097,
            "properties.f4097",
            "definitions declare more than 4097 schema nodes",
        ),
    ] {
        assert_schema_limit(
            "maxSchemaNodes",
            u64::from(value),
            &of(value as usize),
            &of(value as usize + 1),
            &of_definitions(path, detail, ("maxSchemaNodes", value)),
        );
    }
    assert_read(with_definitions(&of(4_096)), &Limits::default());
    assert!(render(with_definitions(&of(4_097)), &Limits::default()).is_err());
}

#[test]
fn a_key_path_of_exactly_the_limit_is_read() {
    let of = |characters: usize| {
        let name = "k".repeat(characters);
        format!("type: object\nproperties: {{ {name}: {{ type: string }} }}\n")
    };
    // An echo of a path is 200 characters and a marker.
    let long = format!("properties.{}…", "k".repeat(189));
    for (value, path, detail) in [
        (
            5,
            "properties.kkkkkk",
            "a key path is longer than 5 characters",
        ),
        (
            1_000,
            long.as_str(),
            "a key path is longer than 1000 characters",
        ),
        (
            1_001,
            long.as_str(),
            "a key path is longer than 1001 characters",
        ),
    ] {
        assert_schema_limit(
            "maxSchemaKeyPathChars",
            u64::from(value),
            &of(value as usize),
            &of(value as usize + 1),
            &of_definitions(path, detail, ("maxSchemaKeyPathChars", value)),
        );
    }
    assert_read(with_definitions(&of(1_000)), &Limits::default());
    assert!(render(with_definitions(&of(1_001)), &Limits::default()).is_err());
}

#[test]
fn definitions_nested_exactly_as_deep_as_the_limit_are_read() {
    let of = |arrays: usize| {
        let open = "type: array, items: { ".repeat(arrays);
        field(&format!("{open}type: string{}", " }".repeat(arrays)))
    };
    assert_schema_limit(
        "maxSchemaDepth",
        3,
        &of(2),
        &of(3),
        &of_definitions(
            "properties.n.items.items.items",
            "schema nests deeper than 3 levels",
            ("maxSchemaDepth", 3),
        ),
    );
}

#[test]
fn a_depth_at_its_largest_value_names_no_setting() {
    let arrays = "type: array, items: { ".repeat(16);
    let definitions = field(&format!("{arrays}type: string{}", " }".repeat(16)));
    let path = format!("properties.n{}", ".items".repeat(16));
    assert_refused(
        with_definitions(&definitions),
        &Limits::default(),
        &Refused {
            what: "definitions",
            path: Some(&path),
            place: None,
            detail: "schema nests deeper than 16 levels",
            setting: None,
        },
    );
}

#[test]
fn a_limit_that_guards_a_depth_is_only_lowered() {
    for (key, given, most) in [("maxInputDepth", 121, 120), ("maxSchemaDepth", 17, 16)] {
        assert!(Limits::from_pairs([(key, most)]).is_ok());
        assert_eq!(
            Limits::from_pairs([(key, given)]),
            Err(vec![LimitError::OutOfRange(OutOfRange {
                key,
                given,
                most
            })])
        );
    }
}

#[test]
fn a_document_does_not_keep_the_input_limits_of_the_one_before() {
    for key in ["maxTemplateBytes", "maxInputNodes", "maxInputDepth"] {
        let one = limit(key, 1);
        assert!(render(GOOD, &one).is_err(), "{key}");
        assert_read(GOOD, &Limits::default());
        assert!(render(GOOD, &one).is_err(), "{key}");
    }
}
