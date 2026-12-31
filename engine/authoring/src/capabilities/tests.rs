//! Unit tests for the capability payload shared by `capabilities` and the
//! inspect envelope.

use super::*;
use serde_json::json;

#[test]
fn engine_info_reports_version_capabilities_and_locales() {
    let info = engine_info();
    assert_eq!(info.version, env!("CARGO_PKG_VERSION"));
    assert!(info.capabilities.contains(&"text"));
    assert!(info.capabilities.contains(&"style.shapes.unified"));
    assert!(info.capabilities.contains(&"style.textCombineUpright.all"));
    // Number→currency coercion via a `symbol`/`name` format pick.
    assert!(info.capabilities.contains(&"format.currency.coerce"));
    // The format-catalog query. Pinned individually because the registry's
    // structural tests (composition, dedup) pass without any given key
    // ever being asserted.
    assert!(info.capabilities.contains(&"format.catalog"));
    // The locale-facts query, pinned for the same reason.
    assert!(info.capabilities.contains(&"locale.facts"));
    // Grid `fr` track weights (leftover distribution) and `auto` COLUMN
    // tracks (sized to the widest cell placed in the track). Each is
    // pinned individually — the registry's structural tests pass whether
    // or not a given key is present, so this is the only per-key proof.
    assert!(info.capabilities.contains(&"grid.fr"));
    assert!(info.capabilities.contains(&"grid.auto"));
    // `box.flexBasis`: the `flexBasis: 0` escape hatch is understood.
    // Deliberately NOT a gate on the sizing behavior — the DEFAULT
    // changed with this key, so an older engine reads the same wire and
    // splits the row evenly instead; no capability can report that.
    assert!(info.capabilities.contains(&"box.flexBasis"));
    // Data-driven table row layers (`row.conditionalStyles`).
    assert!(info.capabilities.contains(&"table.row.conditionalStyles"));
    assert!(info.capabilities.contains(&"item.visible"));
    // Cross-item anchoring, pinned per item type: a GUI gates the `line`
    // endpoint picker and the `ellipse` annotation separately.
    assert!(info.capabilities.contains(&"line.anchor"));
    assert!(info.capabilities.contains(&"ellipse.anchor"));
    // Border decoration: the patterned borderStyle keywords, corner
    // rounding, and the `line` item's own stroke pattern. Each is pinned
    // individually — the registry's structural tests pass whether or not
    // a given key is present, so this is the only per-key proof.
    assert!(
        info.capabilities
            .contains(&"style.borderStyle.dashed_dotted")
    );
    assert!(info.capabilities.contains(&"style.borderRadius"));
    assert!(info.capabilities.contains(&"line.style"));
    // The imposition small-flag set: the grid's `gap` shorthand, its trim
    // guides, and the document-scope binding escape. Each is pinned
    // individually — the registry's structural tests pass whether or not a
    // given key is present.
    assert!(info.capabilities.contains(&"repeat.grid.gap"));
    assert!(info.capabilities.contains(&"repeat.cutMarks"));
    assert!(info.capabilities.contains(&"binding.scope"));
    // Named binding declarations: the `{name}` escape out of the bare
    // `{key}` grammar's option-less, charset-bound form.
    assert!(info.capabilities.contains(&"binding.declarations"));
    // The OpenAPI-shaped definitions wire + params-vs-schema validation,
    // and the labeled `enum` member form layered on it. Each is pinned
    // individually — the registry's structural tests pass whether or not a
    // given key is present.
    assert!(info.capabilities.contains(&"definitions.schema"));
    assert!(info.capabilities.contains(&"definitions.enum.labels"));
    // The `document:` metadata block (PDF `/Info` + XMP). Pinned
    // individually — the registry's structural tests pass whether or not a
    // given key is present.
    assert!(info.capabilities.contains(&"template.document.metadata"));
    // The WASM host surface and its encode-free preview form advertise here.
    assert!(info.capabilities.contains(&"wasm.bindings"));
    assert!(info.capabilities.contains(&"preview.raw"));
    assert!(info.capabilities.contains(&"preview.page"));
    // Real PDF output from the browser host (`renderPdf`).
    assert!(info.capabilities.contains(&"wasm.render.pdf"));
    // The MCP read surface: initialize instructions + the bundled examples
    // over tools and resources.
    assert!(info.capabilities.contains(&"mcp.examples"));
    // The format catalog as an MCP tool. Pinned individually: the registry's
    // structural tests pass whether or not any given key is present.
    assert!(info.capabilities.contains(&"mcp.formats"));
    // The authoring reference as MCP resources + tools. Pinned individually
    // for the same reason.
    assert!(info.capabilities.contains(&"mcp.reference"));
    // The flags of the MCP server that set its limits.
    assert!(info.capabilities.contains(&"mcp.limits"));
    // The C ABI library the FFI SDKs load, and its two-call signing surface
    // for a key that lives outside the calling process.
    assert!(info.capabilities.contains(&"capi.abi"));
    assert!(info.capabilities.contains(&"capi.sign.external"));
    // …and the limits of a call, as an argument beside the request.
    assert!(info.capabilities.contains(&"capi.limits"));
    assert!(info.capabilities.contains(&"wasm.limits"));
    // The CLI's machine-readable `--report` sidecar the subprocess SDKs read.
    assert!(info.capabilities.contains(&"cli.report"));
    // …and its own two-call signing surface, the seam behind the subprocess
    // SDKs' external provider.
    assert!(info.capabilities.contains(&"cli.sign.external"));
    // …and user font packs: `font add` plus the `--font-pack` flag that
    // loads one.
    assert!(info.capabilities.contains(&"cli.font.add"));
    // …and the flags that set the limits of the engine.
    assert!(info.capabilities.contains(&"cli.limits"));
    // Layout diagnostics addressed by structural item path, and per-group
    // header fills. Each is pinned individually — the registry's
    // structural tests pass whether or not a given key is present.
    assert!(info.capabilities.contains(&"diagnostics.layout.path"));
    assert!(info.capabilities.contains(&"table.headerGroups.style.fill"));
    // The key of the limit a diagnostic is about.
    assert!(info.capabilities.contains(&"diagnostics.args.setting"));
    // The list of the limits a host can set.
    assert!(info.capabilities.contains(&"capabilities.limits"));
    // Deprecated wire forms reported as a warning.
    assert!(info.capabilities.contains(&"diagnostics.deprecated_syntax"));
    // Pinned individually: the registry's structural tests (composition,
    // dedup) all pass without this key ever being asserted.
    assert!(info.capabilities.contains(&"table.header.visuallyHidden"));
    // …and that such a header's cell boxes carry `hidden: true`. Pinned
    // individually for the same reason: the structural tests pass whether
    // or not any given key is present.
    assert!(info.capabilities.contains(&"table.header.hidden_boxes"));
    // The box index's link flag, pinned for the same reason.
    assert!(info.capabilities.contains(&"inspect.boxes.linked"));
    assert!(
        info.capabilities
            .contains(&"table.header.style.verticalAlign")
    );
    assert!(info.capabilities.contains(&"table.style.verticalAlign"));
    assert!(info.builtin_locales.contains(&"ja-JP"));
}

