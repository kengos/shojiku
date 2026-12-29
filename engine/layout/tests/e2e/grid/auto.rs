//! `auto` column tracks: sized to the max-content of the cells placed in
//! them. The measurement runs BEFORE track sizing (an auto column cannot
//! be sized without knowing its cells), so these also pin the cell
//! pre-pass — most visibly that it does not double-report span clamps.

use crate::flex::container_body;

use super::rects;

/// One cell's text, then a full-cell rect whose x/w report where the
/// NEXT track starts and how wide it is.
fn auto_then_rect(columns: &str, first: &str) -> Vec<(f64, f64, f64, f64)> {
    let yaml = container_body(
        &format!("{{ x: 0, y: 0, w: 200, type: grid, columns: {columns} }}"),
        &format!(
            "- type: text\n  text: {first}\n\
             - type: rect\n  style: {{ borderWidth: 1 }}\n  box: {{ w: \"100%\", h: 10 }}"
        ),
    );
    rects(&yaml)
}

#[test]
fn an_auto_column_is_as_wide_as_its_cell_content() {
    // "MMMM" at the default 10pt face measures 39.19921875pt, so the auto
    // track takes exactly that and the `fr` track takes the rest of the
    // 200pt row. The two must still sum to the container.
    let r = auto_then_rect("[\"auto\", \"1fr\"]", "MMMM");
    assert_eq!(r[0].0, 39.19921875, "fr track starts after the auto track");
    assert_eq!(r[0].2, 160.80078125, "fr takes the remainder");
    assert_eq!(r[0].0 + r[0].2, 200.0, "tracks fill the container");
}

#[test]
fn auto_columns_with_different_content_get_different_widths() {
    // The discriminating pair: the same grid with a SHORTER string must
    // give the auto track a smaller width and the `fr` track more. A
    // fixture with two equal strings would pass on a stub that ignored
    // the content entirely.
    let wide = auto_then_rect("[\"auto\", \"1fr\"]", "MMMM");
    let narrow = auto_then_rect("[\"auto\", \"1fr\"]", "M");
    assert!(
        narrow[0].0 < wide[0].0,
        "narrower content -> narrower auto track: {} vs {}",
        narrow[0].0,
        wide[0].0
    );
    assert!(narrow[0].2 > wide[0].2, "and a wider fr track");
    assert_eq!(narrow[0].0 + narrow[0].2, 200.0);
}

#[test]
fn an_auto_column_wider_than_the_container_is_clamped() {
    // Content is measured with no container to bound it, so a long
    // unwrapped string can demand more than the whole grid. The track
    // takes what is there rather than running off the page, and the
    // content re-wraps inside it.
    let long = "M".repeat(400);
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\"] }",
        &format!(
            "- type: text\n  text: \"{long}\"\n\
             - type: rect\n  style: {{ borderWidth: 1 }}\n  box: {{ w: \"100%\", h: 10 }}"
        ),
    );
    let r = rects(&yaml);
    assert!(
        r[0].2 > 0.0 && r[0].2 <= 200.0,
        "auto track clamped into the container, got {}",
        r[0].2
    );
}

#[test]
fn an_auto_row_entry_is_the_implicit_auto_row() {
    // `auto` in a ROW list means what omitting the entry already means:
    // the row grows to its tallest child. Accepting the spelling keeps a
    // mixed list readable; it adds no machinery.
    let children = "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 25 }\n\
                    - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 15 }";
    let spelled = container_body(
        "{ x: 0, y: 0, w: 100, h: 100, type: grid, columns: 1, rows: [\"auto\", \"auto\"] }",
        children,
    );
    let omitted = container_body(
        "{ x: 0, y: 0, w: 100, h: 100, type: grid, columns: 1 }",
        children,
    );
    assert_eq!(rects(&spelled), rects(&omitted));
}

