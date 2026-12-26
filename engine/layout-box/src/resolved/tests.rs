//! Unit tests for `ResolvedBox`.

use super::*;
use shojiku_diagnostics::Diagnostics;

fn parse_box(yaml: &str) -> OptBox {
    shojiku_core::yaml::from_str(yaml).expect("opt box")
}

fn resolve(yaml: &str, basis: &Basis) -> (ResolvedBox, Diagnostics) {
    let mut d = Diagnostics::new();
    let rb = ResolvedBox::resolve(&parse_box(yaml), basis, &mut d);
    (rb, d)
}

const BASIS: Basis = Basis {
    x: 100.0,
    w: 300.0,
    h: Some(500.0),
    font: shojiku_core::FontRel {
        em: 10.0,
        rem: 10.0,
    },
    pct_w: None,
    fill_h: None,
};

#[test]
fn empty_box_fills_the_parent() {
    let (rb, d) = resolve("{}", &BASIS);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.x, 100.0);
    assert_eq!((rb.w, rb.h), (None, None));
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 300.0);
    assert_eq!((rb.margin, rb.padding), ([0.0; 4], [0.0; 4]));
}

#[test]
fn x_offset_and_left_margin_shift_the_border_box() {
    let (rb, d) = resolve("{ x: 20, margin: { left: 7 } }", &BASIS);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.x, 127.0);
    // Fill width loses the offset, both horizontal margins included.
    let (rb, _) = resolve("{ x: 20, margin: { left: 7, right: 3 } }", &BASIS);
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 270.0);
}

#[test]
fn authored_width_and_height_win_over_fill() {
    let (rb, d) = resolve("{ w: \"50%\", h: \"10%\" }", &BASIS);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.w, Some(150.0));
    assert_eq!(rb.h, Some(50.0));
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 150.0);
}

#[test]
fn fill_width_is_floored_at_min() {
    let (rb, _) = resolve("{ x: 290, margin: { right: 20 } }", &BASIS);
    // 300 - 290 - 20 < 0: text-ish contexts floor at 1, cells at 0.
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 1.0);
    assert_eq!(rb.w_or_fill(&BASIS, 0.0), 0.0);
}

#[test]
fn content_box_insets_by_padding_and_clamps() {
    let (rb, d) = resolve(
        "{ padding: { top: 5, right: 8, bottom: 3, left: 2 } }",
        &BASIS,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.content_x(), 102.0);
    assert_eq!(rb.content_w(100.0), 90.0);
    assert_eq!(rb.content_h(50.0), 42.0);
    assert_eq!(rb.v_padding(), 8.0);
    // Padding wider than the box clamps at zero, never negative.
    assert_eq!(rb.content_w(5.0), 0.0);
    assert_eq!(rb.content_h(4.0), 0.0);
}

#[test]
fn hostile_parts_fall_back_with_diagnostics() {
    // 400000% of the 300pt basis = 1.2e6pt, past the ±1e6 cap.
    let (rb, d) = resolve(
        "{ x: \"400000%\", w: \"500000%\", margin: { top: \"600000%\" } }",
        &BASIS,
    );
    assert_eq!(
        d.iter().filter(|x| x.code == "length_out_of_range").count(),
        3
    );
    // Offsets/margins drop to 0, the width to unset (fill).
    assert_eq!(rb.x, 100.0);
    assert_eq!(rb.w, None);
    assert_eq!(rb.margin[0], 0.0);
}

#[test]
fn min_max_clamp_authored_width_and_height_at_resolve() {
    // maxWidth cuts a 50% (150pt) width to 120; minHeight lifts a 10%
    // (50pt) height to 80.
    let (rb, d) = resolve(
        "{ w: \"50%\", h: \"10%\", maxWidth: 120, minHeight: 80 }",
        &BASIS,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.w, Some(120.0));
    assert_eq!(rb.h, Some(80.0));
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 120.0);
}

#[test]
fn min_max_clamp_the_fill_width_too() {
    // No authored width: the fill (300pt) is capped by maxWidth 200.
    let (rb, d) = resolve("{ maxWidth: 200 }", &BASIS);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.w, None);
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 200.0);
    // minWidth floors a short fill.
    let (rb, _) = resolve("{ x: 250, minWidth: 100 }", &BASIS);
    assert_eq!(rb.w_or_fill(&BASIS, 1.0), 100.0);
}

#[test]
fn clamp_h_bounds_an_auto_height() {
    let (rb, _) = resolve("{ minHeight: 40, maxHeight: 90 }", &BASIS);
    assert_eq!(rb.clamp_h(20.0), 40.0);
    assert_eq!(rb.clamp_h(120.0), 90.0);
    assert_eq!(rb.clamp_h(60.0), 60.0);
    assert_eq!(rb.h_bounds(), (Some(40.0), Some(90.0)));
    // Unset bounds: clamp is a no-op and the accessor reports None.
    let (rb, _) = resolve("{}", &BASIS);
    assert_eq!(rb.clamp_h(60.0), 60.0);
    assert_eq!(rb.h_bounds(), (None, None));
}

