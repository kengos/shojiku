//! The limits as flags of a program that reads its command line with clap: a
//! flag for each row, and the values a command line gave them. Every such
//! host makes its flags here, so a limit is written the same way on each.
//!
//! Behind the feature `clap`, so a host without a command line does not link
//! clap. What a host does with the pairs (the check, the exit code) is its own.

use super::LimitRow;
use clap::{Arg, ArgAction, ArgMatches, value_parser};

/// The heading of the limits in `--help`, for a flag about limits that a host
/// adds to [`flags`] too. It says how to get from the key an error names to
/// the flag.
pub const HEADING: &str =
    "Limits (a whole number, 1 or more; an error calls `--max-pages` `maxPages`)";

/// A flag for each row, `--max-pages <N>` for `maxPages`, with the key as its
/// id. A limit given twice is kept twice, for the check to refuse. The flags
/// are in `--help` and not in `-h`, which they would fill.
pub fn flags(rows: impl IntoIterator<Item = LimitRow>) -> impl Iterator<Item = Arg> {
    rows.into_iter().map(|row| {
        Arg::new(row.key)
            .long(row.flag())
            .value_name("N")
            .value_parser(value_parser!(u64))
            .action(ArgAction::Append)
            .help(row.flag_help())
            .help_heading(HEADING)
            .hide_short_help(true)
    })
}

/// The pairs a command line gave the [`flags`] of the same `rows`, each after
/// its place on that line, in the order of the places. They are not checked:
/// [`from_pairs`](super::from_pairs) does that. A host with another flag for
/// limits puts its pairs in by their places
/// ([`ArgMatches::indices_of`]).
#[must_use]
pub fn given(
    matches: &ArgMatches,
    rows: impl IntoIterator<Item = LimitRow>,
) -> Vec<(usize, (&'static str, u64))> {
    let mut given = Vec::new();
    for LimitRow { key, .. } in rows {
        let places = matches.indices_of(key).unwrap_or_default();
        let values = matches.get_many::<u64>(key).unwrap_or_default();
        given.extend(places.zip(values.map(|value| (key, *value))));
    }
    given.sort_by_key(|(place, _)| *place);
    given
}

#[cfg(test)]
mod tests;