#[test]
fn an_auto_rows_height_is_measured_at_the_width_of_its_own_column_run() {
    // Columns [30, 50, 100], rows [auto, 1fr] in a 100pt-high grid. The
    // second child sits in column 1 (50pt wide), where the 6 full-width
    // 10pt characters wrap into 2 lines of 10pt. The auto row is therefore
    // 20pt and the `fr` row takes the remaining 80pt. The `fr` row's
    // rect (`100%` of its cell) reports that height.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 180, h: 100, type: grid, columns: [30, 50, 100], rows: [\"auto\", \"1fr\"] }",
        "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 5 }\n\
         - type: text\n  text: ああああああ\n  style: { fontFamily: biz-ud-gothic, fontSize: 10, lineHeight: 1.0 }\n\
         - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 5 }\n\
         - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: \"100%\" }",
    );
    let r = rects(&yaml);
    assert_eq!(r[2], (0.0, 20.0, 30.0, 80.0));
}

#[test]
fn an_auto_column_is_as_wide_as_a_checkbox_default_square_clamped_to_max_width() {
    // The checkbox's default square at the 10pt default font is wider than
    // 3pt, so maxWidth 3 clamps the square: the auto track is 3pt wide and
    // the rect in the `fr` track starts at x 3, where the 3pt frame ends.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        "- type: checkbox\n  box: { maxWidth: 3 }\n\
         - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 10 }",
    );
    assert_eq!(
        rects(&yaml),
        vec![(0.0, 0.0, 3.0, 7.6513671875), (3.0, 0.0, 197.0, 10.0)]
    );
    // The positive maxWidth reports no diagnostic.
    let (_, diags) = crate::common::run(&yaml, crate::common::json!({}));
    assert!(diags.is_empty(), "{diags:?}");
}

#[test]
fn a_negative_max_width_on_a_checkbox_in_an_auto_column_warns_once() {
    // The negative bound is ignored (the auto track is the whole default
    // square) and warned once, although the grid measures the checkbox and
    // then places it.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        "- type: checkbox\n  box: { maxWidth: -3 }\n\
         - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 10 }",
    );
    assert_eq!(
        rects(&yaml),
        vec![
            (0.0, 0.0, 7.6513671875, 7.6513671875),
            (7.6513671875, 0.0, 192.3486328125, 10.0)
        ]
    );
    let (_, diags) = crate::common::run(&yaml, crate::common::json!({}));
    let codes: Vec<&str> = diags.iter().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, vec!["invalid_size_bound"]);
}

#[test]
fn a_plain_office_cell_in_an_auto_column_is_one_line() {
    assert_eq!(issue_grid("text: \"office\""), (32.3828125, 1));
}

#[test]
fn a_spans_office_cell_in_an_auto_column_is_as_wide_as_the_plain_one() {
    // The same literal as the plain cell above: the ligature makes it a
    // number only shaping gives.
    assert_eq!(issue_grid("spans: [{ text: \"office\" }]"), (32.3828125, 1));
}

/// The grid of issue #668: `[auto, 100]` in 300pt, a text in the first
/// cell and `b` in the second. Returns where `b` starts, which is the `auto`
/// column's width, and how many lines the first text has.
fn issue_grid(first: &str) -> (f64, usize) {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 300, type: grid, columns: [auto, 100] }",
        &format!("- type: text\n  {first}\n- type: text\n  text: \"b\""),
    );
    let (doc, diags) = crate::common::run(&yaml, crate::common::json!({}));
    assert!(diags.is_empty(), "{diags:?}");
    let page = &doc.pages[0];
    (
        crate::common::cell_pos(page, "b").0,
        crate::common::text_blocks(page)[0].lines.len(),
    )
}

/// The first cell of an `[auto, 1fr]` grid in 200pt is `first` and the second
/// a full-width rect. Returns the `auto` column's width (where the rect
/// starts), the rect's width, and the line count of the text.
fn auto_spans(first: &str) -> (f64, f64, usize) {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        &format!(
            "- type: text\n  {first}\n\
             - type: rect\n  style: {{ borderWidth: 1 }}\n  box: {{ w: \"100%\", h: 10 }}"
        ),
    );
    let (doc, diags) = crate::common::run(&yaml, crate::common::json!({}));
    assert!(diags.is_empty(), "{diags:?}");
    let page = &doc.pages[0];
    let rect = crate::common::rect_shapes(page)[0];
    let lines = crate::common::text_blocks(page)
        .first()
        .map_or(0, |t| t.lines.len());
    (rect.x, rect.w, lines)
}

