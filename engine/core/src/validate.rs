//! Binding validation: do the template's data keys exist, are formats
//! valid, does the params tree actually contain the data?

use crate::catalog::Catalog;
use crate::template::Template;
use docdefs::Definitions;
use docdefs::resolve_path;
use serde_json::Value;
use shojiku_diagnostics::{
    Collected, Diagnostic, DiagnosticCode as Code, DiagnosticCollector, Diagnostics,
};

mod bindings;
mod box_keys;
mod collect;
mod deprecated;
mod document;
mod equals;
mod formats;
mod presence;
mod ruby;
mod schema;
mod shapes;
mod spans;
mod styles;
mod tables;
#[cfg(test)]
mod tests;

use bindings::{
    BindingCtx, CellScope, check_cell_bindings, check_declarations, check_scalar_binding, walk_item,
};
use box_keys::{check_box_keys, check_table_pagination_keys};
use collect::{check_container_depth, collect_images, collect_repeats, walk_sections};
use deprecated::{DEPRECATED_FORMS, DeprecatedForm, check_deprecated};
use document::check_document;
use formats::check_formats;
use presence::check_presence;
use ruby::check_ruby;
use shapes::check_shape_styles;
use spans::check_spans;
use styles::check_style_names;
use tables::check_tables;

/// The most errors, and the most warnings, reported of one template; one more
/// diagnostic counts the rest.
const MAX_TEMPLATE_FINDINGS: usize = 1000;

/// Validates a template against optional definitions and optional params.
///
/// - With `definitions`: unknown binding keys are errors, undeclared format
///   variants are warnings.
/// - With `params`: keys that don't resolve produce `missing_data` warnings.
///
/// Of the template, at most the first 1,000 errors and 1,000 warnings are
/// reported; `template_findings_omitted` counts the rest. Of params, the
/// first 1,000 problems are reported; `params_findings_omitted` counts the
/// rest.
pub fn validate(
    definitions: Option<&Definitions>,
    template: &Template,
    params: Option<&Value>,
) -> Diagnostics {
    validate_with(DEPRECATED_FORMS, definitions, template, params)
}

/// [`validate`] against a given deprecated-form table, so the tests can
/// drive a row through the whole pass while the real table is empty.
fn validate_with(
    forms: &[DeprecatedForm],
    definitions: Option<&Definitions>,
    template: &Template,
    params: Option<&Value>,
) -> Diagnostics {
    let catalog = definitions.map(Catalog::from_definitions);
    let mut diags = Diagnostics::new();
    check_data(definitions, params, &mut diags);
    // Two findings can read the same once their args are clipped.
    diags.dedup();

    // The template's own findings are limited apart from those of the data,
    // so the data never uses up what the template can report.
    let mut found = DiagnosticCollector::new(MAX_TEMPLATE_FINDINGS);
    check_template(forms, template, catalog.as_ref(), params, &mut found);
    let Collected {
        diagnostics,
        omitted,
    } = found.finish();
    diags.extend(diagnostics);
    if omitted > 0 {
        diags.push(
            Diagnostic::new(Code::TemplateFindingsOmitted)
                .arg("max", MAX_TEMPLATE_FINDINGS)
                .arg("count", omitted),
        );
    }
    diags
}

/// The checks of the definitions themselves, and of the params against them.
fn check_data(definitions: Option<&Definitions>, params: Option<&Value>, diags: &mut Diagnostics) {
    let Some(defs) = definitions else { return };
    // A definitions file with zero properties defines no keys, so every
    // binding of the template floods `unknown_data_key`. Surface the upstream
    // cause once — usually a mistyped top-level key left `properties` empty.
    if defs.properties.is_empty() {
        diags.push(Diagnostic::new(Code::EmptyDefinitions));
    }
    // Known semantic `format` values on a base type they don't apply
    // to are declared-schema mistakes; unknown values are hints.
    schema::check_definitions_quality(defs, diags);
    // Params-vs-schema validation: required/type/range/enum/unknown.
    if let Some(params) = params {
        schema::check_params_schema(defs, params, diags);
    }
}

