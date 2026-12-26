//! Unit tests for the tokenizer's Thai split: which tokens a word becomes,
//! which characters and span tags each holds, and how much storage the
//! tokens reserve.

use super::*;
use shojiku_core::TextSpacingTrim;

/// "ภาษาไทย": ภาษา ("language") + ไทย ("Thai"), no space between them.
const LANGUAGE: &str = "ภาษาไทย";

/// The words `parts` tokenizes to, the chars of `parts[i]` tagged with span
/// `i`. Panics on a token of another kind.
fn words(parts: &[&str]) -> Vec<Vec<Styled>> {
    let spans: Vec<RichSpan> = parts
        .iter()
        .map(|&text| RichSpan {
            text,
            faces: &[],
            size: 10.0,
            letter_spacing: 0.0,
            orient: None,
            combine: None,
            trim: TextSpacingTrim::SpaceAll,
        })
        .collect();
    let paragraph: Vec<Styled> = parts
        .iter()
        .enumerate()
        .flat_map(|(si, text)| text.chars().map(move |c| (c, si)))
        .collect();
    tokenize(&spans, &paragraph)
        .into_iter()
        .map(|token| match token {
            Token::Word(word) => word,
            other => panic!("expected only words, got {other:?}"),
        })
        .collect()
}

fn texts(words: &[Vec<Styled>]) -> Vec<String> {
    words
        .iter()
        .map(|word| word.iter().map(|&(c, _)| c).collect())
        .collect()
}

#[test]
fn a_thai_word_becomes_one_token_per_segment() {
    assert_eq!(texts(&words(&[LANGUAGE])), ["ภาษา", "ไทย"]);
    assert_eq!(
        texts(&words(&["abcภาษาไทยภาษา"])),
        ["abcภาษา", "ไทย", "ภาษา"],
    );
}

#[test]
fn a_thai_word_without_a_boundary_stays_one_token() {
    assert_eq!(texts(&words(&["ไทย"])), ["ไทย"]);
}

#[test]
fn each_segment_keeps_the_span_of_every_character() {
    assert_eq!(
        words(&["ภา", "ษาไทย"]),
        [
            vec![('ภ', 0), ('า', 0), ('ษ', 1), ('า', 1)],
            vec![('ไ', 1), ('ท', 1), ('ย', 1)],
        ],
    );
}

#[test]
fn the_segments_of_a_long_word_reserve_storage_for_their_own_characters_only() {
    let text = LANGUAGE.repeat(300);
    let words = words(&[&text]);
    assert_eq!(texts(&words), ["ภาษา", "ไทย"].repeat(300));
    let chars = text.chars().count();
    let reserved: usize = words.iter().map(Vec::capacity).sum();
    assert!(
        reserved <= 2 * chars,
        "{chars} characters reserve room for {reserved}",
    );
}
