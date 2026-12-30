//! A table's own layers. The page is one table, in a container or directly in
//! the flow body, which lay it out by code of their own: a group row, a label
//! row and two body rows of one height, two columns each. The second column and
//! the second group are the ones under test. A rule matches the first body row;
//! `alternateStyle` is on the second.

use super::super::super::surfaces;
use super::super::super::tests::drawing::{IMAGE, TEXT, items_of};
use super::*;
use Layer::{Defaults, Header, Outer, Row, Table};
use serde_json::json;
use shojiku_core::facts::ColumnContent;
use std::cell::RefCell;
use std::collections::BTreeMap;

/// Where the table is: in a container, which is the one slot of the layer
/// `outer` here, or directly in the flow body, where nothing is outside it but
/// the document's style.
#[derive(Clone, Copy, PartialEq)]
enum Placed {
    InAContainer,
    InTheFlow,
}

use Placed::{InAContainer, InTheFlow};

impl Placed {
    /// Where the table starts: the page margin, and the container's padding.
    fn left(self) -> f64 {
        match self {
            InAContainer => 45.0,
            InTheFlow => 25.0,
        }
    }
}

/// The widths of the two columns together.
fn total((width, _): (f64, f64)) -> f64 {
    width * 2.0
}

/// A cell's size: narrow and tall for horizontal text, so its lines wrap and
/// leave room; short and wide for vertical text, for the same reason; and too
/// short for its lines where the key is about that.
fn cell(sample: &Sample) -> (f64, f64) {
    match (sample.vertical, sample.key) {
        (true, _) => (150.0, 48.0),
        (_, StyleKey::TextOverflow) => (48.0, 30.0),
        _ => (48.0, 130.0),
    }
}

/// One place a table's style is written, and what it is in the fact table.
struct Styled {
    surface: Surface,
    /// Its slot in the page below.
    slot: &'static str,
    /// The rows and the pieces of a row it draws, or its cells do.
    parts: &'static [(Part, usize, Piece)],
}

/// The part of a row that is compared.
#[derive(Clone, Copy)]
enum Piece {
    Whole,
    Band,
    SecondCell,
}

use Piece::{Band, SecondCell, Whole};

const LABEL: (Part, usize, Piece) = (Part::Label, 1, SecondCell);

const STYLED: [Styled; 9] = [
    Styled {
        surface: Surface::Header,
        slot: "header",
        parts: &[(Part::Own, 1, Whole)],
    },
    Styled {
        surface: Surface::HeaderGroup,
        slot: "group",
        parts: &[(Part::Own, 0, SecondCell)],
    },
    Styled {
        surface: Surface::Row,
        slot: "row",
        parts: &[(Part::Own, 2, Band), (Part::Body, 2, SecondCell)],
    },
    Styled {
        surface: Surface::RowLayer,
        slot: "alternate",
        parts: &[(Part::Own, 3, Band), (Part::Body, 3, SecondCell)],
    },
    Styled {
        surface: Surface::RowLayer,
        slot: "rule",
        parts: &[(Part::Own, 2, Band), (Part::Body, 2, SecondCell)],
    },
    Styled {
        surface: Surface::Column(ColumnContent::Text),
        slot: "column",
        parts: &[(Part::Body, 2, SecondCell), LABEL],
    },
    Styled {
        surface: Surface::Column(ColumnContent::QrCode),
        slot: "column",
        parts: &[(Part::Own, 2, SecondCell), LABEL],
    },
    Styled {
        surface: Surface::Column(ColumnContent::Image),
        slot: "column",
        parts: &[(Part::Own, 2, SecondCell), LABEL],
    },
    Styled {
        surface: Surface::Column(ColumnContent::Cell),
        slot: "column",
        parts: &[(Part::Content, 2, SecondCell), LABEL],
    },
];

