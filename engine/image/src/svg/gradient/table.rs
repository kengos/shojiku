//! The gradient definitions of one document, and what a reference to one
//! finds: the definition and the stops it draws with. How a gradient fits the
//! path it fills is the parent's part (`gradient.rs`).

use std::collections::HashMap;
use std::sync::Arc;

use super::super::Warnings;
use super::super::paint::{GradientStop, SpreadMode};
use super::super::style::Affine;
use super::{Kind, Units, parse};

/// Longest `href` chain followed while inheriting stops.
const MAX_HREF_HOPS: usize = 8;

/// A parsed gradient definition (before ref-resolution against a path).
pub(super) struct GradientDef {
    pub(super) kind: Kind,
    pub(super) units: Units,
    pub(super) transform: Affine,
    pub(super) spread: SpreadMode,
    /// Its own stops, normalized; empty when it has none.
    pub(super) stops: Arc<[GradientStop]>,
    /// Where its `href` leads; [`collect`] fills it in once every id is known.
    pub(super) href: Option<Href>,
}

/// Where the `href` of a definition leads.
#[derive(Clone, Copy)]
pub(super) enum Href {
    /// To the definition at this position.
    To(usize),
    /// To an id no definition has.
    Missing,
}

/// Every `id`-bearing gradient definition of a document, in document order.
/// `'a` is the parsed document, which holds the ids.
#[derive(Default)]
pub(in crate::svg) struct Gradients<'a> {
    defs: Vec<GradientDef>,
    /// The last definition with each id.
    ids: HashMap<&'a str, usize>,
}

/// Collects every `id`-bearing gradient definition in the document.
pub(in crate::svg) fn collect<'a>(
    doc: &'a roxmltree::Document,
    warnings: &mut Warnings,
) -> Gradients<'a> {
    let mut table = Gradients::default();
    let mut targets = Vec::new();
    for node in doc.descendants().filter(roxmltree::Node::is_element) {
        if matches!(node.tag_name().name(), "linearGradient" | "radialGradient")
            && let Some((id, def)) = parse::parse_def(&node, warnings)
        {
            table.ids.insert(id, table.defs.len());
            table.defs.push(def);
            targets.push(parse::href(&node));
        }
    }
    let to = |id| table.ids.get(id).map_or(Href::Missing, |&at| Href::To(at));
    for (def, target) in table.defs.iter_mut().zip(targets) {
        def.href = target.map(to);
    }
    table
}

impl Gradients<'_> {
    /// The position of the definition an id names.
    pub(in crate::svg) fn find(&self, id: &str) -> Option<usize> {
        self.ids.get(id).copied()
    }

    /// The definition at a position [`find`](Self::find) gave.
    pub(super) fn def(&self, index: usize) -> &GradientDef {
        &self.defs[index]
    }

    /// The stops the definition at `index` draws with: its own, or those of
    /// the first definition down its `href` chain that has any (the common
    /// Inkscape/Illustrator stop-holder pattern); empty when none has. Cycles
    /// and over-long chains warn and stop. Coordinate inheritance is not
    /// modeled (the referencing gradient carries its own geometry in
    /// practice).
    pub(super) fn stops(&self, index: usize, warnings: &mut Warnings) -> &Arc<[GradientStop]> {
        let mut visited = vec![index];
        let mut at = index;
        while self.defs[at].stops.is_empty()
            && let Some(href) = self.defs[at].href
        {
            if matches!(href, Href::To(next) if visited.contains(&next)) {
                warnings.push("gradient href cycle ignored");
                break;
            }
            if visited.len() > MAX_HREF_HOPS {
                warnings.push("gradient href chain too deep");
                break;
            }
            let Href::To(next) = href else { break };
            visited.push(next);
            at = next;
        }
        &self.defs[at].stops
    }
}
