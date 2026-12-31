//! `set_limits`: each key at its value and one past it, a raised one, a set
//! replaced and reset, and the sets that are refused.

use super::*;
use serde_json::{Value, json};
use shojiku_diagnostics::{ArgValue, Diagnostics};

const DEFINITIONS: &str = "type: object\nproperties: { code: { type: string } }\n";
const PARAMS: &str = "{ \"code\": \"A-1\" }";

/// The members of a JSON object, in the order written.
fn pairs<const N: usize>(limits: [(&str, Value); N]) -> Vec<(String, Value)> {
    limits.map(|(key, value)| (key.to_owned(), value)).into()
}

/// Sets one limit and nothing else.
fn set(session: &mut Session, key: &str, value: u64) {
    session
        .set_limits(&pairs([(key, json!(value))]))
        .expect("a limit");
}

/// The code, `max` and `setting` of each diagnostic.
fn over(diagnostics: &Diagnostics) -> Vec<(String, Option<ArgValue>, Option<ArgValue>)> {
    diagnostics
        .iter()
        .map(|d| {
            let arg = |name: &str| d.args.get(name).cloned();
            (d.code.to_string(), arg("max"), arg("setting"))
        })
        .collect()
}

/// What [`over`] says of a document past `key`.
fn named(code: &str, key: &str, value: u64) -> Vec<(String, Option<ArgValue>, Option<ArgValue>)> {
    let max = ArgValue::from(value);
    vec![(code.into(), Some(max), Some(ArgValue::text(key)))]
}

/// The sources of one document: template, params, definitions.
type Sources = (String, String, Option<String>);

fn png(session: &Session, (template, params, definitions): &Sources) -> RenderOutcome {
    let format = PageFormat::Png;
    session
        .render(format, template, params, definitions.as_deref(), 1.0, None)
        .expect("a document problem is no misuse")
}

fn padded(text: &str, len: usize) -> String {
    format!("{text}{}", " ".repeat(len - text.len()))
}

fn template(text: String) -> Sources {
    (text, "{}".into(), None)
}

fn params(text: String) -> Sources {
    (TEMPLATE.into(), text, None)
}

fn definitions(text: String) -> Sources {
    (TEMPLATE.into(), "{}".into(), Some(text))
}

/// Definitions of one field `n` with these keys.
fn field(keys: &str) -> Sources {
    definitions(format!("type: object\nproperties:\n  n: {{ {keys} }}\n"))
}

fn enumeration(values: usize) -> Sources {
    let values: Vec<String> = (0..values).map(|n| n.to_string()).collect();
    field(&format!("type: integer, enum: [{}]", values.join(", ")))
}

/// A template of one image with this `src`.
fn image(src: &str) -> Sources {
    let item = format!("      - {{ type: image, box: {{ w: 100, h: 100 }}, src: '{src}' }}\n");
    template(format!("{TEMPLATE}{}", item.trim_start_matches('\n')))
}

const SVG: &str = "<svg viewBox=\"0 0 4 4\"><rect width=\"4\" height=\"4\"/><g/></svg>";

