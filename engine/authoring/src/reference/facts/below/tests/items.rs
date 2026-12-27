//! An item, a span and a mark: each in a container, with the document's style
//! outside it.

use super::super::super::surfaces::styled_nodes;
use super::super::super::tests::drawing::{TEXT, Written, item, shapes};
use super::*;
use Layer::{Defaults, Outer, TextItem};

/// Where the item starts: the page margin and the container's padding.
const LEFT: f64 = 45.0;

/// What the item draws: the page without the container's own shapes, from
/// inside its clip where it has one.
fn inside(page: &Value) -> Vec<Value> {
    let items = page[0]["items"].as_array().expect("a page of shapes");
    let own = |item: &Value| item["x"].as_f64().is_some_and(|x| x < LEFT - 3.0);
    let opened = items.iter().flat_map(|item| match &item["items"] {
        Value::Array(inner) if own(item) => inner.clone(),
        _ => vec![item.clone()],
    });
    opened.filter(|item| !own(item)).collect()
}

/// What else the style of `node` needs. The border pattern of a table shows on
/// a border with sides only, and the lines of a text leave room to move in at
/// a smaller line height.
fn on(node: &str, sample: Sample) -> Sample {
    let with = match (node, sample.key) {
        ("Item.table", StyleKey::BorderStyle) => "borderWidth: { bottom: 2 }",
        ("Item.text" | "Item.page_number", StyleKey::VerticalAlign) => "lineHeight: 1",
        _ => sample.with,
    };
    Sample { with, ..sample }
}

/// These have only the document's style outside them: a page number is drawn in
/// a band alone, and `repeat_flow` in the page body alone.
const NOT_IN_A_CONTAINER: [&str; 2] = ["Item.page_number", "ContainerItem"];

