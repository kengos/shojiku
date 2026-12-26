//! Style layering into a container cell: the row layer (zebra
//! included) and the column layer are the cell's inherited context, and
//! the cell's own `style` layers on top — mirroring a text column's
//! cascade. The whole order, from the innermost container of the cell to
//! the document defaults, is pinned by one document.

use super::cell_table;
use crate::common::*;

#[test]
fn the_cells_own_style_reaches_its_items() {
    let out = cell_table(
        "minHeight: 20",
        "              style: { fontSize: 24 }\n              items:\n                - { type: text, text: あ }",
        json!([{}]),
    );
    let block = text_blocks(&out.document.pages[0])[0];
    assert_eq!(block.font_size, 24.0);
}

#[test]
fn row_and_column_styles_cascade_into_the_cell() {
    // The ROW layer (zebra included) and the COLUMN layer are the cell's
    // inherited context, exactly as they are for a text column: the
    // first column inherits the row's fontSize, the second overrides it
    // with its own.
    let out = run_full(
        r##"
page: { margin: 0 }
defaults: { style: { fontFamily: biz-ud-gothic, fontSize: 10 } }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 400, h: 700 }
    items:
      - type: table
        data: { key: rows }
        style: { borderWidth: 0 }
        row:
          minHeight: 20
          style: { fontSize: 18 }
        columns:
          - width: 100
            cell:
              items:
                - { type: text, text: あ }
          - width: 100
            style: { fontSize: 24 }
            cell:
              items:
                - { type: text, text: い }
"##,
        json!({ "rows": [{}] }),
    );
    let sizes: Vec<f64> = text_blocks(&out.document.pages[0])
        .iter()
        .map(|b| b.font_size)
        .collect();
    assert_eq!(sizes, vec![18.0, 24.0], "row layer then column override");
}

/// A text in a container in a table cell, the table itself in a container,
/// with every layer above the text setting its own `fontSize`. `removed`
/// layers set none.
fn size_without(removed: &[&str]) -> f64 {
    let size = |layer: &str, font_size: u32| {
        if removed.contains(&layer) {
            String::from("{}")
        } else {
            format!("{{ fontSize: {font_size} }}")
        }
    };
    let yaml = format!(
        r#"
page: {{ margin: 0 }}
defaults: {{ style: {{ fontFamily: biz-ud-gothic, fontSize: 18 }} }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 400, h: 700 }}
    items:
      - type: container
        style: {outer}
        items:
          - type: table
            data: {{ key: rows }}
            style: {table}
            row: {{ minHeight: 20, style: {row} }}
            columns:
              - width: 200
                style: {column}
                cell:
                  style: {cell}
                  items:
                    - type: container
                      style: {inner}
                      items:
                        - {{ type: text, text: あ }}
"#,
        outer = size("outer", 16),
        table = size("table", 14),
        row = size("row", 13),
        column = size("column", 12),
        cell = size("cell", 9),
        inner = size("inner", 8),
    );
    let out = run_full(&yaml, json!({ "rows": [{}] }));
    let blocks = text_blocks(&out.document.pages[0]);
    assert_eq!(blocks.len(), 1);
    blocks[0].font_size
}

#[test]
fn a_cell_text_takes_the_nearest_layer_that_sets_the_property() {
    // The Designer walks the same layers in the same order to show the
    // value in effect (gui/designer/src/toolbar/cascade.ts, tested with the
    // same sizes in effective.test.ts). A change of the order here has to be
    // made there too.
    let layers = ["inner", "cell", "column", "row", "table", "outer"];
    let sizes: Vec<f64> = (0..=layers.len())
        .map(|count| size_without(&layers[..count]))
        .collect();
    assert_eq!(sizes, vec![8.0, 9.0, 12.0, 13.0, 14.0, 16.0, 18.0]);
}
