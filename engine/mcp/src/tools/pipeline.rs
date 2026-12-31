//! Shared source→layout pipeline for the template tools: argument
//! composition (sources in `sources.rs`, asset knobs in `assets.rs`),
//! pack/font resolution, and the authoring `prepare` gate. Gate order
//! mirrors the CLI: a broken template reports its own diagnostics BEFORE
//! any pack/font environment error can mask them.

use super::assets::AssetArgs;
use super::sources::{Source, opt_source, req_source};
use crate::rpc::INVALID_PARAMS;
use crate::{ServerArgs, ServerLimits};
use serde_json::Value;
use shojiku_authoring::fs::{load_locale_pack, resolve_font_dirs, resolve_locale_dir};
use shojiku_authoring::{
    AssetsInput, Input, PrepareCtx, Prepared, load_sources, parse_failure, prepare,
    resolve_locale_id,
};
use shojiku_diagnostics::Diagnostics;
use shojiku_layout::FontStore;

/// In-band tool failure: a plain message, or the diagnostics. `validate` and
/// `format_catalog` report diagnostics anyway, so to them only the message is
/// an error (`isError: true`).
pub(crate) enum ToolFailure {
    Message(String),
    Diagnostics(Diagnostics),
}

/// Formats any error as an in-band message failure.
pub(crate) fn tool_msg<E: std::fmt::Display>(err: E) -> ToolFailure {
    ToolFailure::Message(err.to_string())
}

/// The arguments shared by `render_preview` and `inspect_layout`. Each
/// source is a path or inline text; the asset knobs mirror the CLI's.
pub(crate) struct CallArgs {
    pub definitions: Option<Source>,
    pub template: Source,
    pub params: Source,
    pub lang: Option<String>,
    pub assets: AssetArgs,
}

impl CallArgs {
    /// Parses the shared arguments; a missing or wrong-typed key is a
    /// protocol-level invalid-params error, and so is an inline source over
    /// the limit of `limits`.
    pub(crate) fn parse(arguments: &Value, limits: &ServerLimits) -> Result<Self, (i64, String)> {
        Ok(CallArgs {
            definitions: opt_source(arguments, "definitions", limits)?,
            template: req_source(arguments, "template", limits)?,
            params: req_source(arguments, "params", limits)?,
            lang: opt_string(arguments, "lang")?,
            assets: AssetArgs::parse(arguments)?,
        })
    }
}

/// An optional string argument; present-but-not-a-string is an error.
pub(crate) fn opt_string(arguments: &Value, key: &str) -> Result<Option<String>, (i64, String)> {
    match arguments.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(s)) => Ok(Some(s.clone())),
        Some(_) => Err((INVALID_PARAMS, format!("`{key}` must be a string"))),
    }
}

/// A laid-out document plus the font store the render stage borrows.
pub(crate) struct PreparedDoc {
    pub prepared: Prepared,
    pub fonts: FontStore,
}

/// Reads the sources, resolves locale + fonts from the configured search
/// dirs, and runs the authoring pipeline.
pub(crate) fn prepare_from(
    server: &ServerArgs,
    call: &CallArgs,
) -> Result<PreparedDoc, ToolFailure> {
    let limits = &server.limits.engine;
    let defs = match &call.definitions {
        Some(source) => Some(source.read(Input::Definitions, &limits.input)?),
        None => None,
    };
    let template = call.template.read(Input::Template, &limits.input)?;
    let params = call.params.read(Input::Params, &limits.input)?;
    let sources = load_sources(defs.as_deref(), &template, &params, &limits.input)
        .map_err(|err| ToolFailure::Diagnostics(parse_failure(&err)))?;
    // Gate validation errors before touching locale/font packs: a broken
    // template must report its own errors even with no packs installed.
    if sources.validation.has_errors() {
        return Err(ToolFailure::Diagnostics(sources.validation));
    }
    let locale = resolve_locale_id(
        call.lang.as_deref(),
        sources.template.defaults.locale.as_deref(),
    );
    let pack =
        load_locale_pack(&locale, &resolve_locale_dir(&server.locale_dir)).map_err(tool_msg)?;
    let fonts =
        FontStore::load_from_pack(&pack, &resolve_font_dirs(&server.font_dir)).map_err(tool_msg)?;
    let policy = call.assets.policy();
    let root = call.assets.root(&call.template);
    let prepared = prepare(
        sources,
        PrepareCtx {
            pack: &pack,
            fonts: &fonts,
            assets: AssetsInput::Prepare {
                policy: &policy,
                root: root.as_deref(),
            },
            limits,
        },
    )
    .map_err(ToolFailure::Diagnostics)?;
    Ok(PreparedDoc { prepared, fonts })
}

#[cfg(test)]
mod tests;