#[test]
fn an_item_reads_the_listed_layers_in_order_and_no_other() {
    let mut wrong = Vec::new();
    for (node, surface) in styled_nodes() {
        if !matches!(surface, Surface::Item(_)) {
            continue;
        }
        let contained = !NOT_IN_A_CONTAINER.contains(&node.as_str());
        let slots: &[(Layer, &str)] = if contained {
            &[(Outer, "outer"), (Defaults, "defaults")]
        } else {
            &[(Defaults, "defaults")]
        };
        for sample in SAMPLES {
            let sample = on(&node, sample);
            let draw = |at: &[At<'_>]| {
                let style = |slot: &str| style_at(slot, "", &sample, at);
                let styled = style_at("own", sample.with, &sample, at);
                let written = Written {
                    style: &styled,
                    vertical: sample.vertical,
                    ..Written::default()
                };
                let mut page = item(&node, written);
                if contained {
                    let outer = style("outer");
                    page = format!(
                        "{{ type: container, box: {{ padding: 20 }}, style: {{ {outer} }}, items: [{page}] }}"
                    );
                }
                let page = shapes(&node, &page, &style("defaults"));
                if contained { inside(&page) } else { vec![page] }
            };
            let taken = facts::takes(surface, sample.key);
            let read = taken
                && check_part(
                    (surface, &sample, Part::Own),
                    "own",
                    slots,
                    &draw,
                    &mut wrong,
                );
            if taken != read {
                wrong.push(format!("`{node}` ignores {:?}", sample.key));
            }
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// The pieces of a shape that a part draws.
type ReadBy = fn(&Value) -> Vec<Value>;

/// A span reads its text item before anything outside that item, and an oval
/// around a text reads its own style alone.
#[test]
fn a_span_and_a_mark_read_the_listed_layers_in_order_and_no_other() {
    const SPAN: &str = "spans: [{ text: TEXT, style: { OWN } }]";
    const MARK: &str = "text: TEXT, mark: { style: { OWN } }";
    let slots = [(TextItem, "text"), (Outer, "outer"), (Defaults, "defaults")];
    let mut wrong = Vec::new();
    let places: [(Surface, Part, &str, &str, ReadBy); 2] = [
        (Surface::Span, Part::Run, SPAN, "text", runs),
        (Surface::Mark, Part::Own, MARK, "path", |path| {
            vec![path.clone()]
        }),
    ];
    for (surface, part, content, kind, read_by) in places {
        for sample in SAMPLES {
            let draw = |at: &[At<'_>]| {
                let style = |slot: &str, needed: &str| style_at(slot, needed, &sample, at);
                let mode = if sample.vertical {
                    "writingMode: vertical_rl"
                } else {
                    ""
                };
                let content = content
                    .replace("OWN", &style("own", sample.with))
                    .replace("TEXT", TEXT);
                let page = format!(
                    "{{ type: container, box: {{ padding: 20 }}, style: {{ {} }}, items: [{{ type: text, {content}, box: {{ w: 40, h: 40 }}, style: {{ {} }} }}] }}",
                    style("outer", ""),
                    style("text", ""),
                );
                let page = shapes("Item.container", &page, &style("defaults", mode));
                let drawn = inside(&page);
                drawn
                    .iter()
                    .filter(|item| item["kind"] == kind)
                    .flat_map(read_by)
                    .collect()
            };
            let taken = facts::takes(surface, sample.key);
            let read = check_part((surface, &sample, part), "own", &slots, &draw, &mut wrong);
            if taken != read {
                wrong.push(format!("{surface:?} {:?}: taken {taken}", sample.key));
            }
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

/// The runs of a text, without what the text item says about the whole block.
fn runs(text: &Value) -> Vec<Value> {
    let lines = text["lines"].as_array().into_iter().flatten();
    lines
        .flat_map(|line| line["runs"].as_array().into_iter().flatten().cloned())
        .collect()
}

/// What is outside an item, from the inside out: here a table column's `cell`,
/// the column, the row, the table and two containers. Only the shapes of the
/// text are compared, as the others paint fills and borders of their own.
#[test]
fn the_outer_layer_runs_from_the_inside_out_through_a_table_cell() {
    let slots = [
        (Outer, "cell"),
        (Outer, "column"),
        (Outer, "row"),
        (Outer, "table"),
        (Outer, "near"),
        (Outer, "far"),
        (Defaults, "defaults"),
    ];
    let surface = Surface::Item(shojiku_core::ItemKind::Text);
    let mut wrong = Vec::new();
    let mut read = 0;
    for sample in SAMPLES {
        let sample = on("Item.text", sample);
        let draw = |at: &[At<'_>]| {
            let style = |slot: &str| style_at(slot, "", &sample, at);
            let mode = if sample.vertical {
                "writingMode: vertical_rl"
            } else {
                ""
            };
            let page = format!(
                "{{ type: container, style: {{ {far} }}, items: [{{ type: container, style: {{ {near} }}, items: [{{
                  type: table, data: {{ key: rows }}, style: {{ {table} }}, row: {{ height: 60, style: {{ {row} }} }},
                  columns: [{{ width: 50, style: {{ {column} }},
                    cell: {{ style: {{ {cell} }}, items: [{{ type: text, text: {TEXT}, box: {{ w: 40, h: 40 }}, style: {{ {own} }} }}] }} }}] }}] }}] }}",
                far = style("far"),
                near = style("near"),
                table = style("table"),
                row = style("row"),
                column = style("column"),
                cell = style("cell"),
                own = style_at("own", sample.with, &sample, at),
            );
            let page = shapes(
                "Item.container",
                &page,
                &style_at("defaults", mode, &sample, at),
            );
            texts(&page[0]["items"])
        };
        read += usize::from(check_part(
            (surface, &sample, Part::Own),
            "own",
            &slots,
            &draw,
            &mut wrong,
        ));
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
    assert_eq!(
        read, 17,
        "the inherited keys, verticalAlign, textDecoration and opacity"
    );
}

/// The texts of a page, those inside a clip too.
fn texts(items: &Value) -> Vec<Value> {
    let items = items.as_array().into_iter().flatten();
    items
        .flat_map(|item| match item["kind"].as_str() {
            Some("text") => vec![item.clone()],
            _ => texts(&item["items"]),
        })
        .collect()
}
