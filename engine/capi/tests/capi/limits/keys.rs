//! Each limit, lowered: a document of exactly the value passes, and one past
//! it is refused with the value given and the key that raises it.

use super::*;

/// A document that is not read past a limit: which source, where in it, and
/// what is said of it.
struct OverInput<'a> {
    key: &'a str,
    value: u64,
    what: &'a str,
    /// The end of the sentence a render gives: the place and the reason.
    render: &'a str,
}

/// `at` is read by every operation under the limit, and `over` by none.
fn assert_input(at: &Document, over: &Document, limit: &OverInput<'_>) {
    let OverInput {
        key,
        value,
        what,
        render,
    } = *limit;
    under(shojiku_validate_with, key, value, &at.request()).assert_clean();

    let checked = under(shojiku_validate_with, key, value, &over.request());
    assert_eq!((checked.status, checked.success), (SHOJIKU_OK, false));
    let codes = checked.codes();
    assert_eq!(codes.len(), 1, "{key}");
    let (code, args) = codes[0];
    assert_eq!(code, "parse_error", "{key}");
    assert_eq!(args["what"], what, "{key}");
    assert_eq!(args["max"], json!(value as f64), "{key}");
    assert_eq!(args["setting"], key);

    for (step, entry) in [
        ("render", shojiku_render_with as EntryWith),
        ("preview", shojiku_preview_with),
    ] {
        let message = format!("{what} is over a limit{render} (`{key}`)");
        under(entry, key, value, &over.request())
            .assert_refused(SHOJIKU_OK, step, "parse", &message);
    }
}

#[test]
fn the_size_of_each_source() {
    let render = ": the input is 101 bytes, over the 100-byte input cap";
    for (key, what, of) in [
        (
            "maxTemplateBytes",
            "template",
            (|len| Document::template(padded(TEMPLATE, len))) as fn(usize) -> Document,
        ),
        ("maxDefinitionsBytes", "definitions", |len| {
            Document::definitions(padded(DEFINITIONS, len))
        }),
        ("maxParamsBytes", "params", |len| {
            Document::params(padded(PARAMS, len))
        }),
    ] {
        let limit = OverInput {
            key,
            value: 100,
            what,
            render,
        };
        assert_input(&of(100), &of(101), &limit);
    }
}

#[test]
fn what_a_document_nests_and_holds() {
    let nested = |levels: usize| {
        let (open, close) = ("[".repeat(levels), "]".repeat(levels));
        Document::params(format!("{{\"code\": {open}{close}}}"))
    };
    assert_input(
        &nested(9),
        &nested(10),
        &OverInput {
            key: "maxInputDepth",
            value: 10,
            what: "params",
            render: " at `code[0][0][0][0][0][0][0][0][0]`: \
                     the document nests deeper than 10 levels",
        },
    );
    let of = |values: usize| Document::params(format!("[{}]", vec!["1"; values].join(",")));
    assert_input(
        &of(99),
        &of(100),
        &OverInput {
            key: "maxInputNodes",
            value: 100,
            what: "params",
            render: ": the document holds more than 100 keys, values, lists and mappings in all, \
                     aliases expanded at line 1, column 200",
        },
    );
    let aliased = |aliases: usize| {
        let aliases = vec!["*a"; aliases].join(", ");
        Document::params(format!("a: &a [1, 1, 1]\nb: [{aliases}]\n"))
    };
    assert_input(
        &aliased(2),
        &aliased(3),
        &OverInput {
            key: "maxInputAliasEvents",
            value: 10,
            what: "params",
            render: ": alias replay limit exceeded: total_replayed_events=11 > 10 \
                     at line 1, column 7",
        },
    );
}

#[test]
fn what_definitions_declare() {
    let arrays = |levels: usize| {
        let open = "type: array, items: { ".repeat(levels);
        field(&format!("{open}type: string{}", " }".repeat(levels)))
    };
    for (key, value, [at, over], render) in [
        (
            "maxSchemaDepth",
            3,
            [arrays(2), arrays(3)],
            " at `properties.n.items.items.items`: schema nests deeper than 3 levels",
        ),
        (
            "maxSchemaNodes",
            2,
            [fields(2), fields(3)],
            " at `properties.f0002`: definitions declare more than 2 schema nodes",
        ),
        (
            "maxSchemaEnumValues",
            2,
            [enumeration(2), enumeration(3)],
            " at `properties.n`: `enum` lists more than 2 values",
        ),
        (
            "maxSchemaDisplayFormats",
            2,
            [display_formats(2), display_formats(3)],
            " at `properties.n`: `displayFormats` lists more than 2 formats",
        ),
        (
            "maxSchemaKeyPathChars",
            5,
            [long_name(5), long_name(6)],
            " at `properties.kkkkkk`: a key path is longer than 5 characters",
        ),
    ] {
        let limit = OverInput {
            key,
            value,
            what: "definitions",
            render,
        };
        let [at, over] = [at, over].map(Document::definitions);
        assert_input(&at, &over, &limit);
    }
}

/// The error of a document that was read and then refused.
fn refused_document(step: &str) -> Value {
    json!({
        "step": step,
        "kind": "document",
        "message": "the engine refused this document; see the diagnostics",
    })
}

