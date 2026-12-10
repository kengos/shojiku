//! Resolving flexible lengths (CSS Flexbox §9.7): turning each unsized
//! row child's basis into a final main size.
//!
//! Two directions share one shape. When the hypothetical sizes (each
//! basis clamped to its `minWidth`/`maxWidth`) fit in `free`, the
//! remaining space is distributed by `flexGrow` weight (when the
//! weights add up to under 1, only that fraction of the initial free
//! space); when they exceed it, the deficit is subtracted in proportion
//! to each basis — CSS's `flex-shrink` with every factor at its initial
//! 1, which is what makes a long line of text re-wrap instead of
//! running off the row. An item that cannot grow (when the row grows)
//! or shrink (when the row shrinks) is frozen at its hypothetical size
//! first. Each round then clamps every unfrozen item to its bounds
//! (floored at zero) and adds up the violations, the clamped size minus
//! the target size (CSS §9.7 step 4c): a zero total ends the loop, a
//! positive total freezes the items clamped up to their `minWidth`, and
//! a negative total freezes the items clamped down to their `maxWidth`
//! (or to 0). The items left unfrozen are sized again from their bases
//! in the next round, so the difference between a frozen item's target
//! and its bound is distributed to them.
//!
//! The loop is over NUMBERS, never over layout: each round freezes at
//! least one item, so it runs at most `items.len()` rounds and the
//! children are placed exactly once afterwards. Written the other way
//! round — lay out, notice the clamp, lay out again — a row nested in a
//! row costs `2^depth`.

use crate::resolve::clamp_size;

use super::grow_shares;

/// One unsized (flex-share) row child, as the resolution sees it: the
/// main size it starts from, its grow weight, and its clamp bounds.
#[derive(Debug, Clone, Copy)]
pub struct FlexItem {
    /// Outer main size before any growth or shrinkage (`flexBasis` plus
    /// horizontal margins).
    pub basis: f64,
    /// `flexGrow` weight, already sanitized by the caller.
    pub weight: f64,
    /// Resolved `minWidth` / `maxWidth` on the OUTER size, if authored.
    pub min: Option<f64>,
    pub max: Option<f64>,
}

impl FlexItem {
    /// The item's base size: `basis` floored at zero (a non-finite or
    /// negative `basis` counts as 0), the size CSS §9.7 starts every round
    /// from.
    fn base(&self) -> f64 {
        sane(self.basis)
    }
}

/// Resolves every item's final outer main size against `free`, the space
/// the unsized children have to share.
///
/// Every returned size is finite and non-negative: hostile bases and
/// bounds (`1e308`, `NaN`) reach here from templates, and a row cursor
/// must never walk backwards. A negative `maxWidth` resolves the item to 0
/// and a negative `minWidth` has no effect: each clamped size is raised to
/// 0 before the round sums the violations and the frozen sizes.
///
/// Follows CSS §9.7 steps 1 and 2 before the loop: each item's
/// hypothetical size (its basis clamped to its bounds) decides whether the
/// row grows or shrinks, and an item that cannot grow (or shrink) when the
/// row grows (or shrinks) is frozen at its hypothetical size before the
/// loop. In a growing row, a child with no weight returns its basis
/// clamped to its `minWidth`/`maxWidth`; in a shrinking row it never ends
/// under its `minWidth`, and can end under its `maxWidth`.
pub fn resolve_flex_lengths(free: f64, items: &[FlexItem]) -> Vec<f64> {
    let mut sizes: Vec<f64> = items.iter().map(hypothetical).collect();
    let grows = hypotheticals_fit(free, items);
    let mut frozen: Vec<bool> = items
        .iter()
        .zip(&sizes)
        .map(|(item, hypo)| inflexible(item, *hypo, grows))
        .collect();
    if grows {
        grow_to_fill(&mut sizes, items, &mut frozen, free);
    } else {
        shrink_to_fit(&mut sizes, items, &mut frozen, free);
    }
    sizes.iter().map(|s| sane(*s)).collect()
}

/// Whether the items' hypothetical main sizes (each basis clamped to its
/// bounds and floored at zero, CSS §9.7 step 1) add up to no more than
/// `free`. `resolve_flex_lengths` grows the items when this returns `true`
/// and shrinks them when it returns `false`; `plan_column` grows the
/// column's children only when it returns `true`.
pub fn hypotheticals_fit(free: f64, items: &[FlexItem]) -> bool {
    items.iter().map(hypothetical).sum::<f64>() <= free
}

