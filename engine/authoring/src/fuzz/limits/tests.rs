//! The limits fuzz harness over each result it tells apart: accepted pairs
//! (changed and unchanged), and each kind of refusal; and over wrong
//! answers, each the engine's own with one thing changed, which must fail.

use super::*;
use serde_json::json;

/// An unlisted key and a value past the most of a listed one, with the
/// engine's answer, which passes.
fn refused() -> (Vec<(String, Value)>, Vec<LimitError>) {
    let pairs = vec![
        ("maxPagez".to_string(), json!(1)),
        ("maxPreviewPixels".to_string(), json!(536_870_912)),
    ];
    let errors = Limits::from_json_pairs(&pairs).expect_err("both pairs are refused");
    assert_eq!(errors.len(), 2);
    assert_expected(&pairs, &Err(errors.clone()));
    (pairs, errors)
}

fn paths(input: &str) -> LimitPaths {
    limits(input)
}

#[test]
fn accepted_pairs_are_marked_when_they_change_a_limit() {
    let changed = LimitPaths {
        accepted: true,
        ..LimitPaths::default()
    };
    assert_eq!(paths("maxPreviewPixels=1000"), changed);
    assert_eq!(paths("maxPreviewPixels=536870911\n"), changed);
    // The default written out, and no pair at all, change nothing.
    assert_eq!(paths("maxPreviewPixels=64000000"), LimitPaths::default());
    assert_eq!(paths(""), LimitPaths::default());
}

#[test]
fn each_kind_of_refusal_is_marked() {
    assert_eq!(
        paths("maxPagez=10"),
        LimitPaths {
            unknown: true,
            ..LimitPaths::default()
        }
    );
    // A line without `=` is a key with a string value.
    assert_eq!(
        paths("maxPreviewPixels"),
        LimitPaths {
            not_integer: true,
            ..LimitPaths::default()
        }
    );
    assert_eq!(
        paths("maxPreviewPixels=1.5"),
        LimitPaths {
            not_integer: true,
            ..LimitPaths::default()
        }
    );
    assert_eq!(
        paths("maxPreviewPixels=1\nmaxPreviewPixels=2"),
        LimitPaths {
            duplicate: true,
            ..LimitPaths::default()
        }
    );
    assert_eq!(
        paths("maxPreviewPixels=0"),
        LimitPaths {
            out_of_range: true,
            ..LimitPaths::default()
        }
    );
}

#[test]
fn every_kind_in_one_input_and_a_hostile_key() {
    let long = "k".repeat(300);
    let input = format!(
        "maxPreviewPixels=536870912\nmaxPreviewPixels=\"1\"\nmax\u{1b}[0mPages=1\n{long}=1\nmaxPreviewPixels=[1"
    );
    assert_eq!(
        paths(&input),
        LimitPaths {
            accepted: false,
            unknown: true,
            not_integer: false,
            duplicate: true,
            out_of_range: true,
        }
    );
}

#[test]
fn only_the_first_64_lines_are_read() {
    // 64 unknown keys, then a line that would be a refusal of another kind.
    let mut input: String = (0..64).map(|i| format!("key{i}=1\n")).collect();
    input.push_str("maxPreviewPixels=0\n");
    assert_eq!(
        paths(&input),
        LimitPaths {
            unknown: true,
            ..LimitPaths::default()
        }
    );
}

#[test]
#[should_panic(expected = "is not the one these pairs must get")]
fn a_dropped_refusal_fails() {
    let (pairs, mut errors) = refused();
    errors.pop();
    assert_expected(&pairs, &Err(errors));
}

#[test]
#[should_panic(expected = "is not the one these pairs must get")]
fn refusals_in_another_order_fail() {
    let (pairs, mut errors) = refused();
    errors.swap(0, 1);
    assert_expected(&pairs, &Err(errors));
}

#[test]
#[should_panic(expected = "is not the one these pairs must get")]
fn a_refusal_of_the_wrong_kind_fails() {
    let (pairs, mut errors) = refused();
    errors[1] = LimitError::NotAnInteger {
        key: Echo::inline("maxPreviewPixels"),
    };
    assert_expected(&pairs, &Err(errors));
}

#[test]
#[should_panic(expected = "is not the one these pairs must get")]
fn an_out_of_range_refusal_with_another_given_value_fails() {
    let (pairs, mut errors) = refused();
    errors[1] = LimitError::OutOfRange(OutOfRange {
        key: "maxPreviewPixels",
        given: 536_870_913,
        most: 536_870_911,
    });
    assert_expected(&pairs, &Err(errors));
}

#[test]
#[should_panic(expected = "is not the one these pairs must get")]
fn refused_pairs_that_were_accepted_fail() {
    let (pairs, _) = refused();
    assert_expected(&pairs, &Ok(Limits::default()));
}

#[test]
#[should_panic(expected = "is not the one these pairs must get")]
fn an_accepted_value_that_is_not_in_effect_fails() {
    let pairs = [("maxPreviewPixels".to_string(), json!(5))];
    assert_expected(&pairs, &Ok(Limits::default()));
}

#[test]
#[should_panic(expected = "the JSON pairs and their numbers got different answers")]
fn an_answer_the_numbers_alone_do_not_get_fails() {
    let pairs = [("maxPreviewPixels".to_string(), json!(5))];
    assert_agrees(&pairs, &Ok(Limits::default()));
}

#[test]
#[should_panic(expected = "a key was echoed past the cap")]
fn a_key_echoed_past_the_inline_cap_fails() {
    // 82 characters: one more than the cap of 80 and the mark of a cut.
    assert_echoed(&Echo::clipped_to(&"k".repeat(82), 200));
}

#[test]
fn a_key_echoed_at_the_inline_cap_with_its_mark_passes() {
    assert_echoed(&Echo::clipped_to(&"k".repeat(81), 200));
}
