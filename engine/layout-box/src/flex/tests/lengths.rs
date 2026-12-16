//! Tests for the CSS freeze loop (`resolve_flex_lengths`): growing by
//! weight, shrinking in proportion to the bases, and freezing at a
//! violated bound — each probed at the admitted extremes too.

use super::super::{FlexItem, hypotheticals_fit, resolve_flex_lengths};

fn item(basis: f64, weight: f64) -> FlexItem {
    FlexItem {
        basis,
        weight,
        min: None,
        max: None,
    }
}

#[test]
fn flex_lengths_grow_from_the_basis_by_weight() {
    // Two children starting at 20 each in a 100pt row: 60 leftover splits
    // 1:3, so 20+15 and 20+45.
    let sizes = resolve_flex_lengths(100.0, &[item(20.0, 1.0), item(20.0, 3.0)]);
    assert_eq!(sizes, vec![35.0, 65.0]);
}

#[test]
fn flex_lengths_with_a_zero_basis_split_the_whole_row() {
    // The `flex: 1` idiom: basis 0 means flexGrow divides everything.
    let sizes = resolve_flex_lengths(90.0, &[item(0.0, 1.0), item(0.0, 2.0)]);
    assert_eq!(sizes, vec![30.0, 60.0]);
}

#[test]
fn flex_lengths_freeze_a_clamped_child_and_redistribute_to_the_rest() {
    // The assertion that distinguishes a real freeze loop from a single
    // clamp-and-stop: the capped child's unused space must reach its
    // sibling, so the row still fills.
    let capped = FlexItem {
        basis: 0.0,
        weight: 1.0,
        min: None,
        max: Some(20.0),
    };
    let sizes = resolve_flex_lengths(100.0, &[capped, item(0.0, 1.0)]);
    assert_eq!(sizes[0], 20.0);
    assert_eq!(sizes[1], 80.0);
}

#[test]
fn flex_lengths_terminate_with_a_min_and_a_max_clamping_at_once() {
    // Round 1 shares 100 as 50/50. The first item is clamped up to its
    // minWidth 70 (violation +20) and the second is clamped down to its
    // maxWidth 10 (violation -40). The violations add up to -20, so CSS
    // §9.7 step 4c freezes only the item that violated its maxWidth; the
    // first item is sized again in round 2 and takes the 90 that is left.
    let floored = FlexItem {
        basis: 0.0,
        weight: 1.0,
        min: Some(70.0),
        max: None,
    };
    let capped = FlexItem {
        basis: 0.0,
        weight: 1.0,
        min: None,
        max: Some(10.0),
    };
    let sizes = resolve_flex_lengths(100.0, &[floored, capped]);
    assert_eq!(sizes, vec![90.0, 10.0]);
}

#[test]
fn flex_lengths_freeze_only_the_min_violators_when_the_violations_add_up_positive() {
    // Round 1 shares 100 as 50/50. The first item is clamped up to its
    // minWidth 60 (violation +10) and the second is clamped down to its
    // maxWidth 45 (violation -5). The violations add up to +5, so only the
    // item that violated its minWidth freezes. The second item is sized
    // again in round 2 and takes the 40 that is left, under its maxWidth.
    let floored = bounded(0.0, 1.0, Some(60.0), None);
    let capped = bounded(0.0, 1.0, None, Some(45.0));
    let sizes = resolve_flex_lengths(100.0, &[floored, capped]);
    assert_eq!(sizes, vec![60.0, 40.0]);
}

#[test]
fn flex_lengths_treat_a_negative_max_as_zero_when_shrinking() {
    // The first item's maxWidth -50 floors it at 0, so the second item
    // alone gives up the 50 the row is over: 0 + 100 fills the 100 free
    // space. Before this change the loop kept -50 as the first item's
    // size, so the deficit came out as 0 and the second item kept its
    // whole 150 basis.
    let capped = bounded(80.0, 1.0, None, Some(-50.0));
    let sizes = resolve_flex_lengths(100.0, &[capped, item(150.0, 1.0)]);
    assert_eq!(sizes, vec![0.0, 100.0]);
}

