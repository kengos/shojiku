//! The `yyyy-mm-dd` parser shared by params dates and era start dates.

use std::str::FromStr;
use time::{Date, Month};

/// Whether the year may carry a leading `-`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum YearSign {
    Unsigned,
    MinusAllowed,
}

/// Reads `yyyy-mm-dd` as a day that exists on the calendar. Each part is
/// ASCII digits, with or without zero padding; no part takes a `+`.
///
/// A leading `-` is the YEAR's sign, not a field separator, and is read only
/// under [`YearSign::MinusAllowed`].
pub(crate) fn parse_ymd(s: &str, sign: YearSign) -> Option<Date> {
    let (negative, rest) = match (sign, s.strip_prefix('-')) {
        (YearSign::MinusAllowed, Some(rest)) => (true, rest),
        _ => (false, s),
    };
    let mut parts = rest.split('-');
    // The year parses non-negative, so the negation cannot reach `i32::MIN`.
    let magnitude: i32 = digits(parts.next()?)?;
    let year = if negative { -magnitude } else { magnitude };
    let month: u8 = digits(parts.next()?)?;
    let day: u8 = digits(parts.next()?)?;
    if parts.next().is_some() {
        return None;
    }
    let month = Month::try_from(month).ok()?;
    Date::from_calendar_date(year, month, day).ok()
}

/// The number a field of ASCII digits spells. `FromStr` on the integer types
/// also takes a leading `+`.
fn digits<T: FromStr>(field: &str) -> Option<T> {
    if !field.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    field.parse().ok()
}