/// An item's hypothetical main size: its basis clamped to its bounds (CSS
/// §9.2; §9.7 step 1 sums these sizes).
fn hypothetical(item: &FlexItem) -> f64 {
    sane(clamp_size(item.base(), item.min, item.max))
}

/// Whether an item is frozen at its hypothetical size before the loop (CSS
/// §9.7 step 2): when the row grows, an item with weight 0 or a basis
/// above its `maxWidth`; when the row shrinks, an item with a basis below
/// its `minWidth`.
fn inflexible(item: &FlexItem, hypo: f64, grows: bool) -> bool {
    let base = item.base();
    if grows {
        item.weight <= 0.0 || base > hypo
    } else {
        base < hypo
    }
}

/// The hypothetical sizes fit in `free`: distribute the room by
/// `flexGrow` weight, freezing any item that reaches a bound. When the
/// unfrozen items' weights add up to under 1, a round distributes only that
/// fraction of `initial_free_space`, the room before the first round
/// (CSS §9.7 step 4b, [`distributable_space`]).
///
/// Every round re-distributes from the BASES (CSS §9.7 step 4: the free
/// space is the container minus the frozen items' sizes minus the
/// unfrozen items' base sizes), never on top of what the previous round
/// handed out. Accumulating instead is right for as long as every
/// violation is a MAXIMUM — the room simply shrinks — and silently wrong
/// the moment one is a minimum: the room goes negative, the floor keeps
/// the size it was clamped up to, and the siblings keep a share the row
/// cannot afford. A `minWidth` above its natural share used to overflow
/// the row by exactly that difference.
///
/// An item with weight 0 was frozen before the loop, so when no item has a
/// weight above 0 the space the sizes do not use is left for the caller's
/// auto margins and `justifyContent`.
fn grow_to_fill(sizes: &mut [f64], items: &[FlexItem], frozen: &mut [bool], free: f64) {
    let initial_free_space = sane(remaining_free_space(free, sizes, items, frozen));
    for _ in 0..items.len() {
        let weights: Vec<f64> = unfrozen(items, frozen, |i| i.weight);
        if weights.is_empty() {
            return;
        }
        let room = sane(remaining_free_space(free, sizes, items, frozen));
        let distributable = distributable_space(room, initial_free_space, &weights);
        let shares = grow_shares(distributable, &weights);
        if !from_bases(sizes, items, frozen, &shares, 1.0) {
            return;
        }
    }
}

/// The space one growing round distributes (CSS §9.7 step 4b): `room`, the
/// remaining free space, unless the unfrozen items' `weights` add up to
/// under 1 (`flex_factor_sum`); then only `initial_free_space` times
/// that sum, and never more than `room`. What it does not distribute is
/// left for the caller's auto margins and `justifyContent`.
fn distributable_space(room: f64, initial_free_space: f64, weights: &[f64]) -> f64 {
    let flex_factor_sum: f64 = weights.iter().sum();
    if flex_factor_sum < 1.0 {
        room.min(initial_free_space * flex_factor_sum)
    } else {
        room
    }
}

/// The hypothetical sizes exceed `free`: subtract the deficit in
/// proportion to each basis (CSS `flex-shrink: 1` on every item),
/// freezing any item that reaches a bound.
///
/// Proportional-to-basis is not an approximation of CSS here — it is
/// exactly the scaled shrink factor `basis × shrink` with every shrink
/// at its initial value. An authorable `flexShrink` would weight it
/// further; the wire does not carry one. Like growing, every round
/// re-distributes from the bases: the deficit is the frozen items' sizes
/// plus the unfrozen items' bases, minus `free`.
fn shrink_to_fit(sizes: &mut [f64], items: &[FlexItem], frozen: &mut [bool], free: f64) {
    for _ in 0..items.len() {
        let bases: Vec<f64> = unfrozen(items, frozen, FlexItem::base);
        if bases.is_empty() {
            return;
        }
        let deficit = sane(-remaining_free_space(free, sizes, items, frozen));
        let shares = grow_shares(deficit, &bases);
        if !from_bases(sizes, items, frozen, &shares, -1.0) {
            return;
        }
    }
}

