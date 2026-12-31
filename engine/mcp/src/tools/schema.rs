//! Tool descriptors: names, descriptions, and hand-written JSON schemas.
//! The conformance tests pin this shape — changing a name or schema is a
//! client-visible contract change.

use super::assets::MAX_ASSET_IDS;
use crate::ServerLimits;
use serde_json::{Value, json};
use shojiku_authoring::{MAX_PROBE_PATTERN, MAX_PROBES};

/// The `tools/list` descriptor array of a server under `limits`.
pub(crate) fn descriptors(limits: &ServerLimits) -> Value {
    let inline_prop = |description: &str| inline_prop(description, limits);
    json!([
        {
            "name": "validate",
            "description": "Validate definitions/template/params and return the diagnostics as JSON (parse errors surface as diagnostics too). Of the template, at most the first 1000 errors and 1000 warnings are listed; `template_findings_omitted` counts the rest. Of definitions and of params, the first 1000 problems each are listed; `definitions_findings_omitted` and `params_findings_omitted` count the rest.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "definitions": inline_prop("definitions.yml source (optional but recommended: enables schema-aware checks)"),
                    "definitionsPath": path_prop("Path to definitions.yml (optional but recommended: enables schema-aware checks)"),
                    "template": inline_prop("templates.yml source"),
                    "templatePath": path_prop("Path to templates.yml"),
                    "params": inline_prop("params JSON/YAML source (optional)"),
                    "paramsPath": path_prop("Path to params.json/yml (optional)"),
                },
                "allOf": [either_of("template", "templatePath")],
            },
        },
        {
            "name": "render_preview",
            "description": "Lay out and rasterize the document; returns one PNG image per page followed by the diagnostics JSON. The layout tree/boxes for the same inputs are retrievable via inspect_layout. At most the first 1000 errors and 1000 warnings of the template, as many of the images and as many of the layout are listed; `template_findings_omitted`, `asset_findings_omitted` and `layout_findings_omitted` count the rest. Of definitions and of params, the first 1000 problems each are listed; `definitions_findings_omitted` and `params_findings_omitted` count the rest.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "definitions": inline_prop("definitions.yml source (optional)"),
                    "definitionsPath": path_prop("Path to definitions.yml (optional)"),
                    "template": inline_prop("templates.yml source"),
                    "templatePath": path_prop("Path to templates.yml"),
                    "params": inline_prop("params JSON/YAML source"),
                    "paramsPath": path_prop("Path to params.json/yml"),
                    "lang": lang_prop(),
                    "scale": { "type": "number", "description": "Output pixels per layout point (default 2.0 ≈ 144 dpi)" },
                    "page": { "type": "integer", "minimum": 1, "description": "Render only this 1-based page (default: every page, capped)" },
                    "assetsDir": assets_dir_prop(),
                    "assetMode": asset_mode_prop(),
                    "allowDynamicImage": id_list_prop("Item ids allowed to receive inline dynamic image content even under `bundled-only`"),
                    "denyDynamicImage": id_list_prop("Item ids denied any dynamic image content even under `open`"),
                },
                "allOf": [either_of("template", "templatePath"), either_of("params", "paramsPath")],
            },
        },
        {
            "name": "inspect_layout",
            "description": "Lay out the document and return the inspect envelope (engine info, layout tree, path-addressed boxes for every item, page margins) followed by the diagnostics JSON. At most the first 1000 errors and 1000 warnings of the template, as many of the images and as many of the layout are listed; `template_findings_omitted`, `asset_findings_omitted` and `layout_findings_omitted` count the rest. Of definitions and of params, the first 1000 problems each are listed; `definitions_findings_omitted` and `params_findings_omitted` count the rest.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "definitions": inline_prop("definitions.yml source (optional)"),
                    "definitionsPath": path_prop("Path to definitions.yml (optional)"),
                    "template": inline_prop("templates.yml source"),
                    "templatePath": path_prop("Path to templates.yml"),
                    "params": inline_prop("params JSON/YAML source"),
                    "paramsPath": path_prop("Path to params.json/yml"),
                    "lang": lang_prop(),
                    "assetsDir": assets_dir_prop(),
                    "assetMode": asset_mode_prop(),
                    "allowDynamicImage": id_list_prop("Item ids allowed to receive inline dynamic image content even under `bundled-only`"),
                    "denyDynamicImage": id_list_prop("Item ids denied any dynamic image content even under `open`"),
                },
                "allOf": [either_of("template", "templatePath"), either_of("params", "paramsPath")],
            },
        },
        {
            "name": "capabilities",
            "description": "This engine build's version and machine-readable capability key list (feature gating), and the limits a host can set, each with its default and largest value; `hosts` names the hosts that accept each. `effective` has the value of each limit this server runs under. They are set when the server starts (`--max-pages=1000`), never by a tool call (needs no inputs).",
            "inputSchema": { "type": "object", "properties": {} },
        },
        {
            "name": "list_examples",
            "description": "List the bundled example documents: for each, its shojiku://example/... URI, title, what syntax it exercises, its source file names and total size. Start here — authoring from a working example beats writing a template from scratch (needs no inputs).",
            "inputSchema": { "type": "object", "properties": {} },
        },
        {
            "name": "get_example",
            "description": "Read one bundled example by its shojiku://example/<bucket>/<name> URI: returns its source files together (templates.yml with the definitions.yml its bindings need, and params.json). Append /<file> to read a single file. Same content as resources/read, for clients that do not fetch resources; a shojiku://reference/... URI is answered here too, since the URI names its own family.",
            "inputSchema": {
                "type": "object",
                "properties": { "uri": example_uri_prop() },
                "required": ["uri"],
            },
        },
        {
            "name": "format_catalog",
            "description": "Which display variants a document may pick per field type (date / datetime / currency / number / percentage / quantity), each with what this engine actually renders for it, plus previews of patterns the document does not carry yet. Ask this before writing a `format:` value instead of guessing a spelling. Every argument is optional: with no template you get the locale's own vocabulary, and passing one adds that document's `formats:` registry entries. The diagnostics part reports PARSE problems only — validate is what checks a document.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "template": inline_prop("templates.yml source (optional: adds the document's own `formats:` registry entries)"),
                    "templatePath": path_prop("Path to templates.yml (optional: adds the document's own `formats:` registry entries)"),
                    "lang": lang_prop(),
                    "probes": probes_prop(),
                },
            },
        },
        {
            "name": "list_reference",
            "description": "List the authoring reference: one page per feature, each with its shojiku://reference/... URI, what it covers and which catalog shapes it documents. This is the syntax reference itself, not a document — read a page when you need to know which construct to pick or what keys it takes (needs no inputs).",
            "inputSchema": { "type": "object", "properties": {} },
        },
        {
            "name": "get_reference",
            "description": "Read one reference page by its shojiku://reference/<page> URI: returns the page markdown (syntax, defaults, limitations) and its keys as a JSON Schema fragment. Append #<key> for that key on every shape of the page carrying it, each naming its owner — or #<Shape> / #<Shape>.<key> to narrow. The fragment's own $refs point outward: `#/$defs/<Name>` resolves at shojiku://reference/<page>#<Name>, and list_reference's `shapes` says which page owns which name. Same content as resources/read, for clients that do not fetch resources; a shojiku://example/... URI is answered here too, since the URI names its own family.",
            "inputSchema": {
                "type": "object",
                "properties": { "uri": reference_uri_prop() },
                "required": ["uri"],
            },
        },
    ])
}