/// Every check of the template, in the order they are reported.
fn check_template(
    forms: &[DeprecatedForm],
    template: &Template,
    catalog: Option<&Catalog>,
    params: Option<&Value>,
    diags: &mut DiagnosticCollector,
) {
    // Deprecated wire forms are a fact about the template's own spelling,
    // so they are reported whether or not definitions came with it.
    check_deprecated(forms, template, diags);

    let binding_ctx = BindingCtx {
        catalog,
        params,
        named: &template.formats,
    };
    let mut check_binding =
        |key: &str, format: Option<&str>, placeholder: Option<&str>, path: &str| {
            check_scalar_binding(&binding_ctx, key, format, placeholder, path, diags);
        };

    let sections = template.sections.item_lists();
    for (prefix, items) in &sections {
        for (i, item) in items.iter().enumerate() {
            walk_item(item, &format!("{prefix}[{i}]"), &mut check_binding);
        }
    }

    // `document:` metadata: the same key checks the drawn strings get,
    // plus the two list caps (the block is document-scoped, so it is
    // checked once rather than per section).
    check_document(template, &binding_ctx, diags);

    // Named binding declarations (`bindings:`) and the charset scan over
    // interpolated strings. A separate walk because it reports on the
    // DECLARATION rather than on the reference, so it writes diagnostics
    // directly instead of going through the per-key check above.
    for (prefix, items) in &sections {
        check_declarations(items, &binding_ctx, prefix, diags);
    }

    // Container nesting depth is a structural cap (layout enforces it
    // independently; validating catches it before render time).
    for (prefix, items) in &sections {
        check_container_depth(items, 1, prefix, diags);
    }

    // Images need a structural check: exactly one of src/data.
    for (path, image) in collect_images(template) {
        match (&image.src, &image.data) {
            (Some(_), Some(_)) => {
                diags.push(Diagnostic::new(Code::ImageSourceConflict).with_path(path))
            }
            (None, None) => diags.push(Diagnostic::new(Code::ImageSourceMissing).with_path(path)),
            _ => {}
        }
    }

    check_tables(template, catalog, params, diags);
    check_repeats(template, catalog, params, diags);

    // Rich-text spans: content exclusivity, the span cap, and
    // span-inapplicable style keys.
    check_spans(template, diags);

    // Ruby readings: empty entries and the entries cap.
    check_ruby(template, diags);

    // Shape items: inert (text/box) keys on their inline styles.
    check_shape_styles(template, diags);

    // Named-style references: every `styleName` must resolve to a registry
    // entry, and the registry / per-item lists stay bounded.
    check_style_names(template, diags);

    // The `formats:` registry (reserved names, cap) and
    // `defaults.formats` shape checks.
    check_formats(template, diags);

    // Box layout keys on leaf boxes (and grid keys without `type: grid`)
    // lay out nothing; surface the mistake.
    check_box_keys(template, diags);

    // Pagination keys are inert on a non-flow (bounded) table.
    check_table_pagination_keys(template, diags);

    // Form marks: the checked×data conflict, binding-key existence, and
    // the boolean-type hint for an `equals`-less binding.
    check_presence(template, catalog, params, diags);
}

/// Repeats (n-up `repeat` and flow `repeat_flow`) need the same
/// array-group check as tables, plus array-scoped binding checks on their
/// cell/card contents (every `data:` / `{{key}}` resolves against the
/// bound element, like a table row).
fn check_repeats(
    template: &Template,
    catalog: Option<&Catalog>,
    params: Option<&Value>,
    diags: &mut DiagnosticCollector,
) {
    let binding_ctx = BindingCtx {
        catalog,
        params,
        named: &template.formats,
    };
    for repeat in collect_repeats(template) {
        let (key, kind) = (repeat.key, repeat.kind);
        if let Some(catalog) = catalog {
            if !catalog.contains(key) {
                diags.push(
                    Diagnostic::new(Code::UnknownDataKey)
                        .arg("key", key)
                        .arg("source", "definitions")
                        .with_path(repeat.path.clone()),
                );
            } else if !catalog.is_array(key) {
                diags.push(
                    Diagnostic::new(Code::NotAnArray)
                        .arg("key", key)
                        .with_path(repeat.path.clone()),
                );
            } else {
                let cell = CellScope {
                    array_key: key,
                    catalog,
                    bindings: &binding_ctx,
                };
                check_cell_bindings(repeat.cell_items, &cell, &repeat.cell_path, diags);
            }
        }
        check_array_params(params, key, kind, &repeat.path, diags);
    }
}

/// Params-side array check shared by tables and repeats: the bound key
/// must exist (warning) and hold an array (error).
pub(in crate::validate) fn check_array_params(
    params: Option<&Value>,
    key: &str,
    kind: &str,
    path: &str,
    diags: &mut DiagnosticCollector,
) {
    let Some(params) = params else { return };
    match resolve_path(params, key) {
        None => diags.push(
            Diagnostic::new(Code::MissingData)
                .arg("scope", format!("{kind} data "))
                .arg("key", key)
                .with_path(path.to_string()),
        ),
        Some(v) if !v.is_array() => diags.push(
            Diagnostic::new(Code::NotAnArray)
                .arg("key", key)
                .with_path(path.to_string()),
        ),
        Some(_) => {}
    }
}