#[test]
fn the_pages_of_a_document() {
    let [two, three] = [2, 3].map(|count| Document::template(pages(count)).request());
    let made = under(shojiku_render_with, "maxPages", 2, &two);
    made.assert_clean();
    assert_eq!(made.payload, "{\"pageCount\":2}");
    let made = under(shojiku_preview_with, "maxPages", 2, &two);
    made.assert_clean();
    assert_eq!(made.pages, 2);

    for (step, entry) in [
        ("render", shojiku_render_with as EntryWith),
        ("preview", shojiku_preview_with),
    ] {
        let mut refused = under(entry, "maxPages", 2, &three);
        let item = refused.diagnostics["items"][0].as_object_mut();
        item.expect("one item").remove("origin");
        let expected = Outcome {
            status: SHOJIKU_OK,
            success: false,
            diagnostics: json!({ "items": [{
                "severity": "error",
                "code": "page_overflow",
                "category": "limits",
                "message": "layout exceeded 2 pages; output truncated",
                "path": "sections.body.items[2]",
                "args": { "max": 2.0, "setting": "maxPages" },
            }] }),
            error: refused_document(step),
            payload: String::new(),
            pdf: Vec::new(),
            pages: 0,
        };
        assert_eq!(refused, expected);
    }
    // A check makes no pages, so the limit changes nothing there.
    under(shojiku_validate_with, "maxPages", 2, &three).assert_clean();
}

/// A list cut to two entries is the document of the first two and the line
/// that counts the rest, so it is not the document of three.
#[test]
fn the_entries_of_a_list() {
    let three = list(3).request();
    let whole = call_without(shojiku_render, &three);
    whole.assert_clean();
    assert_eq!(
        under(shojiku_render_with, "maxListEntries", 3, &three),
        whole
    );
    let cut = under(shojiku_render_with, "maxListEntries", 2, &three);
    cut.assert_clean();
    assert_ne!(cut.pdf, whole.pdf);
}

/// The first page of a 20 x 20 px preview, as a `data:` URI.
fn png_20() -> String {
    use base64::Engine as _;
    let page = "page: { size: { w: 20, h: 20 }, margin: 0 }\nsections:\n  body:\n    \
                type: flow\n    box: { x: 0, y: 0, w: 20, h: 20 }\n    items: []\n";
    let (status, handle) = call(shojiku_preview, &Document::template(page).request());
    assert_eq!(status, SHOJIKU_OK);
    let (mut ptr, mut len) = (std::ptr::null(), 0);
    // SAFETY: a live handle, the index of a page it has and local out-slots.
    let status = unsafe { shojiku_result_page_png(handle, 0, &mut ptr, &mut len) };
    assert_eq!(status, SHOJIKU_OK, "{}", error_of(handle));
    // SAFETY: `len` readable bytes at `ptr`, borrowed from a live handle.
    let png = unsafe { std::slice::from_raw_parts(ptr, len) };
    let text = base64::engine::general_purpose::STANDARD.encode(png);
    free(handle);
    format!("data:image/png;base64,{text}")
}

#[test]
fn the_size_of_an_image() {
    for (key, value, image, reason) in [
        (
            "maxImageBytes",
            100,
            image(&svg_of(100)),
            "image data is 100 bytes which exceeds the 99 byte cap",
        ),
        (
            "maxSvgNodes",
            3,
            image(&svg_with(3)),
            "invalid svg: more than 2 elements",
        ),
        (
            "maxImagePixels",
            400,
            image(&png_20()),
            "image is 20x20px which exceeds the 399 pixel cap",
        ),
    ] {
        let request = image.request();
        under(shojiku_render_with, key, value, &request).assert_clean();
        let refused = under(shojiku_render_with, key, value - 1, &request);
        assert_eq!(refused.error, refused_document("render"), "{key}");
        let detail = format!("inline image: {reason}");
        let args = json!({ "detail": detail, "max": (value - 1) as f64, "setting": key });
        assert_eq!(refused.codes(), [("invalid_image_asset", &args)]);
    }
}

#[test]
fn the_images_of_the_cells() {
    let template = body(
        "w: 500, h: 700",
        "      - type: table\n        data: { key: rows }\n        columns:\n          \
         - { data: { key: img }, type: image, width: 10 }\n",
    );
    let rows = vec![json!({ "img": svg_of(80) }); 3];
    let request = Document {
        template,
        ..Document::params(json!({ "rows": rows }).to_string())
    }
    .request();
    under(shojiku_render_with, "maxCellImages", 3, &request).assert_clean();
    // The document is made, without the image past the limit.
    let made = under(shojiku_render_with, "maxCellImages", 2, &request);
    assert!(made.success);
    assert_eq!(
        made.codes(),
        [
            (
                "cell_image_assets_capped",
                &json!({ "max": 2.0, "setting": "maxCellImages" })
            ),
            ("missing_asset", &json!({ "key": "dyn:rows[2].img" })),
        ]
    );
}

#[test]
fn the_pixels_of_a_preview() {
    let request = Document::template(
        "page: { size: { w: 100, h: 100 }, margin: 0 }\nsections:\n  body:\n    type: flow\n    \
         box: { x: 0, y: 0, w: 100, h: 100 }\n    items: []\n",
    )
    .request();
    let drawn = under(shojiku_preview_with, "maxPreviewPixels", 10_000, &request);
    drawn.assert_clean();
    assert_eq!(drawn.pages, 1);
    let mut one_page: Value = serde_json::from_slice(&request).expect("JSON");
    one_page["pageIndex"] = json!(0);
    for request in [&request, &envelope(one_page)] {
        under(shojiku_preview_with, "maxPreviewPixels", 9_999, request).assert_refused(
            SHOJIKU_OK,
            "preview",
            "raster",
            "canvas 100x100px exceeds the 9999 pixel cap (`maxPreviewPixels`)",
        );
    }
    // It is a limit of the preview, so nothing else is held to it.
    under(shojiku_render_with, "maxPreviewPixels", 1, &request).assert_clean();
}