/// The reference-page property: the exact URI shape, since a wrong guess
/// costs a round trip.
fn reference_uri_prop() -> Value {
    json!({
        "type": "string",
        "description": "A page URI from list_reference: `shojiku://reference/<page>` for the whole page, or `shojiku://reference/<page>#<key>` for that key's catalog node on every shape of the page carrying it (`#<Shape>` / `#<Shape>.<key>` narrow when a key is on several shapes)",
    })
}

/// The pattern-probe list: patterns previewed before they are authored.
///
/// The COUNT cap is a schema constraint (`maxItems`) because the server
/// really does refuse past it. The LENGTH cap deliberately is NOT: an
/// over-long pattern is accepted and answered as `refused` in its own slot,
/// so declaring `maxLength` would tell a validating client not to send the
/// one input that reaches that answer. It rides the description instead.
fn probes_prop() -> Value {
    json!({
        "type": "array",
        "maxItems": MAX_PROBES,
        "description": format!(
            "Patterns to preview before authoring them. Each renders through the same dispatch and the same exemplar value the catalog's own samples use. A pattern over {MAX_PROBE_PATTERN} characters is not rejected — it comes back as `refused: \"patternTooLong\"` in that probe's own slot, so a list of several says WHICH one was too long."
        ),
        "items": {
            "type": "object",
            "properties": {
                "fieldType": {
                    "type": "string",
                    "enum": ["date", "datetime"],
                    "description": "The only two field types that have a pattern form",
                },
                "pattern": {
                    "type": "string",
                    "description": "A pattern in the engine's date grammar, e.g. `yyyy年M月d日(E)`",
                },
            },
            "required": ["fieldType", "pattern"],
        },
    })
}