#[test]
fn flex_lengths_stay_finite_at_the_admitted_maximum() {
    // Probed AT the maximum rather than trusted from a doc comment: the
    // last time that was trusted the helper returned NaN.
    let sizes = resolve_flex_lengths(1e308, &[item(1e308, 1e308), item(1e308, 1e308)]);
    for s in &sizes {
        assert!(s.is_finite() && *s >= 0.0, "got {s}");
    }
}

#[test]
fn flex_lengths_collapse_a_non_finite_basis_to_zero() {
    let sizes = resolve_flex_lengths(100.0, &[item(f64::NAN, 1.0), item(f64::INFINITY, 1.0)]);
    for s in &sizes {
        assert!(s.is_finite() && *s >= 0.0, "got {s}");
    }
}

#[test]
fn flex_lengths_over_a_full_row_shrink_rather_than_overflow() {
    // Re-pointed when `flex-shrink` landed: this used to assert the bases
    // survived untouched, which took CSS's basis without CSS's
    // shrink. Unbounded children now give the space back.
    let sizes = resolve_flex_lengths(10.0, &[item(80.0, 1.0), item(80.0, 1.0)]);
    assert_eq!(sizes, vec![5.0, 5.0]);
}

#[test]
fn flex_lengths_of_an_empty_row_is_empty() {
    assert!(resolve_flex_lengths(100.0, &[]).is_empty());
}

#[test]
fn flex_lengths_shrink_proportionally_when_the_bases_overflow() {
    // The CSS half that was missing: bases wider than the row are taken
    // back in proportion, so text re-wraps instead of running off the
    // right edge. 120+40 into 80 -> each keeps half of its basis.
    let sizes = resolve_flex_lengths(80.0, &[item(120.0, 1.0), item(40.0, 1.0)]);
    assert_eq!(sizes, vec![60.0, 20.0]);
}

#[test]
fn flex_lengths_shrink_freezes_at_min_width_and_the_rest_absorb_more() {
    // A floored child stops absorbing the deficit; its share moves to the
    // sibling, which is what makes the row still fit.
    let floored = FlexItem {
        basis: 100.0,
        weight: 1.0,
        min: Some(90.0),
        max: None,
    };
    let sizes = resolve_flex_lengths(140.0, &[floored, item(100.0, 1.0)]);
    assert_eq!(sizes[0], 90.0);
    assert_eq!(sizes[1], 50.0);
    assert_eq!(sizes[0] + sizes[1], 140.0);
}

#[test]
fn flex_lengths_shrink_stops_when_every_child_is_at_its_floor() {
    // Bounded below by mins that together exceed the row: the loop must
    // terminate and leave the row overflowing rather than spin or go
    // negative. (`plan_row`'s flex_row_overflow is what reports it.)
    let a = FlexItem {
        basis: 100.0,
        weight: 1.0,
        min: Some(100.0),
        max: None,
    };
    let b = FlexItem {
        basis: 100.0,
        weight: 1.0,
        min: Some(100.0),
        max: None,
    };
    let sizes = resolve_flex_lengths(50.0, &[a, b]);
    assert_eq!(sizes, vec![100.0, 100.0]);
}

#[test]
fn flex_lengths_shrink_never_produces_a_negative_size() {
    let sizes = resolve_flex_lengths(0.0, &[item(50.0, 1.0), item(50.0, 1.0)]);
    for s in &sizes {
        assert!(*s >= 0.0 && s.is_finite(), "got {s}");
    }
}

#[test]
fn flex_lengths_shrink_stays_finite_at_the_admitted_maximum() {
    let sizes = resolve_flex_lengths(100.0, &[item(1e308, 1.0), item(1e308, 1.0)]);
    for s in &sizes {
        assert!(s.is_finite() && *s >= 0.0, "got {s}");
    }
}

