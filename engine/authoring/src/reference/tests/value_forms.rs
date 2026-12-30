//! The value forms of the catalog against the parser: a key that takes a
//! number or a length is read by the schema and by the engine alike, and
//! every number that is not a whole one says what it measures.
//!
//! Both read the committed catalog, so they run in the default suite. The
//! first one parses a smallest document per shape through the engine's own
//! doors. It does not compare ranges: the schema is narrower where the engine
//! only warns, and may be wider where the parser refuses a size or a sign.

use super::{catalog, defs};
use serde_json::{Map, Value, json};

mod admits;
mod holders;
mod listed;
mod numbers;
mod places;
mod ranges;
mod reached;

use admits::admits;
use holders::{HOLDERS, Holder, Root};
use places::places;
use reached::reached;

/// What each key is offered: a percentage, a length that follows the font
/// size, an absolute length, the two keywords of a margin side and of a grid
/// track, a bare number, and `null` (a key written with nothing after it).
fn probes() -> [Value; 7] {
    [
        json!("50%"),
        json!("2em"),
        json!("4mm"),
        json!("auto"),
        json!("1fr"),
        json!(4),
        Value::Null,
    ]
}

/// What the door of the root says to refuse `document`, `None` when it
/// reads it.
fn refusal(root: Root, document: &Value) -> Option<String> {
    let text = document.to_string();
    match root {
        Root::Template => shojiku_core::parse_template(&text).err(),
        Root::Definitions => shojiku_core::parse_definitions(&text).err(),
    }
    .map(|error| error.to_string())
}

fn engine_reads(root: Root, document: &Value) -> bool {
    refusal(root, document).is_none()
}

/// The holder's document with `value` written at `key` of its shape.
fn written(holder: &Holder, key: &str, value: Value) -> Value {
    let mut document: Value =
        serde_json::from_str(holder.document).expect("a holder's document is JSON");
    let shape = document
        .pointer_mut(holder.at)
        .and_then(Value::as_object_mut)
        .expect("a holder points at the shape's object");
    shape.insert(key.to_string(), value);
    document
}

fn holder_of(form: &str) -> &'static Holder {
    HOLDERS
        .iter()
        .find(|holder| holder.form == form)
        .unwrap_or_else(|| panic!("`{form}` takes a number and has no smallest document"))
}

/// One line per value the two sides answer differently.
fn disagreements(all: &Map<String, Value>) -> Vec<String> {
    let mut out = Vec::new();
    for place in places(all) {
        let holder = holder_of(&place.form);
        for probe in probes() {
            let entry = place.entry(&probe);
            let schema = admits(all, place.node, &entry);
            let document = written(holder, &place.key, entry);
            let engine = engine_reads(holder.root, &document);
            if schema != engine {
                out.push(format!(
                    "{}: {probe} (schema {schema}, engine {engine})",
                    place.name()
                ));
            }
        }
    }
    out
}

#[test]
fn the_schema_and_the_engine_read_the_same_values() {
    let catalog = catalog();
    let found = disagreements(defs(&catalog));
    assert!(found.is_empty(), "{}", found.join("\n"));
}

/// A holder that does not parse would make the engine refuse every value, one
/// that points at another form would compare that form's reader, and one no
/// place uses is a shape the catalog no longer has.
#[test]
fn every_smallest_document_is_read_and_used() {
    let catalog = catalog();
    let used: Vec<String> = places(defs(&catalog))
        .into_iter()
        .map(|place| place.form)
        .collect();
    let mut refused = Vec::new();
    for holder in HOLDERS {
        let document: Value = serde_json::from_str(holder.document).expect("JSON");
        assert!(
            document.pointer(holder.at).is_some_and(Value::is_object),
            "`{}` points at no object",
            holder.form
        );
        let root = match holder.root {
            Root::Template => &catalog["properties"]["template"],
            Root::Definitions => &catalog["properties"]["definitions"],
        };
        assert_eq!(
            reached(defs(&catalog), root, &document, holder.at),
            [holder.form],
            "`{}` is not what its document points at",
            holder.form
        );
        if let Some(why) = refusal(holder.root, &document) {
            refused.push(format!("`{}`: {why}", holder.form));
        }
        assert!(
            used.iter().any(|form| form == holder.form),
            "no key of `{}` takes a number",
            holder.form
        );
    }
    assert!(refused.is_empty(), "{}", refused.join("\n"));
}

/// A value written whole at a key, read by both sides: `(schema, engine)`.
fn both(all: &Map<String, Value>, form: &str, key: &str, value: &Value) -> (bool, bool) {
    let node = &all[form]["properties"][key];
    let holder = holder_of(form);
    let document = written(holder, key, value.clone());
    (
        admits(all, node, value),
        engine_reads(holder.root, &document),
    )
}

/// Padding and a page margin take no `auto` and a custom page size takes
/// absolute lengths only, on both sides; a margin side takes `auto` on both.
/// A side with no value is one left out, at all three keys.
#[test]
fn padding_a_page_margin_and_a_custom_page_size_refuse_what_the_parser_refuses() {
    let catalog = catalog();
    let all = defs(&catalog);
    let refused = (false, false);
    let taken = (true, true);
    let side = |value: &str| json!({ "top": value });
    assert_eq!(both(all, "OptBox", "padding", &side("auto")), refused);
    assert_eq!(both(all, "OptBox", "padding", &side("50%")), taken);
    assert_eq!(both(all, "OptBox", "margin", &side("auto")), taken);
    assert_eq!(both(all, "PageSpec", "margin", &side("auto")), refused);
    assert_eq!(both(all, "PageSpec", "margin", &side("4mm")), taken);
    let empty = json!({ "top": null });
    assert_eq!(both(all, "OptBox", "padding", &empty), taken);
    assert_eq!(both(all, "OptBox", "margin", &empty), taken);
    assert_eq!(both(all, "PageSpec", "margin", &empty), taken);
    let size = |w: &str| json!({ "w": w, "h": 100 });
    assert_eq!(both(all, "PageSpec", "size", &size("50%")), refused);
    assert_eq!(both(all, "PageSpec", "size", &size("2em")), refused);
    assert_eq!(both(all, "PageSpec", "size", &size("4mm")), taken);
}
