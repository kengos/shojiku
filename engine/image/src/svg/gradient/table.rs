//! The gradient definitions of one document, and what a reference to one
//! finds: the definition with the stops it inherits. How a gradient fits the
//! path it fills is the parent's part (`gradient.rs`).

use shojiku_diagnostics::Echo;
use std::collections::{HashMap, HashSet};

use super::super::Warnings;
use super::super::paint::{GradientStop, SpreadMode};
use super::super::style::Affine;
use super::{Kind, Units, parse};

/// Longest `href` chain followed while inheriting stops/attributes.
const MAX_HREF_HOPS: usize = 8;

/// Gradient definitions keyed by `id`.
pub(in crate::svg) type GradientMap = HashMap<String, GradientDef>;

/// A parsed gradient definition (before ref-resolution against a path).
#[derive(Debug, Clone)]
pub(in crate::svg) struct GradientDef {
    pub(super) kind: Kind,
    pub(super) units: Units,
    pub(super) transform: Affine,
    pub(super) spread: SpreadMode,
    pub(super) stops: Vec<GradientStop>,
    pub(super) href: Option<String>,
}

/// Collects every `id`-bearing gradient definition in the document.
pub(in crate::svg) fn collect(doc: &roxmltree::Document, warnings: &mut Warnings) -> GradientMap {
    let mut map = GradientMap::new();
    for node in doc.descendants().filter(roxmltree::Node::is_element) {
        if matches!(node.tag_name().name(), "linearGradient" | "radialGradient")
            && let Some((id, def)) = parse::parse_def(&node, warnings)
        {
            map.insert(id, def);
        }
    }
    map
}

/// A gradient with `href`-inherited stops folded in.
pub(super) struct Effective {
    pub(super) kind: Kind,
    pub(super) units: Units,
    pub(super) transform: Affine,
    pub(super) spread: SpreadMode,
    pub(super) stops: Vec<GradientStop>,
}

/// Folds the `href` chain: geometry/units/transform/spread come from the
/// entry def; stops are inherited from the first def down the chain that
/// has any (the common Inkscape/Illustrator stop-holder pattern). Cycles
/// and over-long chains warn and stop. Coordinate inheritance is not
/// modeled (the referencing gradient carries its own geometry in practice).
pub(super) fn effective(map: &GradientMap, id: &str, warnings: &mut Warnings) -> Option<Effective> {
    let Some(head) = map.get(id) else {
        warnings.push(&format!("unknown gradient `#{}` ignored", Echo::inline(id)));
        return None;
    };
    let mut stops = head.stops.clone();
    let mut visited: HashSet<&str> = HashSet::from([id]);
    let mut cur = head;
    let mut hops = 0;
    while stops.is_empty() {
        let Some(href) = cur.href.as_deref() else { break };
        if !visited.insert(href) {
            warnings.push("gradient href cycle ignored");
            break;
        }
        if hops >= MAX_HREF_HOPS {
            warnings.push("gradient href chain too deep");
            break;
        }
        let Some(next) = map.get(href) else { break };
        stops = next.stops.clone();
        cur = next;
        hops += 1;
    }
    Some(Effective {
        kind: head.kind.clone(),
        units: head.units,
        transform: head.transform,
        spread: head.spread,
        stops,
    })
}
