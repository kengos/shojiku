//! The limits of the server, as a client and the person who starts it see
//! them: what a flag changes in the answers (`calls`), what `capabilities`
//! and `tools/list` then say (`listed`), and a wrong flag, which stops the
//! server from starting (`refused`).

use serde_json::{Value, json};
use std::io::Write;
use std::process::{Command, Output, Stdio};

mod calls;
mod listed;
mod refused;

/// Every limit: its flag, its key, its default and its largest value.
const LIMITS: [(&str, &str, u64, u64); 20] = [
    (
        "--max-template-bytes",
        "maxTemplateBytes",
        16_777_216,
        4_294_967_295,
    ),
    (
        "--max-definitions-bytes",
        "maxDefinitionsBytes",
        16_777_216,
        4_294_967_295,
    ),
    (
        "--max-params-bytes",
        "maxParamsBytes",
        16_777_216,
        4_294_967_295,
    ),
    ("--max-input-depth", "maxInputDepth", 120, 120),
    (
        "--max-input-nodes",
        "maxInputNodes",
        4_000_000,
        4_294_967_295,
    ),
    (
        "--max-input-alias-events",
        "maxInputAliasEvents",
        100_000,
        4_294_967_295,
    ),
    ("--max-schema-depth", "maxSchemaDepth", 16, 64),
    ("--max-schema-nodes", "maxSchemaNodes", 4_096, 4_294_967_295),
    (
        "--max-schema-enum-values",
        "maxSchemaEnumValues",
        256,
        4_294_967_295,
    ),
    (
        "--max-schema-display-formats",
        "maxSchemaDisplayFormats",
        256,
        4_294_967_295,
    ),
    (
        "--max-schema-key-path-chars",
        "maxSchemaKeyPathChars",
        1_000,
        4_294_967_295,
    ),
    ("--max-pages", "maxPages", 500, 4_294_967_294),
    ("--max-list-entries", "maxListEntries", 1_000, 4_294_967_295),
    (
        "--max-image-bytes",
        "maxImageBytes",
        8_388_608,
        2_147_483_647,
    ),
    (
        "--max-image-pixels",
        "maxImagePixels",
        40_000_000,
        178_956_970,
    ),
    ("--max-svg-nodes", "maxSvgNodes", 10_000, 4_294_967_295),
    ("--max-cell-images", "maxCellImages", 1_000, 1_000_000),
    (
        "--max-preview-pixels",
        "maxPreviewPixels",
        64_000_000,
        536_870_911,
    ),
    (
        "--max-inline-bytes",
        "maxInlineBytes",
        524_288,
        4_294_967_295,
    ),
    ("--max-line-bytes", "maxLineBytes", 1_048_576, 4_294_967_295),
];

/// Runs the server with `flags`, sends it `lines` and waits for it to end.
fn server(flags: &[&str], lines: &[String]) -> Output {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../packs");
    let mut child = Command::new(env!("CARGO_BIN_EXE_shojiku-mcp"))
        .args(["--font-dir", &format!("{root}/fonts")])
        .args(["--locale-dir", &format!("{root}/locale")])
        .args(flags)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("spawn shojiku-mcp");
    let mut stdin = child.stdin.take().expect("stdin");
    for line in lines {
        // A server that refused a flag has gone.
        writeln!(stdin, "{line}").ok();
    }
    drop(stdin);
    child.wait_with_output().expect("wait")
}

/// The answers of a server started with `flags` to `lines`.
fn answers(flags: &[&str], lines: &[String]) -> Vec<Value> {
    let out = server(flags, lines);
    assert_eq!(String::from_utf8_lossy(&out.stderr), "", "{flags:?}");
    assert_eq!(out.status.code(), Some(0), "{flags:?}");
    let text = String::from_utf8(out.stdout).expect("utf-8");
    text.lines()
        .map(|line| serde_json::from_str(line).expect("JSON"))
        .collect()
}

/// The line of a call of `tool`.
fn call(tool: &str, arguments: &Value) -> String {
    json!({
        "jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": { "name": tool, "arguments": arguments },
    })
    .to_string()
}

/// The answer of a server started with `flags` to one call.
fn answer(flags: &[&str], tool: &str, arguments: &Value) -> Value {
    let mut answers = answers(flags, &[call(tool, arguments)]);
    assert_eq!(answers.len(), 1);
    answers.remove(0)
}

/// The JSON in the last part of a tool's result.
fn last_part(answer: &Value) -> Value {
    let parts = answer["result"]["content"].as_array().expect("parts");
    let text = parts.last().expect("a part")["text"].as_str();
    serde_json::from_str(text.expect("text")).expect("JSON")
}