#[test]
fn flex_lengths_take_a_min_violation_back_out_of_the_siblings() {
    // A floor ABOVE the item's natural share is the case that separates
    // re-distributing from the bases (CSS §9.7 step 4) from accumulating
    // on top of the previous round. Accumulating clamps the item UP,
    // leaves the siblings at the share they were already handed, and the
    // three sizes then exceed the space they were given — which is what
    // this used to do: 180/100/100 against 300.
    let items = [
        FlexItem {
            basis: 0.0,
            weight: 1.0,
            min: Some(180.0),
            max: None,
        },
        item(0.0, 1.0),
        item(0.0, 1.0),
    ];
    let sizes = resolve_flex_lengths(300.0, &items);
    assert_eq!(sizes, vec![180.0, 60.0, 60.0]);
    assert_eq!(sizes.iter().sum::<f64>(), 300.0);
}

fn bounded(basis: f64, weight: f64, min: Option<f64>, max: Option<f64>) -> FlexItem {
    FlexItem {
        basis,
        weight,
        min,
        max,
    }
}

#[test]
fn flex_lengths_return_the_min_width_for_a_child_with_no_weight() {
    // A content-sized child (flexGrow 0, the default) narrower than its
    // `minWidth` takes the bound, so the row reserves 120 for it rather
    // than its 15pt content and the next child does not overlap it.
    let sizes = resolve_flex_lengths(
        300.0,
        &[bounded(15.0, 0.0, Some(120.0), None), item(16.0, 0.0)],
    );
    assert_eq!(sizes, vec![120.0, 16.0]);
}

#[test]
fn flex_lengths_return_the_max_width_for_a_child_with_no_weight() {
    // maxWidth: a 119pt content capped at 30 returns 30, so the row leaves
    // no gap before the next child.
    let sizes = resolve_flex_lengths(
        300.0,
        &[bounded(119.0, 0.0, None, Some(30.0)), item(16.0, 0.0)],
    );
    assert_eq!(sizes, vec![30.0, 16.0]);
}

#[test]
fn flex_lengths_give_the_width_a_max_capped_child_gives_up_to_its_sibling_when_shrinking() {
    // Two 119pt contents in a 100pt row, the first with a 30pt maxWidth:
    // the first child stays at 30, and the second shrinks only to the 70
    // that is left (CSS
    // §9.7: each round subtracts the deficit from the bases).
    let sizes = resolve_flex_lengths(
        100.0,
        &[bounded(119.0, 0.0, None, Some(30.0)), item(119.0, 0.0)],
    );
    assert_eq!(sizes, vec![30.0, 70.0]);
}

#[test]
fn flex_lengths_decide_the_direction_from_the_clamped_sizes() {
    // The bases (15 + 16) fit a 100pt row, but the first child's 90pt
    // minWidth does not leave room for both: the row shrinks, the first
    // child stays at its 90pt minWidth and the second shrinks to 10.
    let sizes = resolve_flex_lengths(
        100.0,
        &[bounded(15.0, 1.0, Some(90.0), None), item(16.0, 1.0)],
    );
    assert_eq!(sizes, vec![90.0, 10.0]);
}

#[test]
fn flex_lengths_let_min_win_over_max_on_a_child_with_no_weight() {
    let sizes = resolve_flex_lengths(300.0, &[bounded(50.0, 0.0, Some(80.0), Some(20.0))]);
    assert_eq!(sizes, vec![80.0]);
}

#[test]
fn flex_lengths_freeze_a_growing_child_whose_basis_is_over_its_max_width() {
    // A child with a weight whose 80pt basis is over its 30pt maxWidth is
    // frozen at 30 before the loop, so the second child grows into the
    // other 70. Without that freeze the first round would count the 80pt
    // basis, leave 20 of room, and the second child would stop at its 20pt
    // minWidth.
    let sizes = resolve_flex_lengths(
        100.0,
        &[
            bounded(80.0, 1.0, None, Some(30.0)),
            bounded(0.0, 1.0, Some(20.0), None),
        ],
    );
    assert_eq!(sizes, vec![30.0, 70.0]);
}

