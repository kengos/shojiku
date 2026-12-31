//! The limits of the layout that a host can set: the fields, their defaults
//! and their table rows, in one file.

use shojiku_core::LimitSpec;
use shojiku_core::limit::{self, Set, Table};

/// The default of `maxPages`. It keeps a runaway template from adding pages
/// without end.
const MAX_PAGES: usize = 500;

/// The default of `maxListEntries`. Params are untrusted, and every rendered
/// entry of a list is measured.
const MAX_LIST_ENTRIES: usize = 1_000;

/// The most `maxPages` can be: `u32::MAX - 1`.
///
/// It is a range, not a promise of safety: the host that raises the limit
/// answers for the memory. The page count is only compared with the limit;
/// no sum is made of it and nothing is allocated by it.
const MOST_PAGES: u64 = 4_294_967_294;

/// The most `maxListEntries` can be: `u32::MAX`, what a `usize` of 32 bits
/// holds. The limit is only the smaller of two numbers with the entries the
/// params hold, so no sum is made of it, and the list is allocated for the
/// entries kept, never for the limit.
const MOST_LIST_ENTRIES: u64 = 4_294_967_295;

/// The limits of one layout. A field changes only through
/// [`LayoutLimits::set`], which checks the value against the field's row of
/// [`LayoutLimits::SPECS`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LayoutLimits {
    max_pages: usize,
    max_list_entries: usize,
}

impl Default for LayoutLimits {
    fn default() -> Self {
        Self {
            max_pages: MAX_PAGES,
            max_list_entries: MAX_LIST_ENTRIES,
        }
    }
}

impl LayoutLimits {
    /// One row for each field: its key, the most it can be and what it
    /// bounds.
    pub const SPECS: &'static [LimitSpec<Self>] = &[
        LimitSpec::new(
            "maxPages",
            MOST_PAGES,
            "The most pages one document may have.",
            |limits| limits.max_pages as u64,
            |limits, value| {
                limits.max_pages = value as usize;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxListEntries",
            MOST_LIST_ENTRIES,
            "The most entries one list draws; the entries past it are counted \
             in the list's overflow line.",
            |limits| limits.max_list_entries as u64,
            |limits, value| {
                limits.max_list_entries = value as usize;
                Ok(())
            },
        ),
    ];

    /// Sets the limit `key` to `value`, which must be from 1 to the most of
    /// its row. A key of another crate is [`Set::NotMine`].
    pub fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(Self::SPECS, self, key, value)
    }

    /// The most pages one document may have.
    #[must_use]
    pub fn max_pages(&self) -> usize {
        self.max_pages
    }

    /// The most entries one list draws. The entries past it still count into
    /// the overflow line's `{count}`.
    #[must_use]
    pub fn max_list_entries(&self) -> usize {
        self.max_list_entries
    }
}

/// The setting that raises a page limit of `max_pages`, if one can.
pub(crate) fn pages_setting(max_pages: usize) -> Option<&'static str> {
    limit::setting(LayoutLimits::SPECS, "maxPages", max_pages as u64)
}

impl Table for LayoutLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        Self::set(self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(Self::SPECS, key)
    }
}

#[cfg(test)]
mod tests;