#[test]
fn an_auto_column_is_as_wide_as_the_longest_paragraph_of_its_spans() {
    for (first, width, lines) in [
        ("spans: [{ text: \"MMMM\" }]", 39.19921875, 1),
        (
            "spans: [{ text: \"MM\" }, { text: \"MM\" }]",
            39.19921875,
            1,
        ),
        (
            "spans: [{ text: \"MM\" }, { text: \"MM\", style: { fontSize: 20 } }]",
            58.798828125,
            1,
        ),
        ("spans: [{ text: \"M\\nMMMM\" }]", 39.19921875, 2),
        (
            "spans: [{ text: \"MMMM\" }]\n  box: { padding: 5 }",
            49.19921875,
            1,
        ),
        (
            "spans: [{ text: \"MMMM\\n\" }, { text: \"M\" }]",
            39.19921875,
            2,
        ),
    ] {
        assert_eq!(auto_spans(first), (width, 200.0 - width, lines), "{first}");
    }
}

#[test]
fn a_container_in_an_auto_column_counts_the_spans_inside_it() {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        "- type: container\n  items:\n    - type: text\n      spans: [{ text: \"MMMM\" }]\n\
         - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 10 }",
    );
    assert_eq!(rects(&yaml)[0].0, 39.19921875);
    let (doc, _) = crate::common::run(&yaml, crate::common::json!({}));
    assert_eq!(crate::common::text_blocks(&doc.pages[0])[0].lines.len(), 1);
}

#[test]
fn an_empty_span_gives_an_auto_column_no_width() {
    let (width, rest, _) = auto_spans("spans: [{ text: \"\" }]");
    assert_eq!((width, rest), (0.0, 200.0));
}

#[test]
fn vertical_spans_give_an_auto_column_no_width() {
    // A vertical text's width follows from its height, so the column takes
    // nothing from it and the text overflows its column, with a warning.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        "- type: text\n  spans: [{ text: \"MMMM\" }]\n  style: { writingMode: vertical_rl }\n\
         - type: rect\n  style: { borderWidth: 1 }\n  box: { w: \"100%\", h: 10 }",
    );
    let (doc, diags) = crate::common::run(&yaml, crate::common::json!({}));
    let rect = crate::common::rect_shapes(&doc.pages[0])[0];
    assert_eq!((rect.x, rect.w), (0.0, 200.0));
    assert_eq!(crate::common::text_blocks(&doc.pages[0])[0].lines.len(), 1);
    let codes: Vec<&str> = diags.iter().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, vec!["vertical_text_overflow"]);
}

#[test]
fn spans_wider_than_the_grid_shrink_to_it_and_wrap() {
    let long = "M".repeat(400);
    let first = format!("spans: [{{ text: \"{long}\" }}]");
    assert_eq!(auto_spans(&first), (200.0, 200.0 - 200.0, 20));
}

#[test]
fn a_spans_cell_measured_to_fit_does_not_break_its_paragraph() {
    // Each input has one paragraph, so it has one line in the column
    // measured for it. Each width is that of the plain input named above it.
    for (first, width) in [
        // `text: "  MM  "`: the spaces at both ends count.
        (
            "spans: [{ text: \"  \" }, { text: \"MM\" }, { text: \"  \" }]",
            32.939453125,
        ),
        // `text: "（見出し）"`, `textSpacingTrim: trim_start`.
        (
            "spans: [{ text: \"（見出し）\" }]\n  style: { textSpacingTrim: trim_start }",
            38.5009765625,
        ),
        // `text: "あ（見出し）"`, `textSpacingTrim: trim_start`.
        (
            "spans: [{ text: \"あ\" }, { text: \"（見出し）\" }]\n  style: { textSpacingTrim: trim_start }",
            48.30078125,
        ),
        // `text: "MMoffice"`, `letterSpacing: 3`.
        (
            "spans: [{ text: \"MM\" }, { text: \"office\" }]\n  style: { letterSpacing: 3 }",
            76.900390625,
        ),
        // `text: "office MM"` with the same box: margin and padding count.
        (
            "spans: [{ text: \"office MM\" }]\n  box: { margin: 4, padding: 6 }",
            75.3173828125,
        ),
    ] {
        assert_eq!(auto_spans(first), (width, 200.0 - width, 1), "{first}");
    }
}