#[test]
fn run_capabilities_emits_camelcase_json() {
    let json = run_capabilities().unwrap();
    let value: serde_json::Value = serde_json::from_str(&json).unwrap();
    assert!(
        value["capabilities"]
            .as_array()
            .unwrap()
            .iter()
            .any(|c| c == "text")
    );
    assert!(value.get("builtinLocales").is_some());
}

/// Every key, default and largest value is written out: a change to one is a
/// change to what a host reads.
#[test]
fn capabilities_lists_every_limit_a_host_can_set() {
    let value: serde_json::Value = serde_json::from_str(&run_capabilities().unwrap()).unwrap();
    let expected = json!([
        { "key": "maxTemplateBytes", "default": 16_777_216, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The largest template, in bytes. Its text with aliases expanded may be as many bytes." },
        { "key": "maxDefinitionsBytes", "default": 16_777_216, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The largest definitions, in bytes. Their text with aliases expanded may be as many bytes." },
        { "key": "maxParamsBytes", "default": 16_777_216, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The largest params, in bytes. Their text with aliases expanded may be as many bytes." },
        { "key": "maxInputDepth", "default": 120, "most": 120, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most lists and mappings, one inside the other, a template, definitions or params may nest. It can only be lowered." },
        { "key": "maxInputNodes", "default": 4_000_000, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most keys, values, lists and mappings a template, definitions or params may hold, with aliases expanded." },
        { "key": "maxInputAliasEvents", "default": 100_000, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most events (a value, a key, the start or the end of a list or a mapping) the aliases of a template, definitions or params may repeat in all." },
        { "key": "maxSchemaDepth", "default": 16, "most": 16, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most objects and arrays, one inside the other, definitions may declare. It can only be lowered." },
        { "key": "maxSchemaNodes", "default": 4_096, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most fields definitions may declare, objects, arrays and the items of arrays included." },
        { "key": "maxSchemaEnumValues", "default": 256, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most values the `enum` of one field may list." },
        { "key": "maxSchemaDisplayFormats", "default": 256, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most formats the `displayFormats` of one field may list." },
        { "key": "maxSchemaKeyPathChars", "default": 1_000, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The longest key path of definitions (`order.lines.name`), in characters." },
        { "key": "maxPages", "default": 500, "most": 4_294_967_294_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most pages one document may have." },
        { "key": "maxListEntries", "default": 1_000, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most entries one list draws; the entries past it are counted in the list's overflow line." },
        { "key": "maxImageBytes", "default": 8_388_608, "most": 2_147_483_647, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most bytes one image may have: a file, the decoded payload of a data URI, or SVG markup in the source string." },
        { "key": "maxImagePixels", "default": 40_000_000, "most": 178_956_970, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most pixels, width times height, one raster image may have. The decoder of a format can have a lower limit of its own, which this one does not raise." },
        { "key": "maxSvgNodes", "default": 10_000, "most": 4_294_967_295_u64, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most elements read from one SVG image, counting groups and the elements that are skipped." },
        { "key": "maxCellImages", "default": 1_000, "most": 1_000_000, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most images loaded for the cells of one template, over all its tables and repeats. An image that several rows name counts once for each. One that the decoder of its format refuses counts at most once, however many rows name it." },
        { "key": "maxPreviewPixels", "default": 64_000_000, "most": 536_870_911, "hosts": ["cli", "mcp", "capi", "wasm"],
          "description": "The most pixels one page of a preview may have: its width times its height, each the page size in points times the scale, rounded up." },
        { "key": "maxInlineBytes", "default": 524_288, "most": 4_294_967_295_u64, "hosts": ["mcp"],
          "description": "The most bytes one source passed inline in a tool call may have. The request that carries it is held to `maxLineBytes`, so raise both." },
        { "key": "maxLineBytes", "default": 1_048_576, "most": 4_294_967_295_u64, "hosts": ["mcp"],
          "description": "The most bytes one request may have, as the line of JSON that carries it." },
        { "key": "maxRequestBytes", "default": 4_194_304, "most": 4_294_967_295_u64, "hosts": ["capi"],
          "description": "The most bytes one request may have, as the JSON that carries the sources." },
    ]);
    assert_eq!(value["limits"], expected);
}

/// The block an `inspect` envelope repeats for each edit does not grow.
#[test]
fn the_engine_block_has_no_limits() {
    let value = serde_json::to_value(engine_info()).unwrap();
    let keys: Vec<&String> = value.as_object().unwrap().keys().collect();
    assert_eq!(keys, ["builtinLocales", "capabilities", "version"]);
}
