//! The flags that set a limit, as a caller of the binary sees them: each key
//! at its value and one past it (`keys`), a raised one letting through what
//! the default refuses (`raised`), what is refused before any file is read
//! (`refused`), and which commands take them and what `--help` says (`help`).

use super::*;
use std::path::Path;

mod help;
mod keys;
mod raised;
mod refused;

/// The commands that read a document. Every one takes every limit.
const COMMANDS: [&str; 5] = ["validate", "formats", "inspect", "render", "preview"];

/// Every limit: its flag, its key and its default.
const LIMITS: [(&str, &str, u64); 18] = [
    ("--max-template-bytes", "maxTemplateBytes", 16_777_216),
    ("--max-definitions-bytes", "maxDefinitionsBytes", 16_777_216),
    ("--max-params-bytes", "maxParamsBytes", 16_777_216),
    ("--max-input-depth", "maxInputDepth", 120),
    ("--max-input-nodes", "maxInputNodes", 4_000_000),
    ("--max-input-alias-events", "maxInputAliasEvents", 100_000),
    ("--max-schema-depth", "maxSchemaDepth", 16),
    ("--max-schema-nodes", "maxSchemaNodes", 4_096),
    ("--max-schema-enum-values", "maxSchemaEnumValues", 256),
    (
        "--max-schema-display-formats",
        "maxSchemaDisplayFormats",
        256,
    ),
    (
        "--max-schema-key-path-chars",
        "maxSchemaKeyPathChars",
        1_000,
    ),
    ("--max-pages", "maxPages", 500),
    ("--max-list-entries", "maxListEntries", 1_000),
    ("--max-image-bytes", "maxImageBytes", 8_388_608),
    ("--max-image-pixels", "maxImagePixels", 40_000_000),
    ("--max-svg-nodes", "maxSvgNodes", 10_000),
    ("--max-cell-images", "maxCellImages", 1_000),
    ("--max-preview-pixels", "maxPreviewPixels", 64_000_000),
];

const TEMPLATE: &str = "sections:\n  body: { type: flow, items: [{ type: text, text: hi }] }\n";
const DEFINITIONS: &str = "type: object\nproperties: { code: { type: string } }\n";
const PARAMS: &str = "{ \"code\": \"A-1\" }";

/// A document in a directory of its own, removed at the end of the test.
struct Document {
    dir: PathBuf,
}

impl Document {
    /// `name` is the test's own.
    fn new(name: &str) -> Self {
        let dir = temp_path(&format!("limits-{name}"));
        std::fs::create_dir_all(&dir).expect("create the directory");
        let document = Self { dir };
        document.write("templates.yml", TEMPLATE);
        document.write("definitions.yml", DEFINITIONS);
        document.write("params.json", PARAMS);
        document
    }

    fn write(&self, file: &str, content: impl AsRef<[u8]>) {
        std::fs::write(self.dir.join(file), content).expect("write");
    }

    /// The document has no definitions, and any params.
    fn without_definitions(name: &str) -> Self {
        let document = Self::new(name);
        std::fs::remove_file(document.dir.join("definitions.yml")).expect("remove");
        document
    }

    fn arg(&self, file: &str) -> String {
        path_arg(self.dir.join(file))
    }

    /// Runs `command` over the document, with `flags` after its own.
    fn run(&self, command: &str, flags: &[&str]) -> Output {
        let (template, definitions) = (self.arg("templates.yml"), self.arg("definitions.yml"));
        let (params, page) = (self.arg("params.json"), self.arg("page-{page}.png"));
        let (fonts, locales) = (path_arg(font_dir()), path_arg(locale_dir()));
        let mut args = vec![command, "--templates", &template];
        if command != "formats" {
            args.extend(["--params", &params]);
            if Path::new(&definitions).exists() {
                args.extend(["--definitions", &definitions]);
            }
        }
        if !matches!(command, "formats" | "validate") {
            args.extend(["--font-dir", &fonts, "--locale-dir", &locales]);
        }
        match command {
            "render" => args.extend(["--output", "-"]),
            "preview" => args.extend(["--output", &page, "--scale", "1"]),
            _ => {}
        }
        args.extend(flags);
        shojiku(&args)
    }

    /// `command` succeeds with `flags` and says nothing.
    fn passes(&self, command: &str, flags: &[&str]) -> Output {
        let out = self.run(command, flags);
        assert_eq!(stderr(&out), "", "{command} {flags:?}");
        assert_eq!(out.status.code(), Some(0), "{command} {flags:?}");
        out
    }

    /// `command` fails with `flags`, and this is all it prints on stderr.
    fn fails(&self, command: &str, flags: &[&str], expected: &str) {
        let out = self.run(command, flags);
        assert_eq!(stderr(&out), expected, "{command} {flags:?}");
        assert_eq!(out.status.code(), Some(1), "{command} {flags:?}");
    }
}

impl Drop for Document {
    fn drop(&mut self) {
        std::fs::remove_dir_all(&self.dir).ok();
    }
}

fn stderr(out: &Output) -> String {
    String::from_utf8_lossy(&out.stderr).into_owned()
}

fn read_json(path: &str) -> serde_json::Value {
    serde_json::from_slice(&std::fs::read(path).expect("read")).expect("JSON")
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

/// A template of one list of the params' `rows`.
fn list() -> String {
    body(
        "w: 200, h: 20000",
        "      - type: list\n        data: { key: rows }\n        \
         style: { fontSize: 10, lineHeight: 1.0 }\n",
    )
}

/// A template of one image, the file `image`.
fn image() -> String {
    body(
        "w: 500, h: 700",
        "      - { type: image, box: { w: 100, h: 100 }, src: image }\n",
    )
}

/// A template of a table with an image in each of the params' `rows`.
fn cells() -> String {
    body(
        "w: 500, h: 700",
        "      - type: table\n        data: { key: rows }\n        columns:\n          \
         - { data: { key: img }, type: image, width: 10 }\n",
    )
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
    padded(
        r#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/></svg>"#,
        len,
    )
}

/// An SVG of `elements` elements.
fn svg_with(elements: usize) -> String {
    let groups = "<g/>".repeat(elements - 1);
    format!(r#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/>{groups}</svg>"#)
}

/// Params of `count` rows that each name the file `image`.
fn image_rows(count: usize) -> String {
    let rows = vec![serde_json::json!({ "img": "image" }); count];
    serde_json::json!({ "rows": rows }).to_string()
}

/// Params of `count` rows, `e1` and on.
fn text_rows(count: usize) -> String {
    let rows: Vec<String> = (1..=count).map(|n| format!("e{n}")).collect();
    serde_json::json!({ "rows": rows }).to_string()
}
