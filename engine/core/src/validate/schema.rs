//! Definitions-schema diagnostics: what [`docdefs`] finds in a
//! definitions schema and in params against it, as diagnostics. All
//! warnings — rendering proceeds (blanks are the placeholder feature's
//! domain). Those about one place carry it in the `key` arg, never in `path`
//! (whose grammar is template box paths).

use docdefs::Definitions;
use docdefs::{Bound, Counted, Finding, Findings, check_definitions, check_params};
use serde_json::Value;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, Diagnostics};

/// The most findings listed of definitions, and the most of params; one more
/// diagnostic counts the rest of each.
const MAX_FINDINGS: usize = 1000;

/// Warns about each declaration of the schema that has no effect, up to
/// [`MAX_FINDINGS`] of them.
pub(super) fn check_definitions_quality(defs: &Definitions, diags: &mut Diagnostics) {
    let findings = check_definitions(defs, MAX_FINDINGS);
    report(findings, Code::DefinitionsFindingsOmitted, diags);
}

/// Warns about each place where the params do not fit the schema, up to
/// [`MAX_FINDINGS`] of them.
pub(super) fn check_params_schema(defs: &Definitions, params: &Value, diags: &mut Diagnostics) {
    let findings = check_params(defs, params, MAX_FINDINGS);
    report(findings, Code::ParamsFindingsOmitted, diags);
}

/// Lists what one check found, then counts under `omitted` what it did not
/// report.
fn report(findings: Findings, omitted: Code, diags: &mut Diagnostics) {
    let found = findings.reported.into_iter().map(diagnostic).collect();
    list(found, findings.unreported, omitted, diags);
}

/// A finding without a diagnostic counts as one that is not listed.
fn list(found: Vec<Option<Diagnostic>>, unreported: u64, omitted: Code, diags: &mut Diagnostics) {
    let unknown = found.iter().filter(|diag| diag.is_none()).count() as u64;
    found
        .into_iter()
        .flatten()
        .for_each(|diag| diags.push(diag));
    let count = unreported.saturating_add(unknown);
    if count > 0 {
        diags.push(Diagnostic::new(omitted).arg("count", count));
    }
}

/// The diagnostic of one finding, or `None` for a kind this crate has no code
/// for. A finding's text is the document's own; `arg` bounds and sanitizes it.
fn diagnostic(finding: Finding) -> Option<Diagnostic> {
    Some(match finding {
        Finding::RootNotObject { actual } => {
            Diagnostic::new(Code::ParamsNotObject).arg("actual", actual)
        }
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
        other => return keyed(other.code(), other.key()),
    })
}

/// The diagnostic of a finding that is a key and nothing else, by the name
/// docdefs gives the finding. `None` for a name this crate has no code for: a
/// version of docdefs may add one.
fn keyed(name: &str, key: &str) -> Option<Diagnostic> {
    let code = match name {
        "missing_required" => Code::ParamsMissingRequired,
        "unknown_key" => Code::ParamsUnknownKey,
        "enum_mismatch" => Code::ParamsEnumMismatch,
        _ => return None,
    };
    Some(Diagnostic::new(code).arg("key", key))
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

#[cfg(test)]
mod tests;
