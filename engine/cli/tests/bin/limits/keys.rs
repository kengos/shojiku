//! Each limit, lowered: a document of exactly the value passes, and one past
//! it is refused with the value given and the key that raises it.

use super::*;

/// The file of `document` that `at` and `over` are written to in turn.
fn at_and_over(
    file: &str,
    [at, over]: [String; 2],
    flags: &[&str],
    stderr: &str,
    name: &str,
) -> Document {
    let document = Document::new(name);
    document.write(file, at);
    document.passes("validate", flags);
    document.write(file, over);
    // `validate` prints the refusal as JSON, the others as a line.
    assert_eq!(document.run("validate", flags).status.code(), Some(1));
    for command in ["inspect", "render", "preview"] {
        document.fails(command, flags, stderr);
    }
    document
}

#[test]
fn the_size_of_a_template() {
    let at_300 = ["--max-template-bytes=300"];
    let line = "shojiku: template is over a limit: the input is 301 bytes, \
                over the 300-byte input cap (`maxTemplateBytes`)\n";
    let texts = [padded(TEMPLATE, 300), padded(TEMPLATE, 301)];
    let document = at_and_over("templates.yml", texts, &at_300, line, "template");
    document.fails("formats", &at_300, line);
    document.passes("formats", &["--max-template-bytes=301"]);
}

#[test]
fn the_size_of_definitions_and_of_params() {
    at_and_over(
        "definitions.yml",
        [padded(DEFINITIONS, 100), padded(DEFINITIONS, 101)],
        &["--max-definitions-bytes=100"],
        "shojiku: definitions is over a limit: the input is 101 bytes, \
         over the 100-byte input cap (`maxDefinitionsBytes`)\n",
        "definitions",
    );
    at_and_over(
        "params.json",
        [padded(PARAMS, 50), padded(PARAMS, 51)],
        &["--max-params-bytes=50"],
        "shojiku: params is over a limit: the input is 51 bytes, \
         over the 50-byte input cap (`maxParamsBytes`)\n",
        "params",
    );
}

/// `validate` answers with the diagnostic itself.
#[test]
fn validate_prints_the_limit_with_its_value_and_its_key() {
    let document = Document::new("validate");
    document.write("params.json", padded(PARAMS, 51));
    let out = document.run("validate", &["--limit", "maxParamsBytes=50"]);
    let mut printed: serde_json::Value = serde_json::from_slice(&out.stdout).expect("JSON");
    printed["items"][0]
        .as_object_mut()
        .expect("item")
        .remove("origin");
    let detail = "the input is 51 bytes, over the 50-byte input cap";
    assert_eq!(
        printed,
        serde_json::json!({ "items": [{
            "code": "parse_error",
            "category": "parse",
            "severity": "error",
            "message": format!("failed to parse params at ``: {detail}"),
            "args": {
                "what": "params",
                "path": "",
                "detail": detail,
                "max": 50.0,
                "setting": "maxParamsBytes",
            },
        }] })
    );
}

/// Params of one key that holds `levels` lists, one inside the other.
fn nested(levels: usize) -> String {
    format!("{{\"code\": {}{}}}", "[".repeat(levels), "]".repeat(levels))
}

#[test]
fn what_a_document_nests_and_holds() {
    let of = |values: usize| format!("[{}]", vec!["1"; values].join(","));
    for (name, [at, over], flag, line) in [
        (
            "depth",
            [nested(9), nested(10)],
            "--max-input-depth=10",
            "shojiku: params is over a limit at `code[0][0][0][0][0][0][0][0][0]`: \
             the document nests deeper than 10 levels (`maxInputDepth`)\n",
        ),
        (
            "nodes",
            [of(99), of(100)],
            "--max-input-nodes=100",
            "shojiku: params is over a limit: the document holds more than 100 keys, values, \
             lists and mappings in all, aliases expanded at line 1, column 200 \
             (`maxInputNodes`)\n",
        ),
        (
            "aliases",
            [
                "a: &a [1, 1, 1]\nb: [*a, *a]\n".to_string(),
                "a: &a [1, 1, 1]\nb: [*a, *a, *a]\n".to_string(),
            ],
            "--max-input-alias-events=10",
            "shojiku: params is over a limit: alias replay limit exceeded: \
             total_replayed_events=11 > 10 at line 1, column 7 \
             (`maxInputAliasEvents`)\n",
        ),
    ] {
        let document = Document::without_definitions(name);
        document.write("params.json", at);
        document.passes("validate", &[flag]);
        document.write("params.json", over);
        assert_eq!(document.run("validate", &[flag]).status.code(), Some(1));
        document.fails("inspect", &[flag], line);
    }
}