#[test]
fn a_spans_cell_counts_its_min_and_max_width_in_the_auto_column() {
    // The same numbers as `text: "MMMM"` in the same boxes.
    for (first, width, lines) in [
        (
            "spans: [{ text: \"MMMM\" }]\n  box: { minWidth: 60 }",
            60.0,
            1,
        ),
        (
            "spans: [{ text: \"MMMM\" }]\n  box: { maxWidth: 20 }",
            20.0,
            2,
        ),
    ] {
        assert_eq!(auto_spans(first), (width, 200.0 - width, lines), "{first}");
    }
}

#[test]
fn spans_past_the_cap_are_not_measured() {
    // At 0.5pt the capped spans fit the grid, so the column is as wide as
    // exactly `MAX_SPANS` of them: 256 times the 0.489990234375pt of one `M`.
    let spans = vec!["{ text: \"M\" }"; crate::common::MAX_SPANS + 10].join(", ");
    let first = format!("spans: [{spans}]\n  style: {{ fontSize: 0.5 }}");
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        &format!(
            "- type: text\n  {first}\n\
             - type: rect\n  style: {{ borderWidth: 1 }}\n  box: {{ w: \"100%\", h: 10 }}"
        ),
    );
    let (doc, diags) = crate::common::run(&yaml, crate::common::json!({}));
    let codes: Vec<&str> = diags.iter().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, vec!["too_many_spans"]);
    let rect = crate::common::rect_shapes(&doc.pages[0])[0];
    let lines = crate::common::text_blocks(&doc.pages[0])[0].lines.len();
    assert_eq!((rect.x, rect.w, lines), (125.4375, 74.5625, 1));
}

#[test]
fn a_text_with_both_text_and_spans_is_measured_as_its_spans() {
    let first = "text: \"MMMMMMMM\"\n  spans: [{ text: \"MM\" }]";
    assert_eq!(auto_spans(first), (19.599609375, 180.400390625, 1));
}

#[test]
fn a_bound_span_in_a_repeated_cell_is_measured_with_its_own_row() {
    let yaml = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 200, h: 100 }
    items:
      - type: repeat
        data: { key: cards }
        grid: { columns: 1, rows: 2 }
        cell:
          box: { type: grid, columns: ["auto", "1fr"] }
          items:
            - type: text
              spans: [{ data: { key: name } }]
            - type: rect
              style: { borderWidth: 1 }
              box: { w: "100%", h: 10 }
"#;
    let params = crate::common::json!({ "cards": [{ "name": "MMMM" }, { "name": "M" }] });
    let (doc, diags) = crate::common::run(yaml, params);
    assert!(diags.is_empty(), "{diags:?}");
    let page = &doc.pages[0];
    let starts: Vec<f64> = crate::common::rect_shapes(page)
        .iter()
        .map(|r| r.x)
        .collect();
    assert_eq!(starts, vec![39.19921875, 9.7998046875]);
    let lines: Vec<usize> = crate::common::text_blocks(page)
        .iter()
        .map(|t| t.lines.len())
        .collect();
    assert_eq!(lines, vec![1, 1]);
}

/// The diagnostic codes of an `auto` column holding one `spans` text.
fn auto_spans_codes(spans: &str) -> Vec<String> {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, type: grid, columns: [\"auto\", \"1fr\"] }",
        &format!("- type: text\n  spans: [{spans}]"),
    );
    let (_, diags) = crate::common::run(&yaml, crate::common::json!({}));
    diags.iter().map(|d| d.code.as_str().to_string()).collect()
}

#[test]
fn measuring_a_bound_span_without_data_reports_it_once() {
    assert_eq!(
        auto_spans_codes("{ data: { key: nothing } }"),
        vec!["missing_data"]
    );
}

#[test]
fn measuring_a_span_with_an_invalid_link_reports_it_once() {
    assert_eq!(
        auto_spans_codes("{ text: \"M\", link: { url: \"ftp://example.com\" } }"),
        vec!["unsupported_link_scheme"]
    );
}
