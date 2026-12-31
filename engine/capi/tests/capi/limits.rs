//! The `options` of the `…_with` operations, as a caller of the library sees
//! them: each key at its value and one past it (`keys`), a raised one letting
//! through what the default refuses (`raised`), the size of the request
//! itself (`request`), and options that are refused (`refused`).

use super::*;
use serde_json::Value;

mod keys;
mod raised;
mod refused;
mod request;

/// An operation that takes a request alone.
type Entry = unsafe extern "C" fn(*const u8, usize, *mut *mut ShojikuResult) -> i32;

/// The same operation with `options` before the request.
type EntryWith =
    unsafe extern "C" fn(*const u8, usize, *const u8, usize, *mut *mut ShojikuResult) -> i32;

/// Every operation that takes options, beside the one that does not.
const ENTRIES: [(&str, Entry, EntryWith); 3] = [
    ("validate", shojiku_validate, shojiku_validate_with),
    ("render", shojiku_render, shojiku_render_with),
    ("preview", shojiku_preview, shojiku_preview_with),
];

const TEMPLATE: &str = "sections:\n  body: { type: flow, items: [{ type: text, text: hi }] }\n";
const DEFINITIONS: &str = "type: object\nproperties: { code: { type: string } }\n";
const PARAMS: &str = "{ \"code\": \"A-1\" }";

/// All that one call gives back. An error or a list of diagnostics that the
/// result does not have is null.
#[derive(Debug, PartialEq)]
struct Outcome {
    status: i32,
    success: bool,
    diagnostics: Value,
    error: Value,
    payload: String,
    pdf: Vec<u8>,
    pages: usize,
}

impl Outcome {
    /// Reads the handle and frees it.
    fn read(status: i32, handle: *mut ShojikuResult) -> Self {
        assert!(!handle.is_null(), "every call gives back a handle");
        let json = |text: String| match text.as_str() {
            "" => Value::Null,
            text => serde_json::from_str(text).expect("JSON"),
        };
        let outcome = Outcome {
            status,
            success: succeeded(handle),
            diagnostics: json(diagnostics_of(handle)),
            error: json(error_of(handle)),
            payload: json_of(handle),
            pdf: buffer(shojiku_result_pdf, handle),
            pages: page_count(handle),
        };
        free(handle);
        outcome
    }

    /// The operation was not run: the caller made a mistake.
    fn assert_refused(&self, status: i32, step: &str, kind: &str, message: &str) {
        let expected = Outcome {
            status,
            success: false,
            diagnostics: Value::Null,
            error: json!({ "step": step, "kind": kind, "message": message }),
            payload: String::new(),
            pdf: Vec::new(),
            pages: 0,
        };
        assert_eq!(*self, expected);
    }

    /// The code and the args of each diagnostic.
    fn codes(&self) -> Vec<(&str, &Value)> {
        let items = self.diagnostics["items"].as_array().expect("items");
        items
            .iter()
            .map(|item| (item["code"].as_str().expect("code"), &item["args"]))
            .collect()
    }

    /// The operation ran, and has nothing to report.
    fn assert_clean(&self) {
        assert_eq!(self.error, Value::Null);
        assert_eq!(self.diagnostics, json!({ "items": [] }));
        assert_eq!((self.status, self.success), (SHOJIKU_OK, true));
    }
}

/// Calls a `…_with` operation. No `options` is a null pointer.
fn call_with(entry: EntryWith, options: Option<&[u8]>, request: &[u8]) -> Outcome {
    let (ptr, len) = match options {
        Some(bytes) => (bytes.as_ptr(), bytes.len()),
        None => (std::ptr::null(), 0),
    };
    let mut out: *mut ShojikuResult = std::ptr::null_mut();
    // SAFETY: both pairs are live buffers, or null for the options, and `out`
    // is a local slot.
    let status = unsafe { entry(ptr, len, request.as_ptr(), request.len(), &mut out) };
    Outcome::read(status, out)
}

/// Calls an operation that takes no options.
fn call_without(entry: Entry, request: &[u8]) -> Outcome {
    let (status, out) = call(entry, request);
    Outcome::read(status, out)
}

/// The options that set one limit.
fn limit(key: &str, value: u64) -> String {
    format!("{{\"limits\":{{\"{key}\":{value}}}}}")
}