#[test]
fn percent_min_height_against_auto_parent_drops() {
    let auto = Basis {
        x: 0.0,
        w: 300.0,
        h: None,
        font: shojiku_core::FontRel::default(),
        pct_w: None,
        fill_h: None,
    };
    let (rb, d) = resolve("{ minHeight: \"50%\" }", &auto);
    assert!(d.iter().any(|x| x.code == "percent_of_auto"));
    // The dropped bound leaves the auto height untouched.
    assert_eq!(rb.clamp_h(60.0), 60.0);
}

#[test]
fn auto_margin_sides_flag_and_resolve_to_zero() {
    let (rb, d) = resolve("{ w: 100, margin: { left: auto, top: 5 } }", &BASIS);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.margin_auto, [false, false, false, true]);
    // The auto side contributes 0 pt here; flex distributes it later.
    assert_eq!(rb.margin, [5.0, 0.0, 0.0, 0.0]);
    assert_eq!(rb.x, 100.0);

    let (rb, _) = resolve("{}", &BASIS);
    assert_eq!(rb.margin_auto, [false; 4]);
}

#[test]
fn border_h_subtracts_the_top_and_the_bottom_margin_from_the_outer_height() {
    let (rb, d) = resolve(
        "{ margin: { top: 3, right: 11, bottom: 5, left: 7 } }",
        &BASIS,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    // 40 - 3 (top) - 5 (bottom); the left (7) and right (11) margins are not
    // subtracted.
    assert_eq!(rb.border_h(40.0), 32.0);
}

/// `BASIS` with a parent that hands down an outer height of 40pt.
const FILL_40: Basis = Basis {
    fill_h: Some(40.0),
    ..BASIS
};

#[test]
fn h_or_fill_without_an_authored_height_is_the_handed_down_height_minus_the_vertical_margins() {
    let (rb, d) = resolve(
        "{ margin: { top: 3, right: 11, bottom: 5, left: 7 } }",
        &FILL_40,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    // 40 - 3 (top) - 5 (bottom); the left (7) and right (11) margins are not
    // subtracted.
    assert_eq!(rb.h_or_fill(&FILL_40), Some(32.0));
}

#[test]
fn h_or_fill_returns_the_authored_height_when_the_parent_also_hands_one_down() {
    let (rb, d) = resolve(
        "{ h: 12, margin: { top: 3, right: 11, bottom: 5, left: 7 } }",
        &FILL_40,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    // The authored 12pt is returned as is: the handed-down 40pt is not used
    // and the margins are not subtracted from the authored height.
    assert_eq!(rb.h_or_fill(&FILL_40), Some(12.0));
}

#[test]
fn h_or_fill_is_none_without_an_authored_height_and_without_a_handed_down_height() {
    let (rb, d) = resolve(
        "{ margin: { top: 3, right: 11, bottom: 5, left: 7 } }",
        &BASIS,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.h_or_fill(&BASIS), None);
}

#[test]
fn h_or_fill_is_none_when_the_top_or_the_bottom_margin_is_auto() {
    let (rb, d) = resolve("{ margin: { top: auto, bottom: 5 } }", &FILL_40);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.h_or_fill(&FILL_40), None);

    let (rb, d) = resolve("{ margin: { top: 3, bottom: auto } }", &FILL_40);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.h_or_fill(&FILL_40), None);
}

#[test]
fn h_or_fill_still_fills_when_the_left_and_the_right_margin_are_auto() {
    // Auto margins on the left and the right do not stop `h_or_fill` from
    // filling: 40 - 3 (top) - 5 (bottom).
    let (rb, d) = resolve(
        "{ margin: { top: 3, right: auto, bottom: 5, left: auto } }",
        &FILL_40,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.h_or_fill(&FILL_40), Some(32.0));
}

#[test]
fn h_or_fill_clamps_the_filled_height_to_max_height_and_min_height() {
    // The filled height is 40 - 3 (top) - 5 (bottom) = 32; maxHeight 20
    // lowers it to 20.
    let (rb, d) = resolve(
        "{ maxHeight: 20, margin: { top: 3, right: 11, bottom: 5, left: 7 } }",
        &FILL_40,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.h_or_fill(&FILL_40), Some(20.0));

    // minHeight 50 raises the same filled height of 32 to 50.
    let (rb, d) = resolve(
        "{ minHeight: 50, margin: { top: 3, right: 11, bottom: 5, left: 7 } }",
        &FILL_40,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.h_or_fill(&FILL_40), Some(50.0));
}

#[test]
fn h_or_fill_floors_the_filled_height_at_0_when_the_margins_exceed_the_handed_down_height() {
    let (rb, d) = resolve("{ margin: { top: 30, bottom: 20 } }", &FILL_40);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    // 40 - 30 (top) - 20 (bottom) = -10, raised to 0.
    assert_eq!(rb.h_or_fill(&FILL_40), Some(0.0));
}

#[test]
fn v_margin_adds_the_top_and_bottom_margins() {
    let (rb, d) = resolve(
        "{ margin: { top: 3, right: 100, bottom: 5, left: 200 } }",
        &BASIS,
    );
    assert!(d.is_empty(), "diagnostics: {d:?}");
    assert_eq!(rb.v_margin(), 8.0);
}

#[test]
fn outer_reach_is_the_distance_from_left_to_the_right_margin_edge() {
    let origin = Basis { x: 0.0, ..BASIS };
    let (rb, d) = resolve("{ x: 20, margin: { left: 10, right: 5 } }", &origin);
    assert!(d.is_empty(), "diagnostics: {d:?}");
    // The border box starts at 30 (offset 20 plus the left margin 10).
    assert_eq!(rb.x, 30.0);
    // (30 - 10) from the left edge to the border box, 100 wide, then the
    // right margin 5.
    assert_eq!(rb.outer_reach(100.0, 10.0), 125.0);
}

#[test]
fn clamp_w_bounds_a_width_to_min_and_max_width() {
    let (rb, _) = resolve("{ minWidth: 40, maxWidth: 90 }", &BASIS);
    assert_eq!(rb.clamp_w(20.0), 40.0);
    assert_eq!(rb.clamp_w(120.0), 90.0);
    assert_eq!(rb.clamp_w(60.0), 60.0);
    // Unset bounds: a no-op.
    let (rb, _) = resolve("{}", &BASIS);
    assert_eq!(rb.clamp_w(60.0), 60.0);
}

#[test]
fn auto_h_is_the_content_height_plus_the_vertical_padding_clamped_to_the_height_bounds() {
    let (rb, _) = resolve("{ padding: { top: 3, bottom: 5 } }", &BASIS);
    assert_eq!(rb.auto_h(20.0), 28.0);
    let (rb, _) = resolve(
        "{ padding: { top: 3, bottom: 5 }, minHeight: 40, maxHeight: 90 }",
        &BASIS,
    );
    // 20 + 8 = 28 is raised to minHeight 40; 100 + 8 = 108 is reduced to
    // maxHeight 90; 60 + 8 = 68 is unchanged.
    assert_eq!(rb.auto_h(20.0), 40.0);
    assert_eq!(rb.auto_h(100.0), 90.0);
    assert_eq!(rb.auto_h(60.0), 68.0);
}

#[test]
fn limit_h_is_the_authored_or_filled_height_else_the_region_height_clamped_to_the_bounds() {
    // An authored height wins over the region height.
    let (rb, _) = resolve("{ h: 30 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, Some(200.0)), Some(30.0));
    // The height in `fill_h` minus the vertical margins (40 - 3 - 5 = 32).
    let (rb, _) = resolve("{ margin: { top: 3, bottom: 5 } }", &FILL_40);
    assert_eq!(rb.limit_h(&FILL_40, Some(200.0)), Some(32.0));
    // The region height, unchanged without bounds and clamped with them.
    let (rb, _) = resolve("{}", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, Some(200.0)), Some(200.0));
    let (rb, _) = resolve("{ maxHeight: 25 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, Some(200.0)), Some(25.0));
    let (rb, _) = resolve("{ minHeight: 80 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, Some(40.0)), Some(80.0));
}

#[test]
fn limit_h_without_a_region_height_is_only_ever_a_max_height() {
    let (rb, _) = resolve("{ minHeight: 80 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, None), None);
    let (rb, _) = resolve("{ maxHeight: 25 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, None), Some(25.0));
}

#[test]
fn limit_h_treats_a_region_height_of_zero_as_not_definite() {
    let (rb, _) = resolve("{ maxHeight: 25 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, Some(0.0)), Some(25.0));
    let (rb, _) = resolve("{ minHeight: 80 }", &BASIS);
    assert_eq!(rb.limit_h(&BASIS, Some(0.0)), None);
}

#[test]
fn used_h_is_the_filled_height_when_there_is_one_else_the_auto_height() {
    // The height in `fill_h` minus the vertical margins (40 - 3 - 5 = 32) is
    // used instead of the content height.
    let (rb, _) = resolve(
        "{ margin: { top: 3, bottom: 5 }, padding: { top: 2, bottom: 4 } }",
        &FILL_40,
    );
    assert_eq!(rb.used_h(&FILL_40, 100.0), 32.0);
    // Without one, the content height plus the vertical padding (2 + 4),
    // clamped to maxHeight 50.
    let (rb, _) = resolve("{ padding: { top: 2, bottom: 4 }, maxHeight: 50 }", &BASIS);
    assert_eq!(rb.used_h(&BASIS, 30.0), 36.0);
    assert_eq!(rb.used_h(&BASIS, 100.0), 50.0);
}
