//! Every length and every number of points either stops at zero or is listed
//! as one that may be negative, and every length says the size past which the
//! engine drops it. What the engine does at each end is in
//! `facts/limits/tests/ends.rs`.

use super::super::{catalog, defs};
use super::places::{Place, Within, all_arms, places};
use crate::reference::facts::limits::NEGATIVE;
use serde_json::{Map, Value};
use std::collections::BTreeSet;

/// The places whose number is neither: a count, a share, a fraction, a
/// multiple, or a value of the data.
const NOT_POINTS: [&str; 25] = [
    "CharGridSpec.charsPerLine",
    "CharGridSpec.lines",
    "GridSpec.columns",
    "GridSpec.rows",
    "HeaderGroup.span",
    "LineStyle.opacity",
    "MarkBinding.equals",
    "OptBox.columnSpan",
    "OptBox.columns",
    "OptBox.flexGrow",
    "OptBox.rowSpan",
    "OptBox.rows",
    "Schema.enum[]",
    "Schema.maxItems",
    "Schema.maxLength",
    "Schema.maximum",
    "Schema.minItems",
    "Schema.minLength",
    "Schema.minimum",
    "Schema.precision",
    "Style.lineHeight",
    "Style.opacity",
    "Template.version",
    "TextCombineUpright.digits",
    "VisibleBinding.equals",
];

/// What a reader of the catalog meets on the way to the number at one place.
struct Met<'a> {
    nodes: Vec<&'a Value>,
    /// The names the place goes by in the fact tables: its own, and that of
    /// each shape it refers to.
    names: BTreeSet<String>,
}

fn referred(nodes: &[&Value]) -> Vec<String> {
    nodes
        .iter()
        .filter_map(|node| node["$ref"].as_str())
        .filter_map(|reference| reference.rsplit('/').next())
        .map(str::to_string)
        .collect()
}

fn met<'a>(all: &'a Map<String, Value>, place: &Place<'a>) -> Met<'a> {
    let whole = all_arms(all, place.node);
    let form = place.form.split(".@").next().expect("a form has a name");
    let own = format!("{form}.{}", place.key);
    match &place.within {
        Within::Whole => Met {
            names: referred(&whole).into_iter().chain([own]).collect(),
            nodes: whole,
        },
        Within::Element => {
            let nodes: Vec<&Value> = whole
                .iter()
                .filter_map(|arm| arm.get("items"))
                .flat_map(|element| all_arms(all, element))
                .collect();
            Met {
                names: referred(&nodes).into_iter().collect(),
                nodes,
            }
        }
        Within::Side(side) => Met {
            nodes: whole
                .iter()
                .filter_map(|arm| arm.get("properties")?.get(side))
                .flat_map(|node| all_arms(all, node))
                .collect(),
            names: referred(&whole)
                .into_iter()
                .map(|shape| format!("{shape}.{side}"))
                .collect(),
        },
    }
}

impl Met<'_> {
    fn is_length(&self) -> bool {
        self.nodes
            .iter()
            .any(|node| node.get("x-shojiku-units").is_some())
    }

    fn is_points(&self) -> bool {
        self.nodes
            .iter()
            .any(|node| node["x-shojiku-value-kind"] == "points")
    }

    /// The value of the first node that has `keyword`: the key's own before
    /// those of the shapes it refers to.
    fn says(&self, keyword: &str) -> Option<f64> {
        self.nodes.iter().find_map(|node| node[keyword].as_f64())
    }

    fn stops_at_zero(&self) -> bool {
        self.says("minimum") == Some(0.0) || self.says("exclusiveMinimum") == Some(0.0)
    }

    fn negative(&self) -> Option<&'static str> {
        NEGATIVE
            .iter()
            .map(|(name, _)| *name)
            .find(|name| self.names.contains(*name))
    }
}

#[test]
fn every_length_and_number_of_points_stops_at_zero_or_may_be_negative() {
    let catalog = catalog();
    let all = defs(&catalog);
    let (mut others, mut used) = (BTreeSet::new(), BTreeSet::new());
    for place in places(all) {
        let met = met(all, &place);
        if !met.is_length() && !met.is_points() {
            others.insert(place.name());
            continue;
        }
        let negative = met.negative();
        assert_ne!(
            met.stops_at_zero(),
            negative.is_some(),
            "`{}` must stop at zero or be listed as negative, not both or neither",
            place.name()
        );
        used.extend(negative);
    }
    assert_eq!(others, NOT_POINTS.map(str::to_string).into());
    let listed: BTreeSet<&str> = NEGATIVE.iter().map(|(name, _)| *name).collect();
    assert_eq!(used, listed);
    assert!(NEGATIVE.iter().all(|(_, why)| !why.is_empty()));
}

#[test]
fn every_length_says_the_size_the_engine_drops_it_past() {
    let catalog = catalog();
    let all = defs(&catalog);
    let mut lengths = 0;
    for place in places(all) {
        let met = met(all, &place);
        if met.is_length() {
            lengths += 1;
            let most = met.says("maximum");
            assert!(
                most.is_some_and(|most| most <= shojiku_layout_box::MAX_RESOLVED_PT),
                "`{}` {most:?}",
                place.name()
            );
        }
    }
    assert!(lengths > 0);
}