/// Calls a `…_with` operation under one limit.
fn under(entry: EntryWith, key: &str, value: u64, request: &[u8]) -> Outcome {
    call_with(entry, Some(limit(key, value).as_bytes()), request)
}

/// The sources of one request.
struct Document {
    template: String,
    definitions: Option<String>,
    params: String,
}

impl Document {
    fn new() -> Self {
        Document {
            template: TEMPLATE.into(),
            definitions: Some(DEFINITIONS.into()),
            params: PARAMS.into(),
        }
    }

    fn template(template: impl Into<String>) -> Self {
        let template = template.into();
        Document {
            template,
            ..Self::new()
        }
    }

    fn definitions(definitions: impl Into<String>) -> Self {
        Document {
            definitions: Some(definitions.into()),
            params: "{}".into(),
            ..Self::new()
        }
    }

    /// Params that nothing describes.
    fn params(params: impl Into<String>) -> Self {
        Document {
            definitions: None,
            params: params.into(),
            ..Self::new()
        }
    }

    fn request(&self) -> Vec<u8> {
        envelope(json!({
            "template": self.template,
            "definitions": self.definitions,
            "params": self.params,
            "lang": "en-US",
            "scale": 1,
            "fontDirs": [path(repo_path("packs/fonts"))],
            "localeDirs": [path(repo_path("packs/locale"))],
        }))
    }
}

/// `text` with spaces after it, `len` bytes in all.
fn padded(text: &str, len: usize) -> String {
    format!("{text}{}", " ".repeat(len - text.len()))
}

/// A body with these lines as its `items`.
fn body(size: &str, items: &str) -> String {
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, {size} }}\n    items:\n{items}"
    )
}

/// A template of `count` pages.
fn pages(count: usize) -> String {
    let item = "      - { type: text, text: x, box: { h: 25 } }\n";
    body("w: 400, h: 30", &item.repeat(count))
}

/// A list of `count` entries, `e1` and on.
fn list(count: usize) -> Document {
    let template = body(
        "w: 200, h: 20000",
        "      - type: list\n        data: { key: rows }\n        \
         style: { fontSize: 10, lineHeight: 1.0 }\n",
    );
    let rows: Vec<String> = (1..=count).map(|n| format!("e{n}")).collect();
    Document {
        template,
        ..Document::params(json!({ "rows": rows }).to_string())
    }
}

/// A template of one image with this `src`.
fn image(src: &str) -> Document {
    Document::template(body(
        "w: 500, h: 700",
        &format!("      - {{ type: image, box: {{ w: 100, h: 100 }}, src: '{src}' }}\n"),
    ))
}

/// Definitions of one field `n` with these keys.
fn field(keys: &str) -> String {
    format!("type: object\nproperties:\n  n: {{ {keys} }}\n")
}

/// `levels` lists, each in the one before, and a string in the last.
fn arrays(levels: usize) -> String {
    let open = "type: array, items: { ".repeat(levels);
    field(&format!("{open}type: string{}", " }".repeat(levels)))
}

fn enumeration(values: usize) -> String {
    let values: Vec<String> = (0..values).map(|n| n.to_string()).collect();
    field(&format!("type: integer, enum: [{}]", values.join(", ")))
}

fn display_formats(formats: usize) -> String {
    let formats = vec!["{ id: ja }"; formats].join(", ");
    field(&format!(
        "type: string, format: date, displayFormats: [{formats}]"
    ))
}

fn fields(count: usize) -> String {
    let fields: Vec<String> = (0..count)
        .map(|n| format!("  f{n:04}: {{ type: string }}\n"))
        .collect();
    format!("type: object\nproperties:\n{}", fields.concat())
}

fn long_name(characters: usize) -> String {
    let name = "k".repeat(characters);
    format!("type: object\nproperties: {{ {name}: {{ type: string }} }}\n")
}

/// An SVG of one filled square, `len` bytes long.
fn svg_of(len: usize) -> String {
    let start = r#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/>"#;
    let end = "</svg>";
    padded(start, len - end.len()) + end
}

/// An SVG of `elements` elements.
fn svg_with(elements: usize) -> String {
    let groups = "<g/>".repeat(elements - 1);
    format!(r#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/>{groups}</svg>"#)
}
