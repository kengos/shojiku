//! Wire forms that still parse and render but are marked for removal, each
//! reported as `deprecated_syntax` so an author sees it a release before the
//! form stops parsing.
//!
//! ONE table drives every such form: a new deprecation is a row here plus a
//! detector over the parsed model, never a new diagnostic code. The rule for
//! when a form may be deprecated and removed is `docs/architecture.md`
//! § Deprecation. When a form is removed, its row goes with it; the table and
//! the code stay as the standing mechanism, empty or not. A row still listed
//! once the workspace reaches its `removed_in` fails a test, so the removal
//! happens in the release that announced it.
//!
//! One form is not a row: a key with no value, `~` or `null` where the wire
//! type of the key is a list or a mapping. The parsed model of `items:` is
//! equal to the parsed model of `items: []`, so a check over the model cannot
//! tell them apart. The parse records the path of each such null node, and
//! [`null_as_empty_warnings`] returns one warning per path. Its window
//! ([`NULL_AS_EMPTY`]) is checked by the same test as the table rows.
//!
//! Runs on every template, with or without definitions: a deprecated form is
//! a fact about the document's own spelling.

use crate::template::Template;
use crate::yaml::{NullAsEmpty, Wants};
use shojiku_diagnostics::{Deprecation, Diagnostic, DiagnosticCode as Code, Diagnostics};

/// One deprecated wire form and how to recognise it.
pub(super) struct DeprecatedForm {
    /// The dotted wire key, which is also the diagnostic's `path`.
    pub(super) key: &'static str,
    /// The deprecated spelling, as YAML.
    pub(super) form: &'static str,
    /// The spelling to write instead, as YAML.
    pub(super) replacement: &'static str,
    /// The release that deprecated it and the one that stops parsing it.
    pub(super) window: Deprecation,
    /// Whether the parsed template was written in this form.
    pub(super) used_by: fn(&Template) -> bool,
}

/// Every deprecated form the parser still accepts. Each arg is a YAML
/// literal or a version, so no English reaches a translated message.
pub(super) const DEPRECATED_FORMS: &[DeprecatedForm] = &[];

/// Reports each form in `forms` that `template` uses, in table order —
/// [`DEPRECATED_FORMS`] in a real run.
pub(super) fn check_deprecated(
    forms: &[DeprecatedForm],
    template: &Template,
    diags: &mut Diagnostics,
) {
    for form in forms.iter().filter(|f| (f.used_by)(template)) {
        diags.push(
            Diagnostic::new(Code::DeprecatedSyntax)
                .arg("key", form.key)
                .arg("form", form.form)
                .arg("replacement", form.replacement)
                .arg("since", form.window.since)
                .arg("removed_in", form.window.removed_in)
                .with_path(form.key),
        );
    }
}

/// The window of the one form that the parse recognises (see the module
/// doc), as opposed to the forms of the table, which a check over the parsed
/// model recognises.
pub(crate) const NULL_AS_EMPTY: Deprecation = Deprecation {
    since: "0.4.0",
    removed_in: "0.5.0",
};

/// Which fields of a `deprecated_syntax` warning hold the path of the null node.
#[derive(Clone, Copy)]
pub(crate) enum Located {
    /// A template warning: both `key` and `path` hold the path of the null node.
    Path,
    /// A definitions warning: only `key` holds the path of the null node, as
    /// in every definitions diagnostic (see `schema`).
    Key,
}

/// Returns one `deprecated_syntax` warning per entry of `nulls`, in the order
/// of `nulls`.
pub(crate) fn null_as_empty_warnings(nulls: &[NullAsEmpty], located: Located) -> Diagnostics {
    let mut diags = Diagnostics::new();
    for null in nulls {
        let replacement = match null.wants {
            Wants::Sequence => "[]",
            Wants::Mapping => "{}",
        };
        let diag = Diagnostic::new(Code::DeprecatedSyntax)
            .arg("key", null.path.as_str())
            .arg("form", "null")
            .arg("replacement", replacement)
            .arg("since", NULL_AS_EMPTY.since)
            .arg("removed_in", NULL_AS_EMPTY.removed_in);
        diags.push(match located {
            Located::Path => diag.with_path(null.path.as_str()),
            Located::Key => diag,
        });
    }
    diags
}