/// What the second column holds.
fn second_column(surface: Surface, vertical: bool) -> String {
    let content = match surface {
        Surface::Column(content) => content,
        _ => ColumnContent::Text,
    };
    let (w, h) = if vertical { (120, 40) } else { (40, 90) };
    match content {
        ColumnContent::Text => "data: { key: text }".to_string(),
        ColumnContent::QrCode => "type: qr_code, data: { key: code }".to_string(),
        ColumnContent::Image => "type: image, data: { key: image }".to_string(),
        ColumnContent::Cell => format!(
            "cell: {{ items: [{{ type: text, text: {TEXT}, box: {{ w: {w}, h: {h} }} }}] }}"
        ),
    }
}

/// The surfaces this suite draws.
pub(super) fn surfaces() -> impl Iterator<Item = Surface> {
    STYLED.iter().map(|styled| styled.surface)
}

/// The style each slot writes, whether the slots write theirs through a named
/// style, and where the table is.
struct Writes {
    styles: BTreeMap<String, String>,
    named: bool,
    placed: Placed,
}

impl Writes {
    /// `style: { … }`, or `styleNames: [slot]`, under the keys a slot has.
    fn at(&self, slot: &str) -> String {
        let (style, names) = match slot {
            "alternate" => ("alternateStyle", "alternateStyleNames"),
            _ => ("style", "styleNames"),
        };
        match self.styles.get(slot) {
            None => String::new(),
            Some(_) if self.named => format!("{names}: [{slot}],"),
            Some(written) => format!("{style}: {{ {written} }},"),
        }
    }

    /// The registry the named slots read.
    fn registry(&self) -> String {
        let entries = self
            .styles
            .iter()
            .map(|(slot, written)| format!("{slot}: {{ {written} }}"));
        entries.collect::<Vec<_>>().join(", ")
    }
}

/// The four rows of the table, each as its shapes without the grid.
fn rows(surface: Surface, sample: &Sample, writes: &Writes) -> Vec<Vec<Value>> {
    let (width, height) = cell(sample);
    let mode = if sample.vertical {
        "writingMode: vertical_rl,"
    } else {
        ""
    };
    let root = writes.styles.get("defaults").cloned().unwrap_or_default();
    let table = format!(
        "{{ type: table, data: {{ key: rows }}, {table}
          header: {{ {header} height: {height} }},
          headerGroups: [{{ label: x, span: 1 }}, {{ {group} label: {TEXT}, span: 1 }}],
          row: {{ {row} {alternate} height: {height},
            conditionalStyles: [{{ {rule} when: {{ key: first }} }}] }},
          columns: [{{ label: x, data: {{ key: x }}, width: {width} }},
            {{ {column} label: {TEXT}, {content}, width: {width} }}] }}",
        table = writes.at("table"),
        header = writes.at("header"),
        group = writes.at("group"),
        row = writes.at("row"),
        alternate = writes.at("alternate"),
        rule = writes.at("rule"),
        column = writes.at("column"),
        content = second_column(surface, sample.vertical),
    );
    let item = match writes.placed {
        InAContainer => format!(
            "{{ type: container, box: {{ padding: 20 }}, {outer} items: [{table}] }}",
            outer = writes.at("outer"),
        ),
        InTheFlow => table,
    };
    let source = format!(
        "defaults: {{ style: {{ {mode} {root} }} }}
styles: {{ {registry} }}
sections:
  body:
    type: flow
    items:
      - {item}
",
        registry = writes.registry(),
    );
    let row = |first: bool| json!({ "x": "x", "text": TEXT, "code": "a", "image": IMAGE, "first": first });
    let params = json!({ "rows": [row(true), row(false)] });
    let left = writes.placed.left();
    split(&items_of(&source, &params), (width, height), left)
}

/// Cuts the page at each row's grid: its outline, then the line between the
/// two columns. What stands left of the table, which starts at `from`, is the
/// container's own.
fn split(items: &[Value], size: (f64, f64), from: f64) -> Vec<Vec<Value>> {
    let line = from + size.0;
    let outline = |item: &Value| {
        item["kind"] == "rect" && item["fill"].is_null() && item["w"] == json!(total(size))
    };
    let separator =
        |item: &Value| item["kind"] == "line" && item["x1"] == line && item["x2"] == line;
    let mut rows = vec![Vec::new()];
    let mut rest = items.iter().filter(|item| left(item) > from - 3.0);
    while let Some(item) = rest.next() {
        if outline(item) && rest.clone().next().is_some_and(separator) {
            rest.next();
            rows.push(Vec::new());
        } else {
            rows.last_mut().expect("a row").push(item.clone());
        }
    }
    assert_eq!(rows.pop(), Some(Vec::new()), "nothing follows the last row");
    assert_eq!(rows.len(), 4, "a group row, a label row and two body rows");
    rows
}

