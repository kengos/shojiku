//! A raised limit lets through a document that the default refuses. The
//! limits whose default is reached only by a very large document are raised
//! in the tests of the engine.

use super::*;

/// `document` is one past the default of `key`: refused with it, and made
/// when the limit is one higher.
fn raise(entries: (Entry, EntryWith), key: &str, default: u64, document: &Document) {
    let (entry, entry_with) = entries;
    let request = document.request();
    let refused = call_without(entry, &request);
    assert!(!refused.success, "{key}");
    let codes = refused.codes();
    assert_eq!(codes.len(), 1, "{key}");
    assert_eq!(codes[0].1["max"], json!(default as f64), "{key}");
    assert_eq!(codes[0].1["setting"], key);
    under(entry_with, key, default + 1, &request).assert_clean();
}

#[test]
fn definitions_past_a_default_are_read() {
    let validate = (
        shojiku_validate as Entry,
        shojiku_validate_with as EntryWith,
    );
    for (key, default, definitions) in [
        ("maxSchemaDepth", 16, arrays(16)),
        ("maxSchemaNodes", 4_096, fields(4_097)),
        ("maxSchemaEnumValues", 256, enumeration(257)),
        ("maxSchemaDisplayFormats", 256, display_formats(257)),
        ("maxSchemaKeyPathChars", 1_000, long_name(1_001)),
    ] {
        raise(validate, key, default, &Document::definitions(definitions));
    }
}

#[test]
fn a_document_past_a_default_is_made() {
    let render = (shojiku_render as Entry, shojiku_render_with as EntryWith);
    let pages = Document::template(pages(501));
    raise(render, "maxPages", 500, &pages);
    raise(render, "maxSvgNodes", 10_000, &image(&svg_with(10_001)));
}

/// The line that counts the rest is drawn in place of the last entry, so the
/// document of the default is another one.
#[test]
fn more_list_entries_than_the_default_are_drawn() {
    let request = list(1_001).request();
    let cut = call_without(shojiku_render, &request);
    let whole = under(shojiku_render_with, "maxListEntries", 1_001, &request);
    cut.assert_clean();
    whole.assert_clean();
    assert_ne!(cut.pdf, whole.pdf);
    let same = under(shojiku_render_with, "maxListEntries", 1_000, &request);
    assert_eq!(same, cut);
}
