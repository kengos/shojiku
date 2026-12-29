//! Unit tests of the one judgement of a name's length.

use super::*;

#[test]
fn a_name_may_have_1000_characters() {
    assert_eq!(check(""), Ok(()));
    assert_eq!(check(&"n".repeat(1000)), Ok(()));
    assert_eq!(check(&"名".repeat(1000)), Ok(()));
}

#[test]
fn a_name_of_1001_characters_is_quoted_by_its_start() {
    let err = check(&"名".repeat(1001)).expect_err("over the limit");
    let start = "名".repeat(80);
    assert_eq!(
        err.to_string(),
        format!(
            "a name, a color or a pattern may have at most 1000 characters, \
             and this one is longer: `{start}…`"
        )
    );
}

/// The quotation is an [`Echo`]: a control character does not reach the
/// message.
#[test]
fn the_quotation_drops_control_characters() {
    let err = check(&format!("a\u{1b}[31m\n{}", "n".repeat(1001))).expect_err("over the limit");
    let message = err.to_string();
    assert!(message.contains("longer: `a[31mnnn"), "{message}");
    assert!(!message.contains(char::is_control), "{message}");
}
