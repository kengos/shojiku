//! Which host setting raises the limit a document was refused over: the
//! reader's name of the limit (docdefs' `Limit`) as a key of
//! [`InputLimits::SPECS`].

use super::{Input, InputLimits};
use crate::limit;
use docdefs::Limit;

/// The key that raises `limit`, which refused the document `what` at `most`,
/// and the value of that key in effect, or `None` when no key does: it is at
/// the largest value already, or the reader has a limit that no key sets.
pub(crate) fn setting(what: &str, limit: Limit, most: usize) -> Option<(&'static str, u64)> {
    let key = match limit.setting() {
        Limit::InputBytes if what == Input::Template.what() => "maxTemplateBytes",
        Limit::InputBytes if what == Input::Definitions.what() => "maxDefinitionsBytes",
        Limit::InputBytes if what == Input::Params.what() => "maxParamsBytes",
        Limit::Depth => "maxInputDepth",
        Limit::Nodes => "maxInputNodes",
        Limit::AliasEvents => "maxInputAliasEvents",
        Limit::SchemaDepth => "maxSchemaDepth",
        Limit::SchemaNodes => "maxSchemaNodes",
        Limit::EnumValues => "maxSchemaEnumValues",
        Limit::DisplayFormats => "maxSchemaDisplayFormats",
        Limit::KeyPath => "maxSchemaKeyPathChars",
        _ => return None,
    };
    // The reader allows twice as many values under anchors as alias events.
    let value = match limit {
        Limit::AnchoredValues => most / 2,
        _ => most,
    } as u64;
    limit::setting(InputLimits::SPECS, key, value).map(|key| (key, value))
}

#[cfg(test)]
mod tests;
