//! The `yyyy-mm-dd` parser shared by params dates and era start dates.

use time::{Date, Month};

/// Whether the year may carry a leading `-`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum YearSign {
    Unsigned,
    MinusAllowed,
}

/// Reads `yyyy-mm-dd` as a day that exists on the calendar.
///
/// A leading `-` is the YEAR's sign, not a field separator, and is read only
/// under [`YearSign::MinusAllowed`].
pub(crate) fn parse_ymd(s: &str, sign: YearSign) -> Option<Date> {
    let (negative, rest) = match (sign, s.strip_prefix('-')) {
        (YearSign::MinusAllowed, Some(rest)) => (true, rest),
        _ => (false, s),
    };
    let mut parts = rest.split('-');
    let year_field = parts.next()?;
    // `i32::from_str` accepts a leading `+`, which after the strip above would
    // make `-+542-01-01` parse.
    if sign == YearSign::MinusAllowed && year_field.starts_with('+') {
        return None;
    }
    // Any `-` was consumed above or split on, so this field parses
    // non-negative and the negation cannot reach `i32::MIN`.
    let magnitude: i32 = year_field.parse().ok()?;
    let year = if negative { -magnitude } else { magnitude };
    let month: u8 = parts.next()?.parse().ok()?;
    let day: u8 = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    let month = Month::try_from(month).ok()?;
    Date::from_calendar_date(year, month, day).ok()
}