/// The leftmost x of a shape.
fn left(item: &Value) -> f64 {
    let lines = item["lines"].as_array().into_iter().flatten();
    let xs = lines.map(|line| &line["x"]);
    [&item["x"], &item["x1"]]
        .into_iter()
        .chain(xs)
        .filter_map(Value::as_f64)
        .fold(f64::INFINITY, f64::min)
}

/// One piece of a row of a table that starts at `from`. The first cell is a
/// lone `x`, which stands between the band and the second cell.
fn piece(row: &[Value], piece: Piece, size: (f64, f64), from: f64) -> Vec<Value> {
    let second = |item: &&Value| left(item) > from + size.0 - 3.0;
    let first = row
        .iter()
        .position(|item| item["kind"] == "text" && !second(&item))
        .expect("the first cell's text");
    match piece {
        Whole => row.to_vec(),
        Band => row[..first].to_vec(),
        SecondCell => row[first..].iter().filter(second).cloned().collect(),
    }
}

/// The slots of the layers `styled` is not itself. A table in the flow body has
/// no slot for `outer`.
fn slots(styled: &Styled, placed: Placed) -> Vec<(Layer, &'static str)> {
    [
        (Header, "header"),
        (Row, "row"),
        (Table, "table"),
        (Outer, "outer"),
        (Defaults, "defaults"),
    ]
    .into_iter()
    .filter(|(_, slot)| *slot != styled.slot)
    .filter(|(layer, _)| placed == InAContainer || *layer != Outer)
    .collect()
}

/// A value on each slot, over what the surface itself needs, for a table in a
/// container.
fn writes(styled: &Styled, sample: &Sample, at: &[At<'_>], named: bool) -> Writes {
    let slots = at.iter().map(|(slot, _)| *slot).chain([styled.slot]);
    let styles = slots
        .map(|slot| {
            let needed = if slot == styled.slot { sample.with } else { "" };
            (slot.to_string(), style_at(slot, needed, sample, at))
        })
        .filter(|(_, style)| !style.is_empty())
        .collect();
    Writes {
        styles,
        named,
        placed: InAContainer,
    }
}

/// The initial value of `verticalAlign` in a table is `middle`.
fn in_a_table(sample: Sample) -> Sample {
    match sample.key {
        StyleKey::VerticalAlign => Sample {
            nearer: Initial("middle"),
            ..sample
        },
        _ => sample,
    }
}

/// The page with a value on each slot, and the pages drawn so far: the parts
/// of a surface ask for the same ones.
struct Drawn<'a> {
    styled: &'a Styled,
    sample: &'a Sample,
    placed: Placed,
    pages: RefCell<BTreeMap<String, Vec<Vec<Value>>>>,
}

