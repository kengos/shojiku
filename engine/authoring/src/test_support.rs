//! Shared fixtures for the crate's unit tests: the builtin ja pack, its
//! filesystem-loaded font store (cached — sha256-verifying the ~47MB IPAmj
//! fallback per test is far too slow), and a known-good single-page run.

use crate::limits::Limits;
use crate::prepare::{AssetsInput, PrepareCtx, Prepared, prepare};
use crate::sources::load_sources;
use serde_json::Value;
use shojiku_diagnostics::Diagnostics;
use shojiku_formatter::LangPack;
use shojiku_image::AssetPolicy;
use shojiku_layout::FontStore;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::OnceLock;

fn repo_fonts() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packs/fonts")
}

pub(crate) fn ja_pack() -> LangPack {
    LangPack::builtin("ja-JP", None)
        .expect("parse builtin ja-JP")
        .expect("builtin ja-JP exists")
}

pub(crate) fn ja_fonts() -> &'static FontStore {
    static STORE: OnceLock<FontStore> = OnceLock::new();
    STORE.get_or_init(|| {
        FontStore::load_from_pack(&ja_pack(), &[repo_fonts()]).expect("load ja fonts")
    })
}

/// A nameless single-page template (title falls back to the default).
pub(crate) const SIMPLE: &str = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: text
        text: hello
"#;

/// Runs the pipeline with template-walked assets and no bundled root, under
/// the default limits.
pub(crate) fn run(tmpl: &str, params: &str) -> Result<Prepared, Diagnostics> {
    run_under(tmpl, params, &Limits::default())
}

/// [`run`] under the limits given.
pub(crate) fn run_under(
    tmpl: &str,
    params: &str,
    limits: &Limits,
) -> Result<Prepared, Diagnostics> {
    let assets = AssetsInput::Prepare {
        policy: &AssetPolicy::default(),
        root: None,
    };
    run_assets(tmpl, params, assets, limits)
}

/// [`run_under`] with the assets given.
pub(crate) fn run_assets(
    tmpl: &str,
    params: &str,
    assets: AssetsInput<'_>,
    limits: &Limits,
) -> Result<Prepared, Diagnostics> {
    let sources = load_sources(None, tmpl, params, &limits.input).expect("parse sources");
    let pack = ja_pack();
    prepare(
        sources,
        PrepareCtx {
            pack: &pack,
            fonts: ja_fonts(),
            assets,
            limits,
        },
    )
}

/// [`run_under`] with the bundled assets injected as bytes.
pub(crate) fn run_injected(
    tmpl: &str,
    params: &str,
    files: &BTreeMap<String, Vec<u8>>,
    limits: &Limits,
) -> Result<Prepared, Diagnostics> {
    let assets = AssetsInput::PrepareInjected {
        policy: &AssetPolicy::default(),
        assets: files,
    };
    run_assets(tmpl, params, assets, limits)
}

/// The diagnostics as a host reads them, whole but for `origin`: a source
/// line, which is not part of the contract.
pub(crate) fn wire(diags: &Diagnostics) -> Value {
    let mut items = diags.items.clone();
    for item in &mut items {
        item.origin = None;
    }
    serde_json::to_value(items).expect("serialize diagnostics")
}

/// A known-good prepared document for inspect/preview fixtures.
pub(crate) fn ok_prepared() -> Prepared {
    run(SIMPLE, "{}").expect("prepare ok")
}

/// A PNG of this size, 8 bits a channel, up to the first byte of its pixels:
/// what preparing an image reads. `color` is the format's number: 0 is gray,
/// 6 is RGBA.
pub(crate) fn png_start(width: u32, height: u32, color: u8) -> Vec<u8> {
    let mut header = b"IHDR".to_vec();
    header.extend(width.to_be_bytes());
    header.extend(height.to_be_bytes());
    header.extend([8, color, 0, 0, 0]);
    let mut png = b"\x89PNG\r\n\x1a\n\0\0\0\x0d".to_vec();
    png.extend(&header);
    png.extend(crc32(&header).to_be_bytes());
    png.extend(b"\0\0\0\x01IDAT");
    png
}

fn crc32(data: &[u8]) -> u32 {
    !data.iter().fold(u32::MAX, |crc, byte| {
        (0..8).fold(crc ^ u32::from(*byte), |crc, _| {
            (crc >> 1) ^ (0xEDB8_8320 & (crc & 1).wrapping_neg())
        })
    })
}
