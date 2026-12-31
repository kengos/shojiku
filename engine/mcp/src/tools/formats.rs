//! The `format_catalog` tool: which display variants a document may pick per
//! field type, what each one renders, and previews of patterns the document
//! does not carry yet.
//!
//! The THIRD host over `shojiku_authoring::format_catalog` — `shojiku formats`
//! and the wasm binding the Designer reads are the other two. All three
//! marshal the same pure catalog and compute nothing, so an AI client
//! discovering the vocabulary here sees exactly what the page will show.
//!
//! Unlike its sibling tools this one does NOT ride `pipeline::prepare_from`:
//! a catalog is a function of (locale pack, template registry), so there are
//! no params to read, no fonts to load and no layout to run.
//!
//! What that also skips is the VALIDATION gate, which is the only place
//! `MAX_FORMATS` is ever applied — and it only diagnoses, never truncates
//! (`engine/core/src/validate/formats.rs`). So the registry walked here is
//! whatever the inline cap admits, and `variants::spellings` dedupes with a
//! linear scan. The same is true of the CLI and the wasm host, which reach
//! the catalog the same way; it is a property of `format_catalog` rather
//! than of this host.

use super::pipeline::{ToolFailure, opt_string, tool_msg};
use super::sources::{Source, opt_source};
use super::{ToolOutcome, failure_result, json_text, text_part, tool_result};
use crate::ServerArgs;
use crate::rpc::INVALID_PARAMS;
use serde_json::Value;
use shojiku_authoring::fs::{load_locale_pack, resolve_locale_dir};
use shojiku_authoring::{
    Input, InputLimits, PatternProbe, check_probe_count, format_catalog, load_template,
    parse_failure, resolve_locale_id,
};
use shojiku_core::Template;
use shojiku_diagnostics::Diagnostics;

/// Runs `format_catalog`. Every argument is optional: with no template at all
/// the answer is the locale's own vocabulary, which is what an author who has
/// not written a document yet needs.
pub(crate) fn run(server: &ServerArgs, arguments: &Value) -> ToolOutcome {
    let template = opt_source(arguments, "template", &server.limits.server)?;
    let lang = opt_string(arguments, "lang")?;
    let probes = parse_probes(arguments)?;
    Ok(
        match run_inner(server, template.as_ref(), lang.as_deref(), &probes) {
            Ok(result) => result,
            Err(failure) => failure_result(failure),
        },
    )
}

/// Resolves the template and locale, then answers the catalog followed by the
/// diagnostics (the bundle principle: no payload without its reasons).
fn run_inner(
    server: &ServerArgs,
    template: Option<&Source>,
    lang: Option<&str>,
    probes: &[PatternProbe],
) -> Result<Value, ToolFailure> {
    let (template, diagnostics) = read_template(template, &server.limits.engine.input)?;
    let locale = resolve_locale_id(
        lang,
        template.as_ref().and_then(|t| t.defaults.locale.as_deref()),
    );
    let pack =
        load_locale_pack(&locale, &resolve_locale_dir(&server.locale_dir)).map_err(tool_msg)?;
    let catalog = format_catalog(template.as_ref(), &pack, probes);
    Ok(tool_result(
        vec![
            text_part(json_text(&catalog)),
            text_part(json_text(&diagnostics)),
        ],
        false,
    ))
}

/// Reads the template when one was passed.
///
/// A source that does not parse, or is over its size limit, yields the
/// pack-and-builtins catalog PLUS the diagnostic, rather than a refusal. An empty `formats:` half with
/// nothing beside it reads as "the registry does not work"; the diagnostic
/// says which line broke. The other two hosts answer differently on purpose —
/// the CLI hard-errors because a command has one outcome, and the wasm host
/// stays silent because a live picker must not empty out mid-keystroke.
///
/// These diagnostics are PARSE-ONLY. An empty list here says the file is
/// well-formed, never that the document is valid; `validate` is that tool.
///
/// A file that cannot be read at all is the caller's mistake, and fails.
fn read_template(
    source: Option<&Source>,
    limits: &InputLimits,
) -> Result<(Option<Template>, Diagnostics), ToolFailure> {
    let Some(source) = source else {
        return Ok((None, Diagnostics::new()));
    };
    let text = match source.read(Input::Template, limits) {
        Err(ToolFailure::Diagnostics(diagnostics)) => return Ok((None, diagnostics)),
        read => read?,
    };
    Ok(match load_template(&text, limits) {
        Ok(template) => (Some(template), Diagnostics::new()),
        Err(err) => (None, parse_failure(&err)),
    })
}

/// Parses the `probes` argument: `[{ "fieldType": "date", "pattern": "…" }]`.
///
/// Structured objects rather than the CLI's `<type>:<pattern>` string — a
/// JSON client composes JSON, and a positional mini-language would be a
/// second grammar for the client to keep in step with the parser.
///
/// The COUNT is capped HERE, as invalid params: the descriptor declares
/// `maxItems`, so an over-long list is a wrong-shaped argument. A pattern past
/// the LENGTH cap is deliberately left to the engine, which refuses that probe
/// alone as `refused: "patternTooLong"` — naming WHICH probe was too long,
/// where one flat protocol error could not.
fn parse_probes(arguments: &Value) -> Result<Vec<PatternProbe>, (i64, String)> {
    let items = match arguments.get("probes") {
        None | Some(Value::Null) => return Ok(Vec::new()),
        Some(Value::Array(items)) => items,
        Some(_) => return Err(not_a_probe_list()),
    };
    check_probe_count(items.len()).map_err(|e| (INVALID_PARAMS, e.to_string()))?;
    items.iter().map(parse_probe).collect()
}

/// Parses one probe entry. Which types carry a pattern form is the authoring
/// surface's rule, shared with the CLI and the wasm host.
fn parse_probe(item: &Value) -> Result<PatternProbe, (i64, String)> {
    let (Some(field_type), Some(pattern)) = (
        item.get("fieldType").and_then(Value::as_str),
        item.get("pattern").and_then(Value::as_str),
    ) else {
        return Err(not_a_probe_list());
    };
    PatternProbe::new(field_type, pattern).map_err(|e| (INVALID_PARAMS, e.to_string()))
}

/// The shared wrong-shape refusal. Never echoes the offending value: a
/// malformed entry is a client bug, and the shape is what says so.
fn not_a_probe_list() -> (i64, String) {
    (
        INVALID_PARAMS,
        "`probes` must be an array of { fieldType, pattern } objects".into(),
    )
}

#[cfg(test)]
mod tests;
