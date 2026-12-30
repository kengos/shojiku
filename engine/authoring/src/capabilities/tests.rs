//! Unit tests for the capability payload shared by `capabilities` and the
//! inspect envelope.

use super::*;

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
    // The C ABI library the FFI SDKs load, and its two-call signing surface
    // for a key that lives outside the calling process.
    assert!(info.capabilities.contains(&"capi.abi"));
    assert!(info.capabilities.contains(&"capi.sign.external"));
    // The CLI's machine-readable `--report` sidecar the subprocess SDKs read.
    assert!(info.capabilities.contains(&"cli.report"));
    // …and its own two-call signing surface, the seam behind the subprocess
    // SDKs' external provider.
    assert!(info.capabilities.contains(&"cli.sign.external"));
    // …and user font packs: `font add` plus the `--font-pack` flag that
    // loads one.
    assert!(info.capabilities.contains(&"cli.font.add"));
    // Layout diagnostics addressed by structural item path, and per-group
    // header fills. Each is pinned individually — the registry's
    // structural tests pass whether or not a given key is present.
    assert!(info.capabilities.contains(&"diagnostics.layout.path"));
    assert!(info.capabilities.contains(&"table.headerGroups.style.fill"));
    // The key of the limit a diagnostic is about.
    assert!(info.capabilities.contains(&"diagnostics.args.setting"));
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