#[test]
fn a_document_is_read_at_each_limit_and_not_past_it() {
    let mut session = ready_session();
    let nested = |levels: usize| {
        let (open, close) = ("[".repeat(levels), "]".repeat(levels));
        params(format!("{{\"code\": {open}{close}}}"))
    };
    let values = |count: usize| params(format!("[{}]", vec!["1"; count].join(",")));
    let aliased = |aliases: usize| {
        let aliases = vec!["*a"; aliases].join(", ");
        params(format!("a: &a [1, 1, 1]\nb: [{aliases}]\n"))
    };
    let formats = |count: usize| {
        let formats = vec!["{ id: ja }"; count].join(", ");
        field(&format!(
            "type: string, format: date, displayFormats: [{formats}]"
        ))
    };
    let named_field = |name: &str| {
        definitions(format!(
            "type: object\nproperties: {{ {name}: {{ type: string }} }}\n"
        ))
    };
    for (key, value, at, past) in [
        (
            "maxTemplateBytes",
            200,
            template(padded(TEMPLATE, 200)),
            template(padded(TEMPLATE, 201)),
        ),
        (
            "maxDefinitionsBytes",
            100,
            definitions(padded(DEFINITIONS, 100)),
            definitions(padded(DEFINITIONS, 101)),
        ),
        (
            "maxParamsBytes",
            100,
            params(padded(PARAMS, 100)),
            params(padded(PARAMS, 101)),
        ),
        ("maxInputDepth", 10, nested(9), nested(10)),
        ("maxInputNodes", 100, values(99), values(100)),
        ("maxInputAliasEvents", 10, aliased(2), aliased(3)),
        (
            "maxSchemaDepth",
            2,
            field("type: array, items: { type: string }"),
            field("type: array, items: { type: array, items: { type: string } }"),
        ),
        (
            "maxSchemaNodes",
            1,
            field("type: string"),
            field("type: array, items: { type: string }"),
        ),
        ("maxSchemaEnumValues", 2, enumeration(2), enumeration(3)),
        ("maxSchemaDisplayFormats", 2, formats(2), formats(3)),
        (
            "maxSchemaKeyPathChars",
            5,
            named_field("kkkkk"),
            named_field("kkkkkk"),
        ),
    ] {
        set(&mut session, key, value);
        let expected = named("parse_error", key, value);
        for (sources, expected) in [(&at, Vec::new()), (&past, expected)] {
            let (template, params, definitions) = sources;
            let checked = session.validate(template, Some(params), definitions.as_deref());
            assert_eq!(over(&checked), expected, "validate: {key}");
            let made = png(&session, sources);
            assert_eq!(over(&made.diagnostics), expected, "render: {key}");
            assert_eq!(made.prepared.is_some(), expected.is_empty(), "{key}");
        }
    }
}

#[test]
fn the_pages_are_held_to_the_limit_in_every_form() {
    let mut session = ready_session();
    set(&mut session, "maxPages", 2);
    let two = multipage_template(2);
    let three = multipage_template(3);
    let expected = named("page_overflow", "maxPages", 2);
    for format in [PageFormat::Png, PageFormat::Raw] {
        let made = session.render(format, &two, "{}", None, 1.0, None);
        assert_eq!(over(&made.expect("two pages").diagnostics), []);
        let refused = session.render(format, &three, "{}", None, 1.0, None);
        let refused = refused.expect("a document problem is no misuse");
        assert_eq!(over(&refused.diagnostics), expected);
        assert!(refused.prepared.is_none());
    }
    let made = session.render_pdf(&two, "{}", None).expect("two pages");
    assert!(made.pdf.starts_with(b"%PDF-"));
    let refused = session.render_pdf(&three, "{}", None).expect("no misuse");
    assert_eq!(over(&refused.diagnostics), expected);
    assert!(refused.pdf.is_empty());
}

#[test]
fn the_images_are_held_to_their_limits() {
    let mut session = ready_session();
    let square = "page: { size: { w: 20, h: 20 }, margin: 0 }\nsections:\n  body:\n    \
                  type: flow\n    box: { x: 0, y: 0, w: 20, h: 20 }\n    items: []\n";
    let Pages::Png(pages) = png(&session, &template(square.into())).pages else {
        panic!("PNG pages");
    };
    session.add_asset_file("square.png".into(), pages[0].clone());
    for (key, value, sources) in [
        ("maxImageBytes", SVG.len() as u64, image(SVG)),
        ("maxSvgNodes", 2, image(SVG)),
        ("maxImagePixels", 400, image("square.png")),
    ] {
        set(&mut session, key, value);
        assert_eq!(over(&png(&session, &sources).diagnostics), [], "{key}");
        set(&mut session, key, value - 1);
        assert_eq!(
            over(&png(&session, &sources).diagnostics),
            named("invalid_image_asset", key, value - 1)
        );
    }

    let table = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    \
                 box: { x: 0, y: 0, w: 500, h: 700 }\n    items:\n      - type: table\n        \
                 data: { key: rows }\n        columns:\n          \
                 - { data: { key: img }, type: image, width: 10 }\n";
    let rows = json!({ "rows": vec![json!({ "img": SVG }); 3] }).to_string();
    let cells = (table.to_owned(), rows, None);
    set(&mut session, "maxCellImages", 3);
    assert_eq!(over(&png(&session, &cells).diagnostics), []);
    set(&mut session, "maxCellImages", 2);
    let mut expected = named("cell_image_assets_capped", "maxCellImages", 2);
    expected.push(("missing_asset".into(), None, None));
    assert_eq!(over(&png(&session, &cells).diagnostics), expected);
}