#[test]
fn flex_lengths_return_the_hypothetical_sizes_when_they_equal_the_free_space() {
    // 90 (a 15pt basis raised to its minWidth) + 10 is exactly 100: no
    // child grows or shrinks.
    let sizes = resolve_flex_lengths(
        100.0,
        &[bounded(15.0, 1.0, Some(90.0), None), item(10.0, 1.0)],
    );
    assert_eq!(sizes, vec![90.0, 10.0]);
}

#[test]
fn flex_lengths_clamp_a_hostile_basis_before_choosing_the_direction() {
    // A 1e308 basis capped at 30 counts as 30: the row grows, the capped
    // child returns 30 and a NaN basis under a minWidth returns its 5pt
    // minWidth.
    let sizes = resolve_flex_lengths(
        100.0,
        &[
            bounded(1e308, 0.0, None, Some(30.0)),
            bounded(f64::NAN, 0.0, Some(5.0), None),
            item(10.0, 0.0),
        ],
    );
    assert_eq!(sizes, vec![30.0, 5.0, 10.0]);
}

#[test]
fn hypotheticals_fit_when_they_add_up_to_exactly_the_free_space() {
    assert!(hypotheticals_fit(50.0, &[item(50.0, 1.0)]));
}

#[test]
fn hypotheticals_do_not_fit_a_free_space_1pt_under_their_sum() {
    assert!(!hypotheticals_fit(49.0, &[item(50.0, 1.0)]));
}

#[test]
fn hypotheticals_of_zero_do_not_fit_a_negative_free_space() {
    // Every hypothetical size is floored at 0, so their sum 0 is more than
    // a free space of -5.
    assert!(!hypotheticals_fit(-5.0, &[item(0.0, 1.0)]));
}

#[test]
fn flex_lengths_stop_at_a_violation_total_of_exactly_epsilon() {
    // Round 1 shares 2e as 1e / 1e (e = f64::EPSILON). The first item is
    // clamped up to its minWidth 2e (violation +1e), so the violations add
    // up to exactly e, which is within the `f64::EPSILON` tolerance of
    // `freeze_violators`: the loop ends and the second item keeps its
    // clamped size e. A tolerance smaller than e would freeze the first
    // item and size the second item again as 0.
    let e = f64::EPSILON;
    let raised = bounded(0.0, 1.0, Some(2.0 * e), None);
    let sizes = resolve_flex_lengths(2.0 * e, &[raised, item(0.0, 1.0)]);
    assert_eq!(sizes, vec![2.0 * e, e]);
}

#[test]
fn flex_lengths_distribute_the_weight_sum_fraction_when_the_weights_add_up_to_under_1() {
    // CSS §9.7 step 4b: weights adding up to under 1 distribute only that
    // fraction of the initial free space.
    assert_eq!(resolve_flex_lengths(100.0, &[item(0.0, 0.5)]), vec![50.0]);
    assert_eq!(
        resolve_flex_lengths(100.0, &[item(0.0, 0.25), item(0.0, 0.25)]),
        vec![25.0, 25.0]
    );
    // Initial free space 100 - 40 = 60, shared out 60 * 0.5 = 30.
    assert_eq!(
        resolve_flex_lengths(100.0, &[item(20.0, 0.25), item(20.0, 0.25)]),
        vec![35.0, 35.0]
    );
}

#[test]
fn flex_lengths_distribute_the_weight_sum_fraction_of_the_initial_free_space_after_a_freeze() {
    // Round 1: weights 0.6, so 60 is shared 30/30 and the second item is
    // clamped to its maxWidth 10 and frozen. Round 2: room is 100 - 10 = 90
    // but weights add up to 0.3, so min(90, 100 * 0.3) = 30 goes to the
    // first item (the weight sum fraction of the initial free space is the
    // smaller one here).
    let capped = bounded(0.0, 0.3, None, Some(10.0));
    assert_eq!(
        resolve_flex_lengths(100.0, &[item(0.0, 0.3), capped]),
        vec![30.0, 10.0]
    );
}

