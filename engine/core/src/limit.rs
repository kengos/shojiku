//! The row type of a table of limits that a host can set, and the one check
//! every such table shares. It names no limit: each crate that owns limits
//! keeps its rows in its own `limits.rs`, this crate too.

/// One limit of the limits struct `T`: its key, the range it accepts and how
/// to read and write its field. A row is built with [`LimitSpec::new`] and
/// read with [`LimitSpec::value`]; only [`set`] writes through it, so no
/// value reaches a field without the check.
#[derive(Debug)]
pub struct LimitSpec<T> {
    /// The name a host gives the limit, such as `maxPages`.
    pub key: &'static str,
    /// The largest value accepted. The smallest is always 1. For a limit that
    /// can only be lowered, this is its default.
    pub most: u64,
    /// One sentence for the reference table: what the limit bounds.
    pub doc: &'static str,
    get: fn(&T) -> u64,
    set: fn(&mut T, u64) -> Result<(), u64>,
}

impl<T> LimitSpec<T> {
    /// A row. `get` reads the value in effect. `set` writes one: [`set`]
    /// calls it only with a value from 1 to `most`, and it answers `Ok(())`
    /// unless the field's owner has a most of its own that the value passes,
    /// which it then answers as `Err(most)` and writes nothing.
    pub const fn new(
        key: &'static str,
        most: u64,
        doc: &'static str,
        get: fn(&T) -> u64,
        set: fn(&mut T, u64) -> Result<(), u64>,
    ) -> Self {
        Self {
            key,
            most,
            doc,
            get,
            set,
        }
    }

    /// The value of this limit in effect in `limits`.
    pub fn value(&self, limits: &T) -> u64 {
        (self.get)(limits)
    }
}

/// A value outside the range of its limit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OutOfRange {
    /// The key of the limit.
    pub key: &'static str,
    /// The value given.
    pub given: u64,
    /// The largest value the limit accepts; the smallest is 1.
    pub most: u64,
}

/// What became of one `(key, value)` pair offered to a table.
#[must_use = "`NotMine` and `OutOfRange` mean that nothing was set"]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Set {
    /// No row of the table has this key; another table may.
    NotMine,
    /// The value is now in effect.
    Done,
    /// The key is a row of the table and the value is outside its range.
    /// Nothing changed.
    OutOfRange(OutOfRange),
}

impl Set {
    /// This answer, or that of `next` when no row of the table asked had the
    /// key: how a struct that holds several tables offers a pair to each in
    /// turn.
    pub fn or_else(self, next: impl FnOnce() -> Set) -> Set {
        match self {
            Set::NotMine => next(),
            answer => answer,
        }
    }
}

/// A table of limits: something a `(key, value)` pair can be offered to.
/// Each `…Limits` struct is one, and so is a struct that holds several and
/// offers the pair to each in turn, which is how a host puts limits of its
/// own beside the engine's and has one check read both.
pub trait Table {
    /// Sets the limit `key` to `value` when the table has that key and the
    /// value is in its range. Anything else changes nothing.
    fn set(&mut self, key: &str, value: u64) -> Set;

    /// Whether the table has a limit `key`: whether [`Table::set`] would
    /// answer anything but [`Set::NotMine`] for it.
    fn has(key: &str) -> bool;
}

/// Whether a row of `specs` has the key `key`: [`Table::has`] of a table
/// that is one slice of rows.
pub fn has<T>(specs: &[LimitSpec<T>], key: &str) -> bool {
    specs.iter().any(|spec| spec.key == key)
}

/// Sets the limit `key` of `limits` to `value` through the row of `specs`
/// that has that key. A value from 1 to the row's `most` is accepted; 0 and
/// anything larger change nothing and come back as [`Set::OutOfRange`]. So
/// does a value the row's own setter refuses, with the most the setter
/// names.
pub fn set<T>(specs: &[LimitSpec<T>], limits: &mut T, key: &str, value: u64) -> Set {
    let Some(spec) = specs.iter().find(|spec| spec.key == key) else {
        return Set::NotMine;
    };
    let out_of_range = |most| {
        Set::OutOfRange(OutOfRange {
            key: spec.key,
            given: value,
            most,
        })
    };
    if value == 0 || value > spec.most {
        return out_of_range(spec.most);
    }
    match (spec.set)(limits, value) {
        Ok(()) => Set::Done,
        Err(most) => out_of_range(most),
    }
}

/// The setting that raises the limit `key` of `specs` when it is at `value`:
/// the key itself, or `None` when the limit is at its most or over it, so
/// that no higher value can be set. What refuses a document over a limit
/// names this, never the key alone.
pub fn setting<T>(specs: &[LimitSpec<T>], key: &str, value: u64) -> Option<&'static str> {
    let spec = specs.iter().find(|spec| spec.key == key)?;
    (value < spec.most).then_some(spec.key)
}

/// How the text of an error over a limit ends: with [`setting`]'s answer.
pub use shojiku_diagnostics::setting_suffix;

#[cfg(test)]
mod tests;