impl Drawn<'_> {
    fn rows(&self, at: &[At<'_>], named: bool) -> Vec<Vec<Value>> {
        let draw = || {
            let placed = self.placed;
            let writes = Writes {
                placed,
                ..writes(self.styled, self.sample, at, named)
            };
            rows(self.styled.surface, self.sample, &writes)
        };
        let mut pages = self.pages.borrow_mut();
        pages
            .entry(format!("{at:?} {named}"))
            .or_insert_with(draw)
            .clone()
    }

    fn part(&self, at: &[At<'_>], named: bool, part: Part) -> Vec<Value> {
        let (_, row, which) = self
            .styled
            .parts
            .iter()
            .find(|(p, ..)| *p == part)
            .expect("a part");
        let from = self.placed.left();
        piece(&self.rows(at, named)[*row], *which, cell(self.sample), from)
    }
}

/// Runs `check` on every surface in `on` with every key's sample, in a table
/// placed so.
fn each(on: &[&str], placed: Placed, check: impl Fn(&Drawn<'_>, &mut Vec<String>)) {
    let mut wrong = Vec::new();
    for sample in SAMPLES.map(in_a_table) {
        for styled in STYLED.iter().filter(|styled| on.contains(&styled.slot)) {
            let drawn = Drawn {
                styled,
                sample: &sample,
                placed,
                pages: RefCell::default(),
            };
            check(&drawn, &mut wrong);
        }
    }
    assert!(wrong.is_empty(), "{} {wrong:#?}", wrong.len());
}

/// A key the surface takes changes one of its parts, and each part reads the
/// listed layers in order and no other; a key it does not take changes nothing
/// on the page. The table in a container has a slot for every layer of a row,
/// so every row is held there; the one in the flow body is held on the layers
/// it has.
fn reads_the_listed_layers(drawn: &Drawn<'_>, wrong: &mut Vec<String>) {
    let Drawn {
        styled,
        sample,
        placed,
        ..
    } = *drawn;
    let (surface, key) = (styled.surface, sample.key);
    let slots = slots(styled, placed);
    if placed == InAContainer {
        let parts: Vec<Part> = styled.parts.iter().map(|(part, ..)| *part).collect();
        rows_are_drawn((surface, key), &parts, &slots, wrong);
    }
    if !facts::takes(surface, key) {
        if drawn.rows(&[], false) != drawn.rows(&[(styled.slot, sample.value)], false) {
            wrong.push(format!("{} takes {key:?}", styled.slot));
        }
        return;
    }
    let mut read = false;
    for (part, ..) in styled.parts {
        let draw = |at: &[At<'_>]| drawn.part(at, false, *part);
        read |= check_part((surface, sample, *part), styled.slot, &slots, &draw, wrong);
    }
    if !read {
        wrong.push(format!("{} ignores {key:?}", styled.slot));
    }
}

#[test]
fn the_header_rows_read_the_listed_layers_in_order_and_no_other() {
    each(&["header", "group"], InAContainer, reads_the_listed_layers);
}

#[test]
fn the_body_row_and_the_layers_over_it_read_the_listed_layers_in_order_and_no_other() {
    const ROWS: [&str; 3] = ["row", "alternate", "rule"];
    each(&ROWS, InAContainer, reads_the_listed_layers);
}

#[test]
fn a_column_reads_the_listed_layers_in_order_and_no_other() {
    each(&["column"], InAContainer, reads_the_listed_layers);
}

/// A table directly in the flow body is laid out by other code than one in a
/// container, and reads the same layers.
#[test]
fn the_header_rows_of_a_table_in_the_flow_body_read_the_same_layers() {
    each(&["header", "group"], InTheFlow, reads_the_listed_layers);
}

#[test]
fn the_body_row_and_the_layers_over_it_in_the_flow_body_read_the_same_layers() {
    const ROWS: [&str; 3] = ["row", "alternate", "rule"];
    each(&ROWS, InTheFlow, reads_the_listed_layers);
}

#[test]
fn a_column_of_a_table_in_the_flow_body_reads_the_same_layers() {
    each(&["column"], InTheFlow, reads_the_listed_layers);
}

/// A layer is its `style` and its `styleNames`: a value in either draws the
/// same, except where `NAME_MISSES` says otherwise.
#[test]
fn a_named_style_reads_like_an_inline_one() {
    const ALL: [&str; 6] = ["header", "group", "row", "alternate", "rule", "column"];
    each(&ALL, InAContainer, |drawn, wrong| {
        let Drawn { styled, sample, .. } = *drawn;
        if !facts::takes(styled.surface, sample.key) {
            return;
        }
        let layers = slots(styled, InAContainer).into_iter();
        let layers = layers.map(|(_, slot)| slot);
        // `defaults` has no `styleNames`.
        let named = layers
            .filter(|slot| *slot != "defaults")
            .chain([styled.slot]);
        for slot in named {
            for (part, ..) in styled.parts {
                let at = [(slot, sample.value)];
                let same = drawn.part(&at, true, *part) == drawn.part(&at, false, *part);
                if same == NAME_MISSES.contains(&(slot, sample.key, *part)) {
                    wrong.push(format!("{slot} {:?} {part:?}: {same}", sample.key));
                }
            }
        }
    });
}

/// A slot, a key and a part that reads the key from the slot's `style` and not
/// from its `styleNames`. A label takes a column's `textAlign` from the inline
/// style alone, so the column's named styles move its cells and not its label.
const NAME_MISSES: [(&str, StyleKey, Part); 1] = [("column", StyleKey::TextAlign, Part::Label)];

/// Writing `middle` for a `verticalAlign`, and `#ededed` for the fill of a
/// header row, draws what leaving the key out draws. A header group paints its
/// own fill over the band of the same colour, so it has one shape more.
#[test]
fn middle_and_the_fill_of_a_header_draw_what_an_unset_key_draws() {
    let middle = SAMPLES
        .map(in_a_table)
        .into_iter()
        .nth(5)
        .expect("a sample");
    assert_eq!(middle.key, StyleKey::VerticalAlign);
    let fill = sample(StyleKey::BackgroundColor, "\"#ededed\"", Other(""));
    let page = |styled: &Styled, sample: &Sample, at: &[At<'_>]| {
        rows(styled.surface, sample, &writes(styled, sample, at, false))
    };
    for styled in &STYLED {
        let unset = page(styled, &middle, &[]);
        assert_eq!(unset, page(styled, &middle, &[(styled.slot, "middle")]));
    }
    let [header, group, ..] = &STYLED;
    let unset = page(header, &fill, &[]);
    assert_eq!(unset, page(header, &fill, &[("header", "\"#ededed\"")]));
    let written = page(group, &fill, &[("group", "\"#ededed\"")]);
    let mut own = written[0].clone();
    let over: Vec<Value> = own
        .extract_if(.., |item| item["w"] == 48.0 && item["kind"] == "rect")
        .collect();
    assert_eq!(own, unset[0]);
    assert_eq!(over.len(), 1);
    assert_eq!(over[0]["fill"], own[0]["fill"], "the band and the group");
}

/// A cell and a label of vertical text stay at the top of the row, whatever
/// layer writes a `verticalAlign`.
#[test]
fn vertical_text_in_a_table_ignores_the_vertical_alignment() {
    let turned = || Sample {
        vertical: true,
        ..in_a_table(sample(StyleKey::VerticalAlign, "bottom", Other("top")))
    };
    let text = |styled: &&Styled| !matches!(styled.surface, Surface::Column(content) if content != ColumnContent::Text);
    for styled in STYLED.iter().filter(text) {
        let sample = turned();
        let page =
            |at: &[At<'_>]| rows(styled.surface, &sample, &writes(styled, &sample, at, false));
        let layers = slots(styled, InAContainer).into_iter();
        for (_, slot) in layers.chain([(Table, styled.slot)]) {
            assert_eq!(page(&[]), page(&[(slot, "bottom")]), "{slot}");
        }
    }
}

/// An `opacity` without a fill or a border fades nothing exactly where the
/// catalog says it reaches the fill and the border alone: on a body row, on a
/// layer over it and on a column of QR codes, as the cells and the codes stay
/// opaque. It fades the content of every other surface that takes it.
#[test]
fn an_opacity_leaves_the_cells_opaque_exactly_where_it_is_marked() {
    let faded = sample(StyleKey::Opacity, "0.5", Initial("1"));
    let mut opaque = Vec::new();
    for styled in &STYLED {
        let page = |at: &[At<'_>]| rows(styled.surface, &faded, &writes(styled, &faded, at, false));
        let taken = facts::takes(styled.surface, StyleKey::Opacity);
        let same = page(&[]) == page(&[(styled.slot, faded.value)]);
        let marked = surfaces::words(styled.surface)
            .into_iter()
            .any(|word| word == ("x-shojiku-decoration-only", json!(["opacity"])));
        assert_eq!(taken && same, marked, "{:?}", styled.surface);
        if marked {
            opaque.push(styled.surface);
        }
    }
    let row = [Surface::Row, Surface::RowLayer, Surface::RowLayer];
    let codes = [Surface::Column(ColumnContent::QrCode)];
    assert_eq!(opaque, [&row[..], &codes].concat());
}
