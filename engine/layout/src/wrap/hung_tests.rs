//! Integration tests for hanging-aware wrapping (`wrap_text_chain_hung`):
//! the kinsoku×hang hand-off over real faces, and runs of commas.

use super::*;
use crate::font::test_support::ja_store;
use shojiku_core::HangingPunctuation::{AllowEnd, ForceEnd};

/// The fixed-pitch face: every fullwidth glyph exactly 1em, so a 10pt font
/// in a `chars × 10pt` box fits exactly `chars` per line.
fn fixed() -> &'static FontFace {
    ja_store().get("biz-ud-gothic").expect("biz-ud-gothic face")
}

fn texts(lines: &[WrappedLine]) -> Vec<String> {
    lines.iter().map(WrappedLine::text).collect()
}

#[test]
fn hanging_a_full_stop_never_exposes_a_closing_bracket() {
    // 「…。」 pattern: "ああああ。」い" in a 4-char box wraps the tail as
    // 。」い. Hanging 。 would leave 」 at a line head, so the hang pass
    // refuses and kinsoku pushes out instead (あ moves down) — exactly the
    // no-hang result. No line may ever begin with 」.
    let f = fixed();
    let lines = wrap_text_chain_hung(
        &[f],
        "ああああ。」い",
        10.0,
        40.0,
        LineBreak::Normal,
        0.0,
        AllowEnd,
        TextSpacingTrim::SpaceAll,
    );
    assert_eq!(texts(&lines), vec!["あああ", "あ。」い"]);
    assert!(lines.iter().all(|l| !l.hung));
}

#[test]
fn hanging_a_full_stop_never_exposes_a_closing_quote() {
    // The Chinese twin of the 。」 case above: 。” is just as illegal a
    // line head, so the hang pass must refuse there too and leave the
    // pair for kinsoku push-out.
    let f = fixed();
    let lines = wrap_text_chain_hung(
        &[f],
        "ああああ。”い",
        10.0,
        40.0,
        LineBreak::Normal,
        0.0,
        AllowEnd,
        TextSpacingTrim::SpaceAll,
    );
    assert_eq!(texts(&lines), vec!["あああ", "あ。”い"]);
    assert!(lines.iter().all(|l| !l.hung));
}

#[test]
fn a_lone_full_stop_still_hangs_when_the_rest_is_legal() {
    // Same shape without the bracket: "ああああ。い" hangs the 。 (one
    // line fewer than the kinsoku push-out would give).
    let f = fixed();
    let lines = wrap_text_chain_hung(
        &[f],
        "ああああ。い",
        10.0,
        40.0,
        LineBreak::Normal,
        0.0,
        AllowEnd,
        TextSpacingTrim::SpaceAll,
    );
    assert_eq!(texts(&lines), vec!["ああああ。", "い"]);
    assert!(lines[0].hung);
}

#[test]
fn an_opener_at_a_line_end_moves_down_even_when_the_next_head_could_hang() {
    let f = fixed();
    let lines = wrap_text_chain_hung(
        &[f],
        "ああああ「、う",
        10.0,
        50.0,
        LineBreak::Normal,
        0.0,
        AllowEnd,
        TextSpacingTrim::SpaceAll,
    );
    assert_eq!(texts(&lines), vec!["ああああ", "「、う"]);
    assert!(lines.iter().all(|l| !l.hung));
}

#[test]
fn every_hanging_mode_leaves_a_leader_run_to_kinsoku() {
    let f = fixed();
    for hanging in [HangingPunctuation::None, AllowEnd, ForceEnd] {
        let lines = wrap_text_chain_hung(
            &[f],
            "目次・・・・・・・・・・・・１",
            10.0,
            50.0,
            LineBreak::Normal,
            0.0,
            hanging,
            TextSpacingTrim::SpaceAll,
        );
        assert_eq!(
            texts(&lines),
            vec!["目", "次・・・・・・・・", "・・・・１"],
            "{hanging:?}"
        );
        assert!(lines.iter().all(|l| !l.hung), "{hanging:?}");
    }
}

#[test]
fn a_comma_run_keeps_its_lines_and_hangs_only_the_comma_left_over() {
    // No break inside the run is allowed, so every line stays at the box
    // width; the comma alone on the last line is the only one that hangs.
    let f = fixed();
    let text: String = std::iter::once('あ')
        .chain(std::iter::repeat_n('、', 10_000))
        .collect();
    let lines = wrap_text_chain_hung(
        &[f],
        &text,
        10.0,
        100.0,
        LineBreak::Normal,
        0.0,
        AllowEnd,
        TextSpacingTrim::SpaceAll,
    );
    assert_eq!(texts(&lines).concat(), text, "no character may be lost");
    assert_eq!(lines.len(), 1000);
    assert_eq!(lines[0].text(), "あ、、、、、、、、、");
    assert_eq!(lines[999].text(), "、".repeat(11));
    let hung: Vec<usize> = (0..lines.len()).filter(|&i| lines[i].hung).collect();
    assert_eq!(hung, vec![999]);
}
