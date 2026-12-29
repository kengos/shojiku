//! Definitions-schema diagnostics: what [`docdefs`] finds in a
//! definitions schema and in params against it, as diagnostics. All
//! warnings — rendering proceeds (blanks are the placeholder feature's
//! domain). Those about one place carry it in the `key` arg, never in `path`
//! (whose grammar is template box paths).

use docdefs::Definitions;
use docdefs::{Bound, Counted, Finding, check_definitions, check_params_within};
use serde_json::Value;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, Diagnostics};

/// The most params findings listed; one more diagnostic counts the rest.
const MAX_PARAMS_FINDINGS: usize = 1000;

/// Warns about each declaration of the schema that has no effect.
pub(super) fn check_definitions_quality(defs: &Definitions, diags: &mut Diagnostics) {
    check_definitions(defs, &mut |finding| diags.push(diagnostic(finding)));
}

/// Warns about each place where the params do not fit the schema, up to
/// [`MAX_PARAMS_FINDINGS`] of them.
pub(super) fn check_params_schema(defs: &Definitions, params: &Value, diags: &mut Diagnostics) {
    let checked = check_params_within(defs, params, MAX_PARAMS_FINDINGS, &mut |finding| {
        diags.push(diagnostic(finding));
    });
    if checked.unreported > 0 {
        diags.push(Diagnostic::new(Code::ParamsFindingsOmitted).arg("count", checked.unreported));
    }
}

/// The diagnostic of one finding. A finding's text is the document's own;
/// `arg` bounds and sanitizes it.
fn diagnostic(finding: Finding) -> Diagnostic {
    match finding {
        Finding::FormatIgnored {
            key,
            format,
            schema_type,
        } => Diagnostic::new(Code::DefinitionsFormatIgnored)
            .arg("key", key)
            .arg("format", format)
            .arg("type", schema_type.as_str()),
        Finding::EnumLabelsIgnored { key, field_type } => {
            Diagnostic::new(Code::DefinitionsEnumLabelsIgnored)
                .arg("key", key)
                .arg("type", field_type.as_str())
        }
        Finding::MissingRequired { key } => {
            Diagnostic::new(Code::ParamsMissingRequired).arg("key", key)
        }
        Finding::UnknownKey { key } => Diagnostic::new(Code::ParamsUnknownKey).arg("key", key),
        Finding::TypeMismatch {
            key,
            expected,
            actual,
        } => Diagnostic::new(Code::ParamsTypeMismatch)
            .arg("key", key)
            .arg("expected", expected.as_str())
            .arg("actual", actual),
        Finding::LengthOutOfRange {
            key,
            counted,
            count,
            bound,
            limit,
        } => Diagnostic::new(Code::ParamsLengthOutOfRange)
            .arg("key", key)
            .arg("kind", counted_word(counted))
            .arg("count", count)
            .arg("relation", relation_words(bound))
            .arg("limit", limit),
        Finding::OutOfRange {
            key,
            value,
            bound,
            limit,
        } => Diagnostic::new(Code::ParamsOutOfRange)
            .arg("key", key)
            .arg("value", value)
            .arg("relation", relation_words(bound))
            .arg("limit", limit),
        Finding::EnumMismatch { key } => Diagnostic::new(Code::ParamsEnumMismatch).arg("key", key),
    }
}

/// The `kind` arg: what the length counts.
fn counted_word(counted: Counted) -> &'static str {
    match counted {
        Counted::Characters => "length",
        Counted::Items => "items",
    }
}

/// The `relation` arg: how the value stands to the bound it breaks.
fn relation_words(bound: Bound) -> &'static str {
    match bound {
        Bound::Minimum => "below minimum",
        Bound::Maximum => "above maximum",
    }
}