#[test]
fn a_list_is_cut_at_the_limit() {
    let list = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    \
                box: { x: 0, y: 0, w: 200, h: 700 }\n    items:\n      - type: list\n        \
                data: { key: rows }\n        style: { fontSize: 10, lineHeight: 1.0 }\n";
    let mut session = ready_session();
    let params = json!({ "rows": ["a", "b", "c"] }).to_string();
    let pdf = |session: &Session| {
        let made = session.render_pdf(list, &params, None).expect("a list");
        assert_eq!(over(&made.diagnostics), []);
        made.pdf
    };
    let whole = pdf(&session);
    set(&mut session, "maxListEntries", 3);
    assert_eq!(pdf(&session), whole);
    set(&mut session, "maxListEntries", 2);
    assert_ne!(pdf(&session), whole);
}

#[test]
fn a_preview_page_past_the_limit_is_a_render_error() {
    let square = "page: { size: { w: 100, h: 100 }, margin: 0 }\nsections:\n  body:\n    \
                  type: flow\n    box: { x: 0, y: 0, w: 100, h: 100 }\n    items: []\n";
    let mut session = ready_session();
    for format in [PageFormat::Png, PageFormat::Raw] {
        for page in [None, Some(0)] {
            set(&mut session, "maxPreviewPixels", 10_000);
            assert!(
                session
                    .render(format, square, "{}", None, 1.0, page)
                    .is_ok()
            );
            set(&mut session, "maxPreviewPixels", 9_999);
            let refused = session.render(format, square, "{}", None, 1.0, page);
            let refused = refused.err().expect("a page past the limit");
            assert_eq!(refused.code(), "render_error");
            assert_eq!(
                refused.to_string(),
                "render error: canvas 100x100px exceeds the 9999 pixel cap (`maxPreviewPixels`)"
            );
        }
    }
    // It is a limit of the preview, and a PDF has no pixels.
    assert!(session.render_pdf(square, "{}", None).is_ok());
}

#[test]
fn a_raised_limit_lets_through_what_the_default_refuses() {
    let mut session = ready_session();
    let sources = enumeration(257);
    let refused = png(&session, &sources);
    assert_eq!(
        over(&refused.diagnostics),
        named("parse_error", "maxSchemaEnumValues", 256)
    );
    set(&mut session, "maxSchemaEnumValues", 257);
    let made = png(&session, &sources);
    assert_eq!(over(&made.diagnostics), []);
    assert!(made.prepared.is_some());
}

/// The catalog and the locale facts read the template too. One past the limit
/// is a template that does not parse, so both answer without it.
#[test]
fn a_template_past_the_limit_gives_the_catalog_nothing() {
    let source = format!(
        "defaults: {{ currency: USD }}\nformats:\n  stamp: {{ type: date, pattern: yyyy.MM.dd }}\n{}",
        TEMPLATE.trim_start()
    );
    let mut session = ready_session();
    let answers = |session: &Session| {
        let catalog = session.format_catalog(&source, &[]).expect("a locale");
        let facts = session.locale_facts(&source, "ja-JP", None).expect("facts");
        let named = serde_json::to_string(&catalog).unwrap().contains("stamp");
        (named, serde_json::to_string(&facts).unwrap())
    };
    let (named, dollars) = answers(&session);
    assert!(named);
    set(&mut session, "maxTemplateBytes", source.len() as u64);
    assert_eq!(answers(&session), (true, dollars.clone()));
    set(&mut session, "maxTemplateBytes", source.len() as u64 - 1);
    let (named, yen) = answers(&session);
    assert!(!named);
    assert_ne!(yen, dollars);
}

/// Whether the session refuses two pages, and params of 100 bytes.
fn refuses(session: &Session) -> [bool; 2] {
    let two = template(multipage_template(2));
    let long = params(padded(PARAMS, 100));
    [two, long].map(|sources| png(session, &sources).prepared.is_none())
}

#[test]
fn a_set_replaces_the_one_before_and_an_empty_one_resets() {
    let mut session = ready_session();
    assert_eq!(refuses(&session), [false, false]);
    set(&mut session, "maxPages", 1);
    assert_eq!(refuses(&session), [true, false]);
    set(&mut session, "maxParamsBytes", 99);
    assert_eq!(refuses(&session), [false, true]);
    session
        .set_limits(&pairs([
            ("maxPages", json!(1)),
            ("maxParamsBytes", json!(99)),
        ]))
        .expect("two limits");
    assert_eq!(refuses(&session), [true, true]);
    session.set_limits(&[]).expect("no limits");
    assert_eq!(refuses(&session), [false, false]);
}

