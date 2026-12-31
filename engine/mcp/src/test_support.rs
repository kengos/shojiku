//! Shared fixtures for the crate's unit tests: the bundled receipt
//! example, the repo pack dirs, temp source files, and a one-shot
//! tool-call helper.

use crate::{HostLimits, ServerArgs};
use serde_json::{Value, json};
use std::path::PathBuf;

pub(crate) fn examples_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../examples/business/receipt-ja")
}

/// One of the bundled receipt example's source files, as text (the inline
/// argument form takes the same content the path form reads).
pub(crate) fn read_example(name: &str) -> String {
    std::fs::read_to_string(examples_dir().join(name)).expect("read example source")
}

pub(crate) fn font_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packs/fonts")
}

pub(crate) fn locale_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packs/locale")
}

pub(crate) fn server_args() -> ServerArgs {
    ServerArgs {
        font_dir: vec![font_dir()],
        locale_dir: vec![locale_dir()],
        limits: HostLimits::default(),
    }
}

/// Calls one tool through the dispatcher with the repo pack dirs.
pub(crate) fn call_tool(name: &str, arguments: Value) -> crate::tools::ToolOutcome {
    let params = json!({ "name": name, "arguments": arguments });
    crate::tools::call(&server_args(), &params)
}

/// A UTF-8 path string argument.
pub(crate) fn path_arg(path: PathBuf) -> String {
    path.to_str().expect("utf8 path").to_string()
}

/// Writes `content` to a per-process temp file and returns its path string.
pub(crate) fn temp_file(name: &str, content: &str) -> String {
    let path = std::env::temp_dir().join(format!("shojiku-mcp-{}-{name}", std::process::id()));
    std::fs::write(&path, content).expect("write temp file");
    path_arg(path)
}

/// The content array of a tool result.
pub(crate) fn content(result: &Value) -> &Vec<Value> {
    result["content"].as_array().expect("content array")
}

/// A read tool's embedded `resource` parts, re-gathered into the
/// `{ "contents": [...] }` shape `resources/read` answers with — so a test can
/// hold the two entry points to one body.
pub(crate) fn resource_contents(result: &Value) -> Value {
    let items: Vec<Value> = content(result)
        .iter()
        .map(|part| {
            assert_eq!(part["type"], "resource", "expected a resource part: {part}");
            part["resource"].clone()
        })
        .collect();
    json!({ "contents": items })
}

/// Parses a text content part as JSON.
pub(crate) fn text_json(part: &Value) -> Value {
    assert_eq!(part["type"], "text", "expected a text part: {part}");
    serde_json::from_str(part["text"].as_str().expect("text")).expect("text part JSON")
}

/// Parses a diagnostics text part and returns its `items` array (the same
/// `{"items": [...]}` shape the CLI's validate JSON prints).
pub(crate) fn diag_items(part: &Value) -> Value {
    let diags = text_json(part);
    assert!(diags["items"].is_array(), "expected diagnostics: {diags}");
    diags["items"].clone()
}

/// Writes a file of one byte over the default size limit of a document, and
/// returns its path string. Sparse: it takes no disk. The caller removes it.
pub(crate) fn oversize_file(name: &str) -> String {
    let path = std::env::temp_dir().join(format!("shojiku-mcp-{}-{name}", std::process::id()));
    let file = std::fs::File::create(&path).expect("create");
    file.set_len(16_777_217).expect("set_len");
    path_arg(path)
}

/// Asserts that `diags`, a diagnostics JSON, is the one refusal of `what` for
/// the size of [`oversize_file`].
pub(crate) fn assert_too_large(mut diags: Value, what: &str) {
    // The engine's source line, which moves with the code.
    let origin = diags["items"][0]
        .as_object_mut()
        .and_then(|item| item.remove("origin"));
    assert!(origin.is_some(), "{diags}");
    let setting = match what {
        "template" => "maxTemplateBytes",
        "definitions" => "maxDefinitionsBytes",
        _ => "maxParamsBytes",
    };
    let detail = "the input is 16777217 bytes, over the 16777216-byte input cap";
    let expected = json!({ "items": [{
        "code": "parse_error",
        "category": "parse",
        "severity": "error",
        "message": format!("failed to parse {what} at ``: {detail}"),
        "args": { "what": what, "path": "", "detail": detail, "max": 16_777_216.0, "setting": setting },
    }] });
    assert_eq!(diags, expected);
}
