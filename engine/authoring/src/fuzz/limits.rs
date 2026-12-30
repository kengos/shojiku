//! The limits harness the `authoring_limits` fuzz target and the corpus
//! replay test both run.
//!
//! A host hands [`Limits::from_json_pairs`] the members of a `limits` object
//! as it received them, so any key text and any JSON value reach it. The
//! harness reads one pair from each line of the input, works out the whole
//! answer those pairs must get from the listed rows ([`Limits::specs`])
//! alone, without calling the check of a host's pairs, and asserts that the
//! engine gave that answer: every refusal, in order, with what it carries;
//! or, when there is none, each given value in effect and every other limit
//! at its default. It also asserts that [`Limits::from_pairs`] gives the
//! same answer when every value is a whole number, and that a refusal
//! echoes its key within the inline echo cap.

use crate::limits::{LimitError, Limits};
use serde_json::Value;
use shojiku_core::{InputLimits, LimitSpec, OutOfRange};
use shojiku_diagnostics::{Echo, MAX_INLINE_ECHO};
use shojiku_image::ImageLimits;
use shojiku_layout::LayoutLimits;
use shojiku_render_png::PngLimits;
use std::collections::BTreeSet;

#[cfg(test)]
mod tests;

/// The most lines the harness reads as pairs, so one input costs a bounded
/// number of checks.
const MAX_PAIRS: usize = 64;

/// Which results one input reached, for the replay test's positive
/// controls. Each flag is set after the assertions on that result passed.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct LimitPaths {
    /// The pairs were accepted and changed a limit from its default.
    pub accepted: bool,
    /// A key was refused as unknown.
    pub unknown: bool,
    /// A value was refused as not a whole number.
    pub not_integer: bool,
    /// A key was refused as given twice.
    pub duplicate: bool,
    /// A value was refused as out of range.
    pub out_of_range: bool,
}

/// The answer to some pairs: the limits, or every refusal.
type Answer = Result<Limits, Vec<LimitError>>;

/// Reads each of the first [`MAX_PAIRS`] lines of `input` as `key=value`,
/// the value as JSON (as a JSON string when it does not parse as JSON, and
/// a line without `=` as a key with the string `""`), hands the pairs to
/// [`Limits::from_json_pairs`] and asserts what the module documentation
/// says of the answer.
///
/// # Panics
///
/// Panics when the answer is not the expected one; the message says how.
pub fn limits(input: &str) -> LimitPaths {
    let pairs: Vec<(String, Value)> = input.lines().take(MAX_PAIRS).map(pair).collect();
    let answer = Limits::from_json_pairs(&pairs);
    assert_expected(&pairs, &answer);
    assert_agrees(&pairs, &answer);
    reached(&answer)
}

/// One line as a pair.
fn pair(line: &str) -> (String, Value) {
    let (key, value) = line.split_once('=').unwrap_or((line, ""));
    let value = serde_json::from_str(value).unwrap_or_else(|_| Value::String(value.to_string()));
    (key.to_string(), value)
}

/// The engine's `answer` to `pairs` is the expected one, whole.
fn assert_expected(pairs: &[(String, Value)], answer: &Answer) {
    let refusals = expected_refusals(pairs);
    let expected = if refusals.is_empty() {
        Ok(expected_values(pairs))
    } else {
        Err(refusals)
    };
    assert_eq!(
        answer.as_ref().map(in_effect).map_err(Clone::clone),
        expected,
        "the engine's answer (left) is not the one these pairs must get"
    );
}

/// The refusals `pairs` must get, in order, read from the listed rows.
fn expected_refusals(pairs: &[(String, Value)]) -> Vec<LimitError> {
    let mut seen = BTreeSet::new();
    pairs
        .iter()
        .filter_map(|(key, value)| {
            let echo = || Echo::inline(key);
            if !seen.insert(key.as_str()) {
                return Some(LimitError::Duplicate { key: echo() });
            }
            let Some(row) = Limits::specs().find(|row| row.key == key) else {
                return Some(LimitError::UnknownKey { key: echo() });
            };
            let Some(given) = value.as_u64() else {
                return Some(LimitError::NotAnInteger { key: echo() });
            };
            (given == 0 || given > row.most).then_some(LimitError::OutOfRange(OutOfRange {
                key: row.key,
                given,
                most: row.most,
            }))
        })
        .collect()
}

/// The value each listed limit must have once `pairs`, none of them refused,
/// are accepted: the one given, else the default.
fn expected_values(pairs: &[(String, Value)]) -> Vec<(&'static str, u64)> {
    Limits::specs()
        .map(|row| {
            let given = pairs.iter().find(|(key, _)| row.key == key);
            let given = given.and_then(|(_, value)| value.as_u64());
            (row.key, given.unwrap_or(row.default))
        })
        .collect()
}

/// The value of each limit in `limits`, in the order of [`Limits::specs`].
/// Taken apart without `..`: a crate bundled into [`Limits`] does not
/// compile here until its values are read.
fn in_effect(limits: &Limits) -> Vec<(&'static str, u64)> {
    let Limits {
        input,
        layout,
        image,
        png,
    } = limits;
    let mut all = values(InputLimits::SPECS, input);
    all.extend(values(LayoutLimits::SPECS, layout));
    all.extend(values(ImageLimits::SPECS, image));
    all.extend(values(PngLimits::SPECS, png));
    all
}

/// The value of each row of one owner's table in `limits`.
fn values<T>(specs: &[LimitSpec<T>], limits: &T) -> Vec<(&'static str, u64)> {
    let specs = specs.iter();
    specs.map(|spec| (spec.key, spec.value(limits))).collect()
}

/// [`Limits::from_pairs`] gives the same `answer` as the JSON pairs when
/// every value is a whole number (it takes no other).
fn assert_agrees(pairs: &[(String, Value)], answer: &Answer) {
    let whole: Option<Vec<(&str, u64)>> = pairs
        .iter()
        .map(|(key, value)| Some((key.as_str(), value.as_u64()?)))
        .collect();
    if let Some(whole) = whole {
        assert_eq!(
            Limits::from_pairs(whole),
            *answer,
            "the JSON pairs and their numbers got different answers"
        );
    }
}

/// The results in `answer`, each key of a refusal checked against the echo
/// cap.
fn reached(answer: &Answer) -> LimitPaths {
    let mut paths = LimitPaths::default();
    match answer {
        Ok(limits) => paths.accepted = *limits != Limits::default(),
        Err(errors) => {
            for error in errors {
                mark(error, &mut paths);
            }
        }
    }
    paths
}

/// Marks the kind of one refusal.
fn mark(error: &LimitError, paths: &mut LimitPaths) {
    match error {
        LimitError::UnknownKey { key } => {
            assert_echoed(key);
            paths.unknown = true;
        }
        LimitError::NotAnInteger { key } => {
            assert_echoed(key);
            paths.not_integer = true;
        }
        LimitError::Duplicate { key } => {
            assert_echoed(key);
            paths.duplicate = true;
        }
        LimitError::OutOfRange(_) => paths.out_of_range = true,
    }
}

/// A key in a refusal is clipped to the inline cap, plus one character for
/// the mark of a cut. (That it holds no control character is what the
/// [`Echo`] type already guarantees.)
fn assert_echoed(key: &Echo) {
    assert!(
        key.chars().count() <= MAX_INLINE_ECHO + 1,
        "a key was echoed past the cap"
    );
}
