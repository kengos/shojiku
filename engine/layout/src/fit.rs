//! The one tolerance of "does it still fit?": [`exceeds`] compares an
//! extent with a limit, [`fit_count`] counts the whole steps that fit, and
//! both let an excess of [`OVERFLOW_EPS`] pass. A fit comparison that
//! allows a slack calls one of them rather than writing its own, so the
//! crate has one value for it. They decide the overflow warnings, whether
//! content still fits (the flow cursor, `keepTogether`), and how many
//! lines, columns, list entries and grid rows do.
//!
//! The module depends on no other module, so any part of the crate can use
//! it without a dependency cycle.

/// Slack for overflow verdicts, in pt: an excess at or below this
/// is float noise from `%`/physical-unit resolution and text measuring,
/// not an authoring error.
pub(crate) const OVERFLOW_EPS: f64 = 0.01;

/// Whether `extent` reaches past `limit` by more than [`OVERFLOW_EPS`].
/// A fit check is its negation.
pub(crate) fn exceeds(extent: f64, limit: f64) -> bool {
    extent > limit + OVERFLOW_EPS
}

/// How many whole `pitch`-sized steps fit in `avail`, with the same
/// slack as [`exceeds`]: `n` steps count when their total ends at most
/// [`OVERFLOW_EPS`] past `avail`. `pitch` must be positive; a negative
/// `avail` saturates the count to 0.
pub(crate) fn fit_count(avail: f64, pitch: f64) -> usize {
    ((avail + OVERFLOW_EPS) / pitch).floor() as usize
}

#[cfg(test)]
mod tests;