/// The example-reference property: the exact URI shape, since a wrong
/// guess costs a round trip.
fn example_uri_prop() -> Value {
    json!({
        "type": "string",
        "description": "An example URI from list_examples: `shojiku://example/<bucket>/<name>` for the whole entry, or `shojiku://example/<bucket>/<name>/<file>` for one source file",
    })
}

/// A string path property with a description.
fn path_prop(description: &str) -> Value {
    json!({ "type": "string", "description": description })
}

/// An inline-source property: the text itself, for clients that cannot share
/// a filesystem with the server.
fn inline_prop(description: &str, limits: &ServerLimits) -> Value {
    let (most, line) = (limits.max_inline_bytes(), limits.max_line_bytes());
    json!({
        "type": "string",
        "description": format!(
            "{description}, passed inline instead of by path. Mutually exclusive with the matching *Path argument; at most {most} bytes, and the whole request at most {line} bytes."
        ),
    })
}

/// The either-or constraint between a source's inline and path spellings
/// (composed under `allOf`, so several sources can each carry one).
///
/// A flat `required` cannot express "one of these two keys". MCP 2025-06-18
/// constrains `Tool.inputSchema` only to `type: "object"` (its `properties`
/// / `required` entries are optional and the object is not closed), so the
/// extra JSON Schema keywords are conformant; the parser is still the real
/// gate for clients that only read `properties`.
fn either_of(inline: &str, path: &str) -> Value {
    json!({ "anyOf": [{ "required": [inline] }, { "required": [path] }] })
}

/// The locale-selection property, shared by the two layout tools.
fn lang_prop() -> Value {
    json!({
        "type": "string",
        "description": "Locale id (builtin: ja-JP, en-US); defaults to the template defaults.locale, then ja-JP",
    })
}

/// The bundled-asset root property.
fn assets_dir_prop() -> Value {
    json!({
        "type": "string",
        "description": "Directory bundled image assets resolve against (default: the template file's directory; an inline template without this argument has no bundled sources)",
    })
}

/// The dynamic-content mode property (the CLI's `--asset-mode` values).
fn asset_mode_prop() -> Value {
    json!({
        "type": "string",
        "enum": ["open", "bundled-only"],
        "description": "How params-supplied image content is treated: `open` (default) accepts inline content unless an item is denied; `bundled-only` accepts it only for explicitly allowed items",
    })
}

/// An item-id list property (allow/deny), bounded like the parser is.
fn id_list_prop(description: &str) -> Value {
    json!({
        "type": "array",
        "items": { "type": "string" },
        "maxItems": MAX_ASSET_IDS,
        "description": description,
    })
}