/// Sets each unfrozen item to its base plus (`sign` = +1) or minus
/// (`sign` = −1) this round's share, clamped to its bounds and floored at
/// zero, then freezes the items CSS §9.7 step 4c chooses. Returns whether
/// another round is needed: `false` means no item violated a bound (or the
/// violations add up to zero) and every size is final.
fn from_bases(
    sizes: &mut [f64],
    items: &[FlexItem],
    frozen: &mut [bool],
    shares: &[f64],
    sign: f64,
) -> bool {
    let violations = clamp_unfrozen(sizes, items, frozen, shares, sign);
    freeze_violators(frozen, &violations)
}

/// Sets each unfrozen item to its base plus (`sign` = +1) or minus
/// (`sign` = −1) this round's share, clamped to its bounds and floored at
/// zero. CSS §9.7 step 4c floors the content box size at zero;
/// `clamp_unfrozen` floors the outer size instead, as `sane` does for every
/// size in this module. Returns each unfrozen item's index with its
/// violation: the clamped size minus the target size, positive when the item was clamped up to its
/// `minWidth` and negative when it was clamped down to its `maxWidth` (or
/// to 0).
fn clamp_unfrozen(
    sizes: &mut [f64],
    items: &[FlexItem],
    frozen: &[bool],
    shares: &[f64],
    sign: f64,
) -> Vec<(usize, f64)> {
    let mut violations = Vec::with_capacity(shares.len());
    let mut share_i = 0;
    for i in 0..sizes.len() {
        if frozen[i] {
            continue;
        }
        let target = sane(items[i].base() + sign * shares[share_i]);
        share_i += 1;
        let clamped = sane(clamp_size(target, items[i].min, items[i].max));
        sizes[i] = clamped;
        violations.push((i, clamped - target));
    }
    violations
}

/// Freezes the items CSS §9.7 step 4c chooses from the round's violations:
/// when the violations add up to zero (within `f64::EPSILON`), no item is
/// frozen and the loop ends; when they add up to a positive number, the
/// items clamped up to their `minWidth` freeze; when they add up to a
/// negative number, the items clamped down to their `maxWidth` (or to 0)
/// freeze. Items that do not freeze are sized again in the next round. Every violation is finite, so
/// the total can overflow to an infinity but never becomes NaN: adding a
/// finite value to an infinity keeps its sign. A positive total needs at
/// least one positive violation and a negative total at least one negative
/// violation, so every round that continues freezes an item. Returns
/// whether another round is needed.
fn freeze_violators(frozen: &mut [bool], violations: &[(usize, f64)]) -> bool {
    let total: f64 = violations.iter().map(|(_, v)| *v).sum();
    if total.abs() <= f64::EPSILON {
        return false;
    }
    for (i, violation) in violations {
        if (total > 0.0 && *violation > 0.0) || (total < 0.0 && *violation < 0.0) {
            frozen[*i] = true;
        }
    }
    true
}

/// CSS §9.7's remaining free space: `free` minus the frozen items' sizes,
/// then minus the unfrozen items' bases. Signed (positive when there is
/// room, negative when the items overflow); callers floor it with `sane`.
/// It subtracts in the CSS definition's order: adding the two sums first
/// and subtracting once changes the last digit of a resolved size.
fn remaining_free_space(free: f64, sizes: &[f64], items: &[FlexItem], frozen: &[bool]) -> f64 {
    free - frozen_sum(sizes, frozen) - base_sum(items, frozen)
}

/// The frozen items' current sizes, summed.
fn frozen_sum(sizes: &[f64], frozen: &[bool]) -> f64 {
    sizes
        .iter()
        .zip(frozen)
        .filter(|(_, f)| **f)
        .map(|(s, _)| *s)
        .sum()
}

/// The unfrozen items' bases, summed.
fn base_sum(items: &[FlexItem], frozen: &[bool]) -> f64 {
    unfrozen(items, frozen, FlexItem::base).iter().sum()
}

/// The unfrozen items' values under `pick`, in order.
fn unfrozen(items: &[FlexItem], frozen: &[bool], pick: fn(&FlexItem) -> f64) -> Vec<f64> {
    items
        .iter()
        .zip(frozen)
        .filter(|(_, f)| !**f)
        .map(|(i, _)| pick(i))
        .collect()
}

/// Collapses a non-finite or negative main size to a usable one.
fn sane(v: f64) -> f64 {
    if v.is_finite() { v.max(0.0) } else { 0.0 }
}
