//! The limits of reading a template, definitions and params that a host can
//! set: the fields, their defaults and their table rows, in one file. The
//! row type and the check that every table of limits shares are in
//! `limit.rs`.
//!
//! The limits of the reader (`docdefs`) are kept in its own two types, so a
//! rule it adds to them holds here too. What is refused over a limit, and in
//! which words, is the reader's.

use crate::limit::{self, LimitSpec, Set, Table};
use docdefs::{SchemaLimits, yaml};

mod setting;

pub(crate) use setting::setting;

/// The most a limit that can be raised can be: `u32::MAX`, what a `usize` of
/// 32 bits holds.
///
/// It is a range, not a promise of safety: the host that raises a limit
/// answers for the time and the memory. The reader compares each limit with a
/// count and allocates nothing by it, and the two limits it works out from
/// these (twice the alias events, the depth and 8) stop at the largest
/// `usize`.
const MOST: u64 = 4_294_967_295;

/// The most `maxInputDepth` can be: the reader's own most, which is also its
/// default. A document nested deeper can overflow the stack.
const MOST_INPUT_DEPTH: u64 = yaml::Limits::MOST_DEPTH as u64;

/// The most `maxSchemaDepth` can be: the reader's own most. The walk that
/// flattens a schema (`catalog/flatten.rs`) recurses with its levels.
///
/// Definitions of this many levels are tested through the C ABI, in the
/// browser engine, and in the Linux release build of the CLI on a main thread
/// with the 1 MiB stack of Windows. The MCP server runs the same code on its
/// main thread and is not run at this depth.
const MOST_SCHEMA_DEPTH: u64 = SchemaLimits::MOST_DEPTH as u64;

/// Which of the three documents is read. Each has a size limit of its own.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Input {
    /// The template.
    Template,
    /// The definitions.
    Definitions,
    /// The params.
    Params,
}

impl Input {
    /// The name an error gives the document
    /// ([`CoreError`](crate::CoreError), `what`).
    #[must_use]
    pub fn what(self) -> &'static str {
        match self {
            Input::Template => "template",
            Input::Definitions => "definitions",
            Input::Params => "params",
        }
    }
}

/// The limits the three documents are read under. A field changes only
/// through [`InputLimits::set`], which checks the value against the field's
/// row of [`InputLimits::SPECS`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct InputLimits {
    template_bytes: usize,
    definitions_bytes: usize,
    params_bytes: usize,
    /// The limits all three documents share. Its size limit is not used:
    /// [`InputLimits::document`] puts in the one of the document read.
    document: yaml::Limits,
    schema: SchemaLimits,
}

impl Default for InputLimits {
    fn default() -> Self {
        let document = yaml::Limits::default();
        Self {
            template_bytes: document.input_bytes(),
            definitions_bytes: document.input_bytes(),
            params_bytes: document.input_bytes(),
            document,
            schema: SchemaLimits::default(),
        }
    }
}

impl InputLimits {
    /// One row for each limit: its key, the most it can be and what it
    /// bounds.
    pub const SPECS: &'static [LimitSpec<Self>] = &[
        LimitSpec::new(
            "maxTemplateBytes",
            MOST,
            "The largest template, in bytes. Its text with aliases expanded \
             may be as many bytes.",
            |limits| limits.template_bytes as u64,
            |limits, value| {
                limits.template_bytes = value as usize;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxDefinitionsBytes",
            MOST,
            "The largest definitions, in bytes. Their text with aliases \
             expanded may be as many bytes.",
            |limits| limits.definitions_bytes as u64,
            |limits, value| {
                limits.definitions_bytes = value as usize;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxParamsBytes",
            MOST,
            "The largest params, in bytes. Their text with aliases expanded \
             may be as many bytes.",
            |limits| limits.params_bytes as u64,
            |limits, value| {
                limits.params_bytes = value as usize;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxInputDepth",
            MOST_INPUT_DEPTH,
            "The most lists and mappings, one inside the other, a template, \
             definitions or params may nest. It can only be lowered.",
            |limits| limits.document.depth() as u64,
            |limits, value| {
                let set = limits.document.with_depth(value as usize);
                limits.document = set.or(Err(MOST_INPUT_DEPTH))?;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxInputNodes",
            MOST,
            "The most keys, values, lists and mappings a template, \
             definitions or params may hold, with aliases expanded.",
            |limits| limits.document.nodes() as u64,
            |limits, value| {
                limits.document = limits.document.with_nodes(value as usize);
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxInputAliasEvents",
            MOST,
            "The most events (a value, a key, the start or the end of a list \
             or a mapping) the aliases of a template, definitions or params \
             may repeat in all.",
            |limits| limits.document.alias_events() as u64,
            |limits, value| {
                limits.document = limits.document.with_alias_events(value as usize);
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxSchemaDepth",
            MOST_SCHEMA_DEPTH,
            "The most objects and arrays, one inside the other, definitions \
             may declare.",
            |limits| limits.schema.depth() as u64,
            |limits, value| {
                let set = limits.schema.with_depth(value as usize);
                limits.schema = set.or(Err(MOST_SCHEMA_DEPTH))?;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxSchemaNodes",
            MOST,
            "The most fields definitions may declare, objects, arrays and \
             the items of arrays included.",
            |limits| limits.schema.nodes() as u64,
            |limits, value| {
                limits.schema = limits.schema.with_nodes(value as usize);
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxSchemaEnumValues",
            MOST,
            "The most values the `enum` of one field may list.",
            |limits| limits.schema.enum_values() as u64,
            |limits, value| {
                limits.schema = limits.schema.with_enum_values(value as usize);
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxSchemaDisplayFormats",
            MOST,
            "The most formats the `displayFormats` of one field may list.",
            |limits| limits.schema.display_formats() as u64,
            |limits, value| {
                limits.schema = limits.schema.with_display_formats(value as usize);
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxSchemaKeyPathChars",
            MOST,
            "The longest key path of definitions (`order.lines.name`), in \
             characters.",
            |limits| limits.schema.key_path() as u64,
            |limits, value| {
                limits.schema = limits.schema.with_key_path(value as usize);
                Ok(())
            },
        ),
    ];

    /// Sets the limit `key` to `value`, which must be from 1 to the most of
    /// its row. A key of another crate is [`Set::NotMine`].
    pub fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(Self::SPECS, self, key, value)
    }

    /// The most bytes `input` may be.
    #[must_use]
    pub fn bytes(&self, input: Input) -> usize {
        match input {
            Input::Template => self.template_bytes,
            Input::Definitions => self.definitions_bytes,
            Input::Params => self.params_bytes,
        }
    }

    /// The limits `input` is read under, its own size limit among them.
    pub(crate) fn document(&self, input: Input) -> yaml::Limits {
        self.document.with_input_bytes(self.bytes(input))
    }

    /// The limits the schema of definitions is checked against.
    pub(crate) fn schema(&self) -> &SchemaLimits {
        &self.schema
    }
}

impl Table for InputLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        Self::set(self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(Self::SPECS, key)
    }
}

#[cfg(test)]
mod tests;
