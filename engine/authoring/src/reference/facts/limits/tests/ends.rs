//! Each end of each range against the engine: the value at the end works
//! with no warning, and the value past it is not read or warns. Past the few
//! ends listed in [`SILENT`] it is drawn as the end itself or as a key left out.

use super::super::{NEGATIVE, extensions};
use super::cases::{Case, SHIFTS, cases, number_case};
use crate::reference::CATALOG;
use crate::reference::facts::tests::drawing::IMAGE;
use crate::test_support::run;
use serde_json::{Value, json};
use shojiku_diagnostics::Diagnostics;
use std::collections::BTreeSet;

/// What a document warns of when the value at an end is large or small for
/// what it draws, or when its texts use no entry of a long list. None is
/// about the range.
const NOT_THE_RANGE: [&str; 11] = [
    "section_overflow",
    "container_overflow",
    "child_overflow",
    "grid_row_overflow",
    "flex_row_overflow",
    "text_overflow",
    "ruby_overflow",
    "table_too_wide",
    "page_margin_too_large",
    "unused_binding",
    "ruby_base_not_found",
];

/// The ends the engine passes over with no warning: what is drawn past one is
/// the end, or the key left out. Past any other end the engine refuses the
/// value or warns, so a limit written too small fails, even at a key whose
/// value draws nothing.
const SILENT: [(&str, &str); 20] = [
    ("Body.flow.gap", "minimum"),
    ("Item.repeat_flow.gap", "minimum"),
    ("CharGridSpec.charGap", "minimum"),
    ("CharGridSpec.lineGap", "minimum"),
    ("GridSpec.gap", "minimum"),
    ("GridSpec.columnGap", "minimum"),
    ("GridSpec.rowGap", "minimum"),
    ("OptBox.gap", "minimum"),
    ("OptBox.columnGap", "minimum"),
    ("OptBox.rowGap", "minimum"),
    ("GridTrack", "minimum"),
    ("RowSpec.minHeight", "minimum"),
    ("HeaderGroup.span", "minimum"),
    ("OptBox.columnSpan", "minimum"),
    ("OptBox.rowSpan", "minimum"),
    ("TextMark.padding", "minimum"),
    ("Item.text.rubySize", "exclusiveMinimum"),
    ("Item.char_grid.rubySize", "exclusiveMinimum"),
    ("Style.borderRadius", "maximum"),
    ("TextMark.padding", "maximum"),
];

/// What the engine makes of one document.
#[derive(Debug, PartialEq)]
enum Outcome {
    /// The parser refuses it.
    Unread,
    /// The codes about its values that it warns or fails with, and what is
    /// drawn, `null` where it fails.
    Read {
        codes: BTreeSet<String>,
        drawn: Value,
    },
}

impl Outcome {
    fn codes(&self) -> BTreeSet<String> {
        match self {
            Outcome::Unread => BTreeSet::new(),
            Outcome::Read { codes, .. } => codes.clone(),
        }
    }
}

fn params() -> String {
    let row = json!({ "a": "row" });
    json!({ "a": "document", "names": ["a", "b"], "image": IMAGE, "few": [row, row, row] })
        .to_string()
}

pub(super) fn codes_of(source: &str) -> BTreeSet<String> {
    outcome(source).codes()
}

fn outcome(source: &str) -> Outcome {
    if shojiku_core::parse_template(source).is_err() {
        return Outcome::Unread;
    }
    let codes = |diagnostics: &Diagnostics| -> BTreeSet<String> {
        let all = diagnostics.iter();
        all.map(|d| d.code.as_str().to_string()).collect()
    };
    match run(source, &params()) {
        Ok(prepared) => Outcome::Read {
            codes: codes(&prepared.diagnostics)
                .into_iter()
                .filter(|code| !NOT_THE_RANGE.contains(&code.as_str()))
                .collect(),
            drawn: json!(prepared.document),
        },
        Err(diagnostics) => Outcome::Read {
            codes: codes(&diagnostics),
            drawn: Value::Null,
        },
    }
}

/// One end of a range: the last value inside it, and the first one outside.
struct End {
    inside: Value,
    outside: Value,
}

/// The ends `keyword` with `value` puts on a node.
fn end(keyword: &str, value: &Value) -> End {
    let whole = value.is_u64();
    let limit = value.as_f64().expect("an end is a number");
    let number = |n: f64| if whole { json!(n as u64) } else { json!(n) };
    match keyword {
        "minimum" => End {
            inside: value.clone(),
            outside: number(limit - 1.0),
        },
        // The smallest number tried above the end.
        "exclusiveMinimum" => End {
            inside: json!(limit + 0.5),
            outside: value.clone(),
        },
        _ => End {
            inside: value.clone(),
            outside: number(limit + 1.0),
        },
    }
}

/// `value` as a string with its unit, which a length also takes.
fn in_pt(value: &Value) -> Value {
    json!(format!("{value}pt"))
}