/// `formats` parses a template too, under the same limits.
#[test]
fn what_the_template_of_formats_nests() {
    let document = Document::new("formats-depth");
    document.fails(
        "formats",
        &["--max-input-depth=2"],
        "shojiku: template is over a limit at `sections.body`: \
         the document nests deeper than 2 levels (`maxInputDepth`)\n",
    );
    document.passes("formats", &["--max-input-depth=5"]);
}

#[test]
fn what_definitions_declare() {
    let arrays = |levels: usize| {
        let open = "type: array, items: { ".repeat(levels);
        field(&format!("{open}type: string{}", " }".repeat(levels)))
    };
    for (name, [at, over], flag, line) in [
        (
            "schema-depth",
            [arrays(2), arrays(3)],
            "--max-schema-depth=3",
            "shojiku: definitions is over a limit at `properties.n.items.items.items`: \
             schema nests deeper than 3 levels (`maxSchemaDepth`)\n",
        ),
        (
            "schema-nodes",
            [fields(2), fields(3)],
            "--max-schema-nodes=2",
            "shojiku: definitions is over a limit at `properties.f0002`: \
             definitions declare more than 2 schema nodes (`maxSchemaNodes`)\n",
        ),
        (
            "schema-enum",
            [enumeration(2), enumeration(3)],
            "--max-schema-enum-values=2",
            "shojiku: definitions is over a limit at `properties.n`: \
             `enum` lists more than 2 values (`maxSchemaEnumValues`)\n",
        ),
        (
            "schema-formats",
            [display_formats(2), display_formats(3)],
            "--max-schema-display-formats=2",
            "shojiku: definitions is over a limit at `properties.n`: \
             `displayFormats` lists more than 2 formats (`maxSchemaDisplayFormats`)\n",
        ),
        (
            "schema-path",
            [long_name(5), long_name(6)],
            "--max-schema-key-path-chars=5",
            "shojiku: definitions is over a limit at `properties.kkkkkk`: \
             a key path is longer than 5 characters (`maxSchemaKeyPathChars`)\n",
        ),
    ] {
        let document = Document::new(name);
        document.write("params.json", "{}");
        document.write("definitions.yml", at);
        document.passes("validate", &[flag]);
        document.write("definitions.yml", over);
        assert_eq!(document.run("validate", &[flag]).status.code(), Some(1));
        document.fails("inspect", &[flag], line);
    }
}

#[test]
fn the_pages_of_a_document() {
    let document = Document::new("pages");
    document.write("templates.yml", pages(2));
    let report = document.arg("report.json");
    for flags in [&["--max-pages=2"][..], &["--limit", "maxPages=2"]] {
        document.passes("render", &[flags, &["--report", &report]].concat());
        assert_eq!(read_json(&report)["pageCount"], 2);
    }
    document.write("templates.yml", pages(3));
    let line = "shojiku: error[page_overflow] layout exceeded 2 pages; output truncated \
                (at sections.body.items[2]) (`maxPages`)\n";
    for command in ["inspect", "render", "preview"] {
        document.fails(command, &["--max-pages=2"], line);
        document.fails(command, &["--limit", "maxPages=2"], line);
    }
}

/// A plus sign and zeros in front are read as the number they write, by both
/// forms.
#[test]
fn a_number_may_start_with_a_plus_or_with_zeros() {
    let document = Document::new("pages-number");
    document.write("templates.yml", pages(3));
    for flag in [
        "--max-pages=+2",
        "--max-pages=002",
        "--limit=maxPages=+2",
        "--limit=maxPages=002",
    ] {
        document.fails(
            "inspect",
            &[flag],
            "shojiku: error[page_overflow] layout exceeded 2 pages; output truncated \
             (at sections.body.items[2]) (`maxPages`)\n",
        );
    }
}