#[test]
fn a_refused_set_leaves_the_limits_in_effect() {
    let mut session = ready_session();
    set(&mut session, "maxPages", 1);
    for wrong in [
        pairs([("maxPages", json!(5)), ("maxPagez", json!(5))]),
        pairs([("maxParamsBytes", json!(99)), ("maxPages", json!(0))]),
    ] {
        assert!(session.set_limits(&wrong).is_err());
        assert_eq!(refuses(&session), [true, false]);
    }
}

/// A document keeps the limits it was prepared under.
#[test]
fn a_finished_render_keeps_its_limits() {
    let mut session = ready_session();
    set(&mut session, "maxPreviewPixels", 1_000_000);
    let made = png(&session, &template(TEMPLATE.into()));
    let prepared = made.prepared.expect("a document");
    set(&mut session, "maxPreviewPixels", 1);
    let fonts = session.fonts.as_ref().expect("fonts");
    assert!(shojiku_authoring::preview_page(&prepared, fonts, 1.0, 0).is_ok());
}

/// The code, the args and the message of a set that is refused.
fn refusal(limits: &[(String, Value)]) -> (&'static str, Vec<(&'static str, ArgValue)>, String) {
    let error = Session::new().set_limits(limits).expect_err("a wrong set");
    (error.code(), error.args(), error.to_string())
}

#[test]
fn a_wrong_limit_is_named_with_its_reason() {
    let key = |name: &str| ("key", ArgValue::text(name));
    let range = |name, given: u64, most: u64| {
        let (given, most) = (ArgValue::from(given), ArgValue::from(most));
        vec![key(name), ("given", given), ("most", most)]
    };
    for (name, value, args, message) in [
        (
            "maxPagez",
            json!(10),
            vec![key("maxPagez")],
            "unknown limit `maxPagez`",
        ),
        // Limits of other hosts.
        (
            "maxRequestBytes",
            json!(10),
            vec![key("maxRequestBytes")],
            "unknown limit `maxRequestBytes`",
        ),
        (
            "maxPages",
            json!(0),
            range("maxPages", 0, 4_294_967_294),
            "the limit `maxPages` is 0; it must be from 1 to 4294967294",
        ),
        (
            "maxInputDepth",
            json!(121),
            range("maxInputDepth", 121, 120),
            "the limit `maxInputDepth` is 121; it must be from 1 to 120",
        ),
        (
            "maxPages",
            limit_value(None),
            vec![key("maxPages")],
            "the limit `maxPages` must be a whole number",
        ),
    ] {
        assert_eq!(
            refusal(&pairs([(name, value)])),
            ("invalid_limit", args, message.to_owned())
        );
    }
}

#[test]
fn every_mistake_is_in_the_message_and_the_first_is_in_the_args() {
    let limits = pairs([
        ("maxListEntries", json!(5)),
        ("maxPages", json!(null)),
        ("max\u{7}Pagez", json!(1)),
        ("maxPages", json!(1)),
    ]);
    assert_eq!(
        refusal(&limits),
        (
            "invalid_limit",
            vec![("key", ArgValue::text("maxPages"))],
            "the limit `maxPages` must be a whole number; unknown limit `maxPagez`; \
             the limit `maxPages` is given twice"
                .to_owned()
        )
    );
}

#[test]
fn an_argument_that_is_no_plain_object_has_the_same_code() {
    let error = WasmError::LimitsNotAnObject;
    assert_eq!(error.code(), "invalid_limit");
    assert_eq!(error.args(), []);
    assert_eq!(
        error.to_string(),
        "the limits must be a plain object, such as { maxPages: 1000 }"
    );
}

#[test]
fn a_js_number_is_a_limit_only_when_it_is_whole() {
    for (number, value) in [
        (0.0, json!(0)),
        (-0.0, json!(0)),
        (1.0, json!(1)),
        (4_294_967_295.0, json!(4_294_967_295_u64)),
        (
            18_446_744_073_709_549_568.0,
            json!(18_446_744_073_709_549_568_u64),
        ),
        (18_446_744_073_709_551_616.0, Value::Null),
        (1.5, Value::Null),
        (-1.0, Value::Null),
        (f64::NAN, Value::Null),
        (f64::INFINITY, Value::Null),
    ] {
        assert_eq!(limit_value(Some(number)), value, "{number}");
    }
    assert_eq!(limit_value(None), Value::Null);
}