#[test]
fn flex_lengths_fill_the_row_when_the_weights_add_up_to_1_or_more() {
    assert_eq!(
        resolve_flex_lengths(100.0, &[item(0.0, 0.5), item(0.0, 0.5)]),
        vec![50.0, 50.0]
    );
    assert_eq!(
        resolve_flex_lengths(90.0, &[item(0.0, 1.0), item(0.0, 2.0)]),
        vec![30.0, 60.0]
    );
}

#[test]
fn flex_lengths_count_a_zero_weight_item_at_its_min_width_in_the_initial_free_space() {
    // The item with weight 0 is frozen at its minWidth 40 (CSS §9.7 step
    // 2), so the initial free space is 100 - 40 = 60 and 0.5 of it is 30.
    let floored = bounded(0.0, 0.0, Some(40.0), None);
    assert_eq!(
        resolve_flex_lengths(100.0, &[floored, item(0.0, 0.5)]),
        vec![40.0, 30.0]
    );
}

#[test]
fn flex_lengths_count_a_basis_over_its_max_width_at_the_max_width_in_the_initial_free_space() {
    // The first item's basis 50 is over its maxWidth 10, so it is frozen at
    // 10 and the initial free space is 100 - 10 = 90; 0.25 of it is 22.5.
    let capped = bounded(50.0, 0.25, None, Some(10.0));
    assert_eq!(
        resolve_flex_lengths(100.0, &[capped, item(0.0, 0.25)]),
        vec![10.0, 22.5]
    );
}

#[test]
fn flex_lengths_cap_a_fractional_round_at_the_room_left_after_a_min_width_freeze() {
    // Round 1: weights 0.8 distribute 80, 40 each; the first is clamped up
    // to its minWidth 90 and frozen. Round 2: room is 100 - 90 = 10, which
    // is under 100 * 0.4 = 40, so the room is the cap and the row is
    // exactly filled.
    let floored = bounded(0.0, 0.4, Some(90.0), None);
    assert_eq!(
        resolve_flex_lengths(100.0, &[floored, item(0.0, 0.4)]),
        vec![90.0, 10.0]
    );
}

#[test]
fn flex_lengths_use_the_room_when_the_weights_add_up_to_exactly_1() {
    // The first item is frozen at its maxWidth 27.3 and the other two
    // weights add up to exactly 1, so the round distributes the room. Using
    // the initial free space instead would change the last digit of a size
    // through f64 rounding: `frozen_sum` and `base_sum` add the same values
    // in different groups, so the room can be 1 ulp above the initial free
    // space.
    let frozen = bounded(27.3, 1.0, None, Some(27.3));
    assert_eq!(
        resolve_flex_lengths(103.32, &[frozen, item(18.01, 0.5), item(8.04, 0.5)]),
        vec![27.3, 42.995000000000005, 33.025]
    );
}

#[test]
fn a_fixed_flex_item_has_its_size_as_basis_weight_0_and_no_bounds() {
    let fixed = FlexItem::fixed(12.5);
    assert_eq!(
        (fixed.basis, fixed.weight, fixed.min, fixed.max),
        (12.5, 0.0, None, None)
    );
}

#[test]
fn an_outer_flex_item_adds_the_main_margin_to_both_bounds() {
    let outer = FlexItem::outer(50.0, 2.0, (Some(10.0), Some(40.0)), 3.0);
    assert_eq!(
        (outer.basis, outer.weight, outer.min, outer.max),
        (50.0, 2.0, Some(13.0), Some(43.0))
    );
    let unbounded = FlexItem::outer(7.0, 0.0, (None, None), 3.0);
    assert_eq!(
        (
            unbounded.basis,
            unbounded.weight,
            unbounded.min,
            unbounded.max
        ),
        (7.0, 0.0, None, None)
    );
}
