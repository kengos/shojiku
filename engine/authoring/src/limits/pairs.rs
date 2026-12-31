//! The check of a host's `(key, value)` pairs against a table of limits,
//! and why a pair is refused. Generic over the table, so a host with limits
//! of its own beside the engine's has one check read both.

use serde_json::Value;
use shojiku_core::OutOfRange;
use shojiku_core::limit::{Set, Table};
use shojiku_diagnostics::Echo;
use std::collections::BTreeSet;

/// Why one `(key, value)` pair of a host was refused. A key the host gave is
/// carried as an [`Echo`]: clipped, and free of control characters.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum LimitError {
    /// No limit has this key.
    #[error("unknown limit `{key}`")]
    UnknownKey { key: Echo },
    /// The value of a known key is not a whole number of zero or more.
    #[error("the limit `{key}` must be a whole number")]
    NotAnInteger { key: Echo },
    /// The key came earlier among the same pairs.
    #[error("the limit `{key}` is given twice")]
    Duplicate { key: Echo },
    /// The value is 0 or larger than the most the limit accepts.
    #[error("the limit `{}` is {}; it must be from 1 to {}", .0.key, .0.given, .0.most)]
    OutOfRange(OutOfRange),
}

/// The one line a host answers with when it refuses its pairs: each refusal
/// in its own words, in the order given.
#[must_use]
pub fn refusals(errors: &[LimitError]) -> String {
    let texts: Vec<String> = errors.iter().map(ToString::to_string).collect();
    texts.join("; ")
}

/// The table `T` with the limits a host named set, the rest at their
/// defaults. `T` is [`Limits`](crate::Limits) for the engine's limits alone
/// ([`Limits::from_pairs`](crate::Limits::from_pairs)); a host with limits of
/// its own passes a struct that holds a `Limits` and its own table and offers
/// a pair to each in turn.
///
/// # Errors
/// Every pair that is refused, in the order given, and one refusal for each:
/// a key given a second time, else a key that no limit of `T` has, else a
/// value outside 1 to the most.
pub fn from_pairs<'a, T: Table + Default>(
    pairs: impl IntoIterator<Item = (&'a str, u64)>,
) -> Result<T, Vec<LimitError>> {
    read(pairs.into_iter().map(|(key, value)| (key, Some(value))))
}

/// [`from_pairs`] for the members of a JSON `limits` object, in the order
/// written and with any repeated key kept, so that a repeat is reported
/// instead of the later value winning.
///
/// A value must be a JSON integer from 0 to `u64::MAX`. A number written
/// with a fraction or an exponent is not one even when it is whole
/// (`1000.0`, `1e3`), and neither is an integer past `u64::MAX`.
///
/// # Errors
/// As [`from_pairs`], and, on a key that exists and is given once, a value
/// that is not such an integer (also a string, a negative number, a boolean,
/// `null`, an array, an object), before its range is looked at.
pub fn from_json_pairs<T: Table + Default>(
    pairs: &[(String, Value)],
) -> Result<T, Vec<LimitError>> {
    read(
        pairs
            .iter()
            .map(|(key, value)| (key.as_str(), value.as_u64())),
    )
}

/// Checks every pair and keeps every refusal; a value of `None` is one that
/// was not a whole number.
fn read<'a, T: Table + Default>(
    pairs: impl Iterator<Item = (&'a str, Option<u64>)>,
) -> Result<T, Vec<LimitError>> {
    let mut limits = T::default();
    let mut seen = BTreeSet::new();
    let mut errors = Vec::new();
    for (key, value) in pairs {
        let first = seen.insert(key);
        if let Err(error) = take(&mut limits, first, key, value) {
            errors.push(error);
        }
    }
    if errors.is_empty() {
        Ok(limits)
    } else {
        Err(errors)
    }
}

/// One pair, offered to the table when nothing refuses it first.
fn take<T: Table>(
    limits: &mut T,
    first: bool,
    key: &str,
    value: Option<u64>,
) -> Result<(), LimitError> {
    judge(first, T::has(key), key, value, &mut |value| {
        limits.set(key, value)
    })
}

/// The refusal of one pair, or `Ok` when `set` took its value. A repeat is
/// refused before the key is looked up, and an unknown key before its
/// value's type, so each pair has one refusal and it is the first thing to
/// correct. Whether the key is known was asked once, of [`Table::has`]
/// (`known`); a table whose `set` then disowns the key is answered as if
/// `has` had. Not generic over the table, so that it is one function for
/// every table.
fn judge(
    first: bool,
    known: bool,
    key: &str,
    value: Option<u64>,
    set: &mut dyn FnMut(u64) -> Set,
) -> Result<(), LimitError> {
    let echo = || Echo::inline(key);
    if !first {
        return Err(LimitError::Duplicate { key: echo() });
    }
    if !known {
        return Err(LimitError::UnknownKey { key: echo() });
    }
    let Some(value) = value else {
        return Err(LimitError::NotAnInteger { key: echo() });
    };
    match set(value) {
        Set::Done => Ok(()),
        Set::OutOfRange(out) => Err(LimitError::OutOfRange(out)),
        Set::NotMine => Err(LimitError::UnknownKey { key: echo() }),
    }
}

#[cfg(test)]
mod tests;
