//! A raised limit lets through a document that the default refuses, and is a
//! limit itself: one past it is refused. The limits whose default is reached
//! only by a very large document are raised in the tests of the engine.

use super::*;

/// `over` is a document one past the default of `key`. It is refused, and
/// passes when the limit is raised by one.
fn raise(document: &Document, command: &str, key: &str, line: &str) {
    let (flag, _, default) = LIMITS
        .into_iter()
        .find(|(_, name, _)| *name == key)
        .expect("a limit");
    document.fails(command, &[], line);
    let raised = default + 1;
    document.passes(command, &[&format!("{flag}={raised}")]);
    document.passes(command, &["--limit", &format!("{key}={raised}")]);
}

#[test]
fn definitions_past_a_default_are_read() {
    let document = Document::new("raised-definitions");
    document.write("params.json", "{}");
    for (key, definitions, line) in [
        (
            "maxSchemaDepth",
            arrays(16),
            format!(
                "shojiku: definitions is over a limit at `properties.n{}`: \
                 schema nests deeper than 16 levels (`maxSchemaDepth`)\n",
                ".items".repeat(16)
            ),
        ),
        (
            "maxSchemaNodes",
            fields(4_097),
            "shojiku: definitions is over a limit at `properties.f4096`: \
             definitions declare more than 4096 schema nodes (`maxSchemaNodes`)\n"
                .to_string(),
        ),
        (
            "maxSchemaEnumValues",
            enumeration(257),
            "shojiku: definitions is over a limit at `properties.n`: \
             `enum` lists more than 256 values (`maxSchemaEnumValues`)\n"
                .to_string(),
        ),
        (
            "maxSchemaDisplayFormats",
            display_formats(257),
            "shojiku: definitions is over a limit at `properties.n`: \
             `displayFormats` lists more than 256 formats (`maxSchemaDisplayFormats`)\n"
                .to_string(),
        ),
        (
            "maxSchemaKeyPathChars",
            long_name(1_001),
            format!(
                "shojiku: definitions is over a limit at `properties.{}…`: \
                 a key path is longer than 1000 characters (`maxSchemaKeyPathChars`)\n",
                "k".repeat(189)
            ),
        ),
    ] {
        document.write("definitions.yml", definitions);
        raise(&document, "inspect", key, &line);
    }
}

#[test]
fn a_document_of_more_pages_than_the_default_is_made() {
    let document = Document::new("raised-pages");
    document.write("templates.yml", pages(501));
    let line = "shojiku: error[page_overflow] layout exceeded 500 pages; output truncated \
                (at sections.body.items[500]) (`maxPages`)\n";
    raise(&document, "render", "maxPages", line);
    document.write("templates.yml", pages(502));
    document.fails(
        "render",
        &["--max-pages=501"],
        "shojiku: error[page_overflow] layout exceeded 501 pages; output truncated \
         (at sections.body.items[501]) (`maxPages`)\n",
    );
}

/// The start of a gray PNG of 8,000 x 5,001 px, which is what preparing it
/// reads: 8,000 pixels over the default.
const PNG_LARGE: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR\0\0\x1f@\0\0\x13\x89\x08\0\0\0\0\
                           \xd2\xdd\xd7 \0\0\0\x01IDAT";

#[test]
fn an_image_past_a_default_is_prepared() {
    let document = Document::new("raised-image");
    document.write("templates.yml", image());
    document.write("image", svg_with(10_001));
    raise(
        &document,
        "inspect",
        "maxSvgNodes",
        "shojiku: error[invalid_image_asset] asset `image`: invalid svg: more than 10000 \
         elements (at sections.body.items[0]) (`maxSvgNodes`)\n",
    );
    document.write("image", PNG_LARGE);
    document.fails(
        "inspect",
        &[],
        "shojiku: error[invalid_image_asset] asset `image`: image is 8000x5001px which exceeds \
         the 40000000 pixel cap (at sections.body.items[0]) (`maxImagePixels`)\n",
    );
    document.passes("inspect", &["--max-image-pixels=40008000"]);
}

#[test]
fn more_list_entries_and_cell_images_than_the_default_are_drawn() {
    let document = Document::without_definitions("raised-rows");
    document.write("templates.yml", list());
    document.write("params.json", text_rows(1_001));
    let printed = |flags: &[&str]| {
        let out = document.passes("inspect", flags);
        String::from_utf8_lossy(&out.stdout).into_owned()
    };
    assert!(!printed(&[]).contains("\"e1001\""));
    assert!(printed(&["--max-list-entries=1001"]).contains("\"e1001\""));

    document.write("templates.yml", cells());
    document.write("params.json", image_rows(1_001));
    document.write("image", svg_of(60));
    let default = document.run("inspect", &[]);
    assert!(stderr(&default).contains("(`maxCellImages`)"));
    document.passes("inspect", &["--max-cell-images=1001"]);
}