/// What is wrong with one end of one case, `None` where nothing is.
fn fault(case: &Case, keyword: &str, end: &End) -> Option<String> {
    let label = format!("`{}` {keyword}", case.node);
    let inside = outcome(&case.at(&end.inside));
    if inside == Outcome::Unread || !inside.codes().is_empty() {
        return Some(format!("{label}: {} gives {inside:?}", end.inside));
    }
    let outside = outcome(&case.at(&end.outside));
    let speaks = outside == Outcome::Unread || !outside.codes().is_empty();
    if !SILENT.contains(&(case.node, keyword)) {
        return (!speaks).then(|| format!("{label}: {} is read with no warning", end.outside));
    }
    if speaks {
        return Some(format!("{label}: {} is not silent", end.outside));
    }
    let held = outside == inside || outside == outcome(&case.unset());
    (!held).then(|| format!("{label}: {} is drawn as it is", end.outside))
}

/// The faults of one end of one case, for the number and, where the key takes
/// a unit, for the same number of `pt`.
fn faults(case: &Case, keyword: &str, end: &End) -> Vec<String> {
    let takes_unit = case
        .middle
        .as_ref()
        .is_some_and(|middle| outcome(&case.at(&in_pt(middle))) != Outcome::Unread);
    let spelled = End {
        inside: in_pt(&end.inside),
        outside: in_pt(&end.outside),
    };
    let with_unit = takes_unit.then(|| fault(case, keyword, &spelled)).flatten();
    fault(case, keyword, end)
        .into_iter()
        .chain(with_unit)
        .collect()
}

#[test]
fn an_end_works_and_the_value_past_it_does_not_act_as_itself() {
    let catalog: Value = serde_json::from_str(CATALOG).expect("the catalog parses");
    let mut wrong = Vec::new();
    let cases = cases();
    let rows = extensions(&catalog);
    for row in &rows {
        if row.keyword == super::super::MAX_CELLS {
            continue;
        }
        let end = end(row.keyword, &row.value);
        let mut tried = 0;
        for case in cases.iter().filter(|case| case.node == row.node) {
            wrong.extend(faults(case, row.keyword, &end));
            tried += 1;
        }
        if tried == 0 {
            wrong.push(format!("`{}` has no document here", row.node));
        }
    }
    for (node, keyword) in SILENT {
        if !rows
            .iter()
            .any(|row| row.node == node && row.keyword == keyword)
        {
            wrong.push(format!("`{node}` {keyword} is listed and is no range"));
        }
    }
    for case in &cases {
        if !rows.iter().any(|row| row.node == case.node) {
            wrong.push(format!("`{}` has a document and no range", case.node));
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

/// A document that does not read the key would pass the test above.
#[test]
fn every_document_draws_a_value_inside_the_range_differently() {
    let mut wrong = Vec::new();
    for case in cases() {
        let Some(middle) = &case.middle else { continue };
        let (written, unset) = (outcome(&case.at(middle)), outcome(&case.unset()));
        if written == Outcome::Unread || written == unset {
            wrong.push(format!(
                "`{}`: {middle} changes nothing: {written:?}",
                case.node
            ));
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

/// The one place listed as negative that nothing draws.
const NOT_DRAWN: &str = "Band.height";

/// The sizes of a body region, which has no room at any of them.
const AS_ZERO: [&str; 2] = ["BoxSpec.w", "BoxSpec.h"];

/// A place listed as negative takes a negative number with no warning, and it
/// does something other than zero does, but for the two in [`AS_ZERO`].
#[test]
fn a_number_listed_as_negative_acts_below_zero() {
    let mut cases = cases();
    cases.extend(SHIFTS.iter().map(number_case));
    let mut wrong = Vec::new();
    for (node, _) in NEGATIVE.iter().filter(|(node, _)| *node != NOT_DRAWN) {
        let mut tried = 0;
        for case in cases.iter().filter(|case| case.node == *node) {
            let (below, zero) = (outcome(&case.at(&json!(-2))), outcome(&case.at(&json!(0))));
            let at_zero = AS_ZERO.contains(node);
            if below == Outcome::Unread || !below.codes().is_empty() || (below == zero) != at_zero {
                wrong.push(format!("`{node}`: -2 gives {below:?}"));
            }
            tried += 1;
        }
        if tried == 0 {
            wrong.push(format!("`{node}` has no document here"));
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

#[test]
fn nothing_draws_the_height_of_a_band() {
    let band = |height: &str| {
        outcome(&format!(
            "sections: {{ header: {{ {height} items: [{{ type: text, text: a }}] }}, body: {{ type: flow, items: [{{ type: text, text: b }}] }} }}"
        ))
    };
    let unset = band("");
    assert_ne!(unset, Outcome::Unread);
    assert_eq!(band("height: -2,"), unset);
    assert_eq!(band("height: 200,"), unset);
}