/// The report of a render that a limit stops has the limit in the args of its
/// diagnostic. It is the document that is refused, not the call.
#[test]
fn a_report_has_the_value_of_the_limit_and_its_key() {
    let document = Document::new("pages-report");
    document.write("templates.yml", pages(3));
    let report = document.arg("report.json");
    let flags = ["--max-pages=2", "--report", &report];
    assert_eq!(document.run("render", &flags).status.code(), Some(1));
    let report = read_json(&report);
    assert_eq!(report["failure"]["class"], "document");
    assert_eq!(report["failure"]["kind"], "document");
    let items = report["diagnostics"]["items"].as_array().expect("items");
    assert_eq!(items.len(), 1, "{report}");
    assert_eq!(items[0]["code"], "page_overflow");
    assert_eq!(
        items[0]["args"],
        serde_json::json!({ "max": 2.0, "setting": "maxPages" })
    );
}

#[test]
fn the_entries_of_a_list() {
    let document = Document::without_definitions("list");
    document.write("templates.yml", list());
    document.write("params.json", text_rows(3));
    let whole = document.passes("inspect", &["--max-list-entries=3"]);
    let whole = String::from_utf8_lossy(&whole.stdout).into_owned();
    assert!(whole.contains("\"e3\"") && !whole.contains("\"+1\""));
    let cut = document.passes("inspect", &["--max-list-entries=2"]);
    let cut = String::from_utf8_lossy(&cut.stdout).into_owned();
    assert!(cut.contains("\"+1\"") && !cut.contains("\"e3\""));
}

/// The start of a gray PNG of 20 x 20 px, which is what preparing it reads.
const PNG_20: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR\0\0\0\x14\0\0\0\x14\x08\0\0\0\0\
                        \xa8\xe2B\xd1\0\0\0\x01IDAT";

#[test]
fn the_size_of_an_image() {
    let document = Document::new("image");
    document.write("templates.yml", image());
    document.write("image", svg_of(100));
    document.passes("inspect", &["--max-image-bytes=100"]);
    document.fails(
        "inspect",
        &["--max-image-bytes=99"],
        "shojiku: error[invalid_image_asset] asset `image`: image data is 100 bytes which \
         exceeds the 99 byte cap (at sections.body.items[0]) (`maxImageBytes`)\n",
    );
    document.write("image", svg_with(3));
    document.passes("inspect", &["--max-svg-nodes=3"]);
    document.fails(
        "inspect",
        &["--max-svg-nodes=2"],
        "shojiku: error[invalid_image_asset] asset `image`: invalid svg: more than 2 elements \
         (at sections.body.items[0]) (`maxSvgNodes`)\n",
    );
    document.write("image", PNG_20);
    document.passes("inspect", &["--max-image-pixels=400"]);
    document.fails(
        "inspect",
        &["--max-image-pixels=399"],
        "shojiku: error[invalid_image_asset] asset `image`: image is 20x20px which exceeds the \
         399 pixel cap (at sections.body.items[0]) (`maxImagePixels`)\n",
    );
}

#[test]
fn the_images_of_the_cells() {
    let document = Document::without_definitions("cells");
    document.write("templates.yml", cells());
    document.write("params.json", image_rows(3));
    document.write("image", svg_of(60));
    document.passes("render", &["--max-cell-images=3"]);
    // The document is made, without the images past the limit.
    let out = document.run("render", &["--max-cell-images=2"]);
    assert_eq!(out.status.code(), Some(0));
    assert_eq!(
        stderr(&out),
        "shojiku: warning[cell_image_assets_capped] per-element cell images exceed the 2 cap; \
         the rest are skipped (at sections.body.items[0]) (`maxCellImages`)\n\
         shojiku: warning[missing_asset] image asset `dyn:rows[2].img` was not loaded; \
         item skipped (at sections.body.items[0].columns[0])\n"
    );
}

#[test]
fn the_pixels_of_a_preview() {
    let document = Document::new("preview");
    document.write(
        "templates.yml",
        "page: { size: { w: 100, h: 100 }, margin: 0 }\nsections:\n  body:\n    type: flow\n    \
         box: { x: 0, y: 0, w: 100, h: 100 }\n    items: []\n",
    );
    document.passes("preview", &["--max-preview-pixels=10000"]);
    assert!(document.dir.join("page-1.png").exists());
    let line = "shojiku: canvas 100x100px exceeds the 9999 pixel cap (`maxPreviewPixels`)\n";
    for page in [&[][..], &["--page", "1"]] {
        let flags = [&["--max-preview-pixels=9999"], page].concat();
        document.fails("preview", &flags, line);
    }
    // It is a limit of the preview, so nothing else is held to it.
    document.passes("render", &["--max-preview-pixels=1"]);
}
