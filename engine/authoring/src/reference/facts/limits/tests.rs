//! The ranges and counts against the engine: what it does at each end and
//! past it (`ends`, over the documents of `cases`), and the grids whose two
//! counts are held together.

use super::*;

mod cases;
mod ends;

/// The codes the engine warns with for a grid of `columns` by `rows`.
fn grid_codes(node: &str, columns: usize, rows: usize) -> BTreeSet<String> {
    let item = match node {
        "GridSpec" => format!(
            "{{ type: repeat, data: {{ key: few }}, grid: {{ columns: {columns}, rows: {rows} }}, cell: {{ items: [{{ type: rect, box: {{ w: 1, h: 1 }} }}] }} }}"
        ),
        "CharGridSpec" => format!(
            "{{ type: char_grid, text: a, grid: {{ charsPerLine: {columns}, lines: {rows}, cellSize: 1 }} }}"
        ),
        _ => panic!("`{node}` has no document here"),
    };
    ends::codes_of(&format!(
        "sections: {{ body: {{ type: flow, items: [{item}] }} }}"
    ))
}

/// A grid may have as many cells as its `max`, whichever way they are laid
/// out, and one row more is cut with a warning.
#[test]
fn a_grid_is_cut_past_its_cells_and_not_at_them() {
    for (node, _, most) in CELLS {
        for columns in [2, most / 2] {
            let rows = most / columns;
            assert_eq!(columns * rows, most, "{node}");
            assert_eq!(grid_codes(node, columns, rows), BTreeSet::new(), "{node}");
            let clamped = match node {
                "GridSpec" => "imposition_grid_clamped",
                _ => "char_grid_clamped",
            };
            let over = grid_codes(node, columns, rows + 1);
            assert_eq!(over, BTreeSet::from([clamped.to_string()]), "{node}");
        }
    }
}

/// Each end is written once, whether a table has it or the walk that finds the
/// lengths writes it.
#[test]
fn every_length_has_one_lower_end_and_one_upper_end() {
    let catalog: Value =
        serde_json::from_str(crate::reference::CATALOG).expect("the catalog parses");
    let rows = extensions(&catalog);
    let nodes = lengths::nodes(&catalog);
    assert!(nodes.len() > NEGATIVE.len());
    for node in nodes {
        let ends = |keywords: &[&str]| {
            rows.iter()
                .filter(|row| row.node == node && keywords.contains(&row.keyword))
                .count()
        };
        assert_eq!(ends(&["minimum", "exclusiveMinimum"]), 1, "`{node}`");
        assert_eq!(ends(&["maximum"]), 1, "`{node}`");
    }
}

/// The JSON types a keyword holds, as `type` names them.
fn held_by(keyword: &str) -> &'static [&'static str] {
    match keyword {
        "maxItems" => &["array"],
        "maxProperties" => &["object"],
        "maxLength" => &["string"],
        _ => &["number", "integer"],
    }
}

/// Every type a value of `node` can have, through what it refers to.
fn types_of(catalog: &Value, node: &Value, out: &mut BTreeSet<String>) {
    match &node["type"] {
        Value::Array(many) => out.extend(many.iter().filter_map(Value::as_str).map(str::to_string)),
        one => out.extend(one.as_str().map(str::to_string)),
    }
    let target = node["$ref"]
        .as_str()
        .and_then(|reference| catalog.pointer(reference.trim_start_matches('#')));
    let forms = ["anyOf", "oneOf"]
        .iter()
        .filter_map(|word| node[*word].as_array())
        .flatten();
    for arm in target.into_iter().chain(forms) {
        types_of(catalog, arm, out);
    }
}

/// A validator passes over a keyword on a value of another type, so one
/// written for the wrong type would hold nothing.
#[test]
fn every_keyword_is_on_a_node_of_the_type_it_holds() {
    let catalog: Value =
        serde_json::from_str(crate::reference::CATALOG).expect("the catalog parses");
    let mut defs = catalog["$defs"].as_object().expect("$defs").clone();
    for row in extensions(&catalog) {
        if row.keyword == MAX_CELLS {
            continue;
        }
        let node = crate::reference::address::locate(&mut defs, &row.node).expect("a node");
        let mut types = BTreeSet::new();
        types_of(&catalog, node, &mut types);
        assert!(
            held_by(row.keyword)
                .iter()
                .any(|held| types.contains(*held)),
            "`{}` {} is on {types:?}",
            row.node,
            row.keyword
        );
    }
}

/// The one count the engine holds to the document (a table's columns) and not
/// to a number of its own.
#[test]
fn only_a_header_groups_span_states_no_most() {
    let open: Vec<&str> = super::FROM_ONE
        .iter()
        .filter(|(_, most)| most.is_none())
        .map(|(node, _)| *node)
        .collect();
    assert_eq!(open, ["HeaderGroup.span"]);
}
