//! Slot emission: the document-order tail every box-children walk (flex and
//! grid) shares, plus the flow body's horizontal auto-margin shift.

use shojiku_core::{AlignItems, Item};
use shojiku_layout_box::{ResolvedBox, cross_offset};

use crate::boxes::{PlacedBox, translate_boxes, translate_boxes_x};
use crate::tree::LayoutItem;

use super::super::visibility::Visibility;
use super::super::{Atom, Basis, translate, translate_x};
use super::kind::FlexKind;

/// One laid-out child, in document order (paint order is preserved).
pub(in crate::engine) enum Slot {
    /// Absolutely positioned child at its resolved y offset.
    Abs(Atom, f64),
    /// Flex/grid item; its main/cross offsets are computed after the
    /// pass.
    Flex(Atom),
}

impl Slot {
    /// The atoms of the flex/grid items among `slots`, in document order
    /// (the absolutely positioned children are left out).
    pub(in crate::engine) fn flex_atoms(slots: &[Slot]) -> Vec<&Atom> {
        slots
            .iter()
            .filter_map(|slot| match slot {
                Slot::Flex(atom) => Some(atom),
                Slot::Abs(..) => None,
            })
            .collect()
    }
}

/// The children that join a flex or grid sequence, in document order, each
/// with its index in `items` and its [`FlexKind`]: the children that are
/// not collapsed and that [`FlexKind::of`] classifies. A child with
/// `box.x` or `box.y` is left out, and so is every kind that
/// [`FlexKind::of`] does not map: `line`, `page_number`, `repeat`,
/// `repeat_flow` and `page_break`. `visibility` has one entry per entry
/// of `items`.
pub(in crate::engine) fn flex_participants<'i, 'v>(
    items: &'i [Item],
    visibility: &'v [Visibility],
) -> impl Iterator<Item = (usize, FlexKind<'i>)> + use<'i, 'v> {
    items
        .iter()
        .zip(visibility)
        .enumerate()
        .filter(|(_, (_, visibility))| !visibility.is_collapsed())
        .filter_map(|(i, (item, _))| FlexKind::of(item).map(|kind| (i, kind)))
}

/// Emits laid-out slots in document order: absolute children at their
/// own dy, flex/grid children at their computed `(dy, dx)` (one entry
/// per `Slot::Flex`, in order). Returns the items, their placements,
/// and the lowest bottom edge. Shared by the flex and grid walks.
pub(in crate::engine) fn emit_slots(
    slots: &[Slot],
    offs: &[(f64, f64)],
) -> (Vec<LayoutItem>, Vec<PlacedBox>, f64) {
    let mut out = Vec::new();
    let mut out_boxes: Vec<PlacedBox> = Vec::new();
    let mut bottom: f64 = 0.0;
    let mut flex_i = 0;
    for slot in slots {
        let (atom, dy, dx) = match slot {
            Slot::Abs(atom, dy) => (atom, *dy, 0.0),
            Slot::Flex(atom) => {
                // `offs` was computed over these same Flex slots in
                // order, so `flex_i` is always in range.
                let (dy, dx) = offs[flex_i];
                flex_i += 1;
                (atom, dy, dx)
            }
        };
        bottom = bottom.max(dy + atom.height);
        let mut items = translate(&atom.items, dy);
        let mut boxes = translate_boxes(&atom.boxes, dy);
        if dx != 0.0 {
            items = translate_x(&items, dx);
            boxes = translate_boxes_x(&boxes, dx);
        }
        out.extend(items);
        out_boxes.extend(boxes);
    }
    (out, out_boxes, bottom)
}

/// The horizontal offset of `rb` (border-box width `w`) within `region`.
/// The free width, `region.w` minus [`ResolvedBox::outer_reach`] from
/// `region.x`, is passed to [`cross_offset`]. That function gives the free
/// width to the left/right `auto` margins when either is set (never
/// negative), and otherwise positions the box by `align` (negative when the
/// right edge of the margin box of `rb` is past the right edge of `region`
/// and `align` is `Center` or `End`).
pub(in crate::engine) fn h_auto_shift(
    rb: &ResolvedBox,
    w: f64,
    region: &Basis,
    align: AlignItems,
) -> f64 {
    cross_offset(
        region.w - rb.outer_reach(w, region.x),
        align,
        rb.margin_auto[3],
        rb.margin_auto[1],
    )
}

/// Applies horizontal auto margins to a flow item's atom (the flow body
/// is the column-flex special case): with an authored width and `auto`
/// left/right margins, the atom shifts within the region like a flex
/// child — `{ left: auto, right: auto }` centers, a single `auto`
/// pushes to the opposite edge. No-op without auto margins or without
/// a definite width (a filling item leaves no free space).
///
/// VERTICAL auto margins are deliberately NOT handled here: this helper
/// is shared by grid cells, `char_grid` sheets, `repeat_flow` cards and
/// both text paginators, none of which want them (grid cells already
/// absorb vertical autos through `cross_offset` in the grid walk). The
/// flow body's vertical handling lives in `super::super::flow`.
pub(in crate::engine) fn h_auto_margin(atom: Atom, region: &Basis) -> Atom {
    let Some(rb) = atom.rb else { return atom };
    let Some(w) = rb.w else { return atom };
    if !(rb.margin_auto[3] || rb.margin_auto[1]) {
        return atom;
    }
    let dx = h_auto_shift(&rb, w, region, AlignItems::Start);
    Atom {
        height: atom.height,
        items: translate_x(&atom.items, dx),
        boxes: translate_boxes_x(&atom.boxes, dx),
        rb: atom.rb,
    }
}

#[cfg(test)]
mod tests;
