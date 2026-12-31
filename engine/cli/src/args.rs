//! The flags each command takes, as clap types.
//!
//! Split out of the crate root so `lib.rs` stays the command TABLE — which
//! subcommands exist — while the arguments live beside each other. The four
//! commands that sign or check a signature are one module further down: they
//! are the only ones that read key, certificate or signature material, and
//! keeping them together is what makes "no key crosses the external verbs"
//! readable rather than something to re-derive from a flag list.

use clap::{Args, ValueEnum};
use shojiku_image::{AssetMode, AssetPolicy};
use std::path::{Path, PathBuf};

mod font;
mod limits;
mod signing;

pub use font::{FontAddArgs, FontCommand, FontStyleArg, FontWeightArg};
pub use limits::LimitArgs;
pub use signing::{SignArgs, SignCompleteArgs, SignPrepareArgs, VerifyArgs};

/// The `--report` flag, flattened into every command whose outcome an SDK
/// consumes (`render` / `sign` / `verify` — the operations the SDK
/// lifecycle contract binds; `validate`/`inspect`/`preview` are the
/// authoring surface's and are deliberately not bound).
#[derive(Debug, Args, Default)]
pub struct ReportArg {
    /// Write a machine-readable JSON report of this operation here: what
    /// it produced, the engine's diagnostics (on success as well as
    /// failure), and — when it failed — whether the caller or the
    /// document was at fault. For SDKs and scripts; stdout, stderr and
    /// the exit code are unchanged with or without it.
    #[arg(long, value_name = "PATH")]
    pub report: Option<PathBuf>,
}

#[derive(Debug, Args)]
pub struct ValidateArgs {
    /// Path to definitions.yml (optional but recommended).
    #[arg(long)]
    pub definitions: Option<PathBuf>,
    /// Path to templates.yml.
    #[arg(long)]
    pub templates: PathBuf,
    /// Path to params.json/yml (optional).
    #[arg(long)]
    pub params: Option<PathBuf>,
    #[command(flatten)]
    pub limits: LimitArgs,
}

/// `shojiku formats` — the format catalog.
#[derive(Debug, clap::Args)]
pub struct FormatsArgs {
    /// The template whose `formats:` registry and `defaults:` the catalog
    /// reflects. Optional: without one the catalog is the locale's own
    /// vocabulary plus the engine's builtins.
    #[arg(long)]
    pub templates: Option<PathBuf>,
    /// Locale id, e.g. `ja-JP`. Defaults to the template `defaults.locale`,
    /// then ja-JP.
    #[arg(long)]
    pub lang: Option<String>,
    /// Locale pack search dir (repeatable, earlier wins).
    #[arg(long)]
    pub locale_dir: Vec<PathBuf>,
    /// Preview a pattern that is not authored yet (repeatable), spelled
    /// `<type>:<pattern>` — e.g. `--probe 'date:yyyy年M月d日'`. Split at the
    /// FIRST colon, so `datetime:HH:mm` works. Only `date` and `datetime`
    /// have a pattern form.
    #[arg(long = "probe", value_name = "TYPE:PATTERN")]
    pub probe: Vec<String>,
    #[command(flatten)]
    pub limits: LimitArgs,
}

#[derive(Debug, Args)]
pub struct RenderishArgs {
    #[arg(long)]
    pub definitions: Option<PathBuf>,
    #[arg(long)]
    pub templates: PathBuf,
    #[arg(long)]
    pub params: PathBuf,
    /// Locale id, e.g. `ja-JP` (builtin: ja-JP, en-US; a bare language
    /// tag like `ja` selects its unique builtin). Defaults to the
    /// template `defaults.locale`, then ja-JP. A `packs/locale/<id>.yml`
    /// file overlays the builtin per key.
    #[arg(long)]
    pub lang: Option<String>,
    /// Font pack search dir (repeatable, earlier wins). Adds to
    /// $SHOJIKU_FONT_DIR then ./packs/fonts.
    #[arg(long)]
    pub font_dir: Vec<PathBuf>,
    /// Load this font pack in addition to the locale's own `fonts.uses`
    /// (repeatable) — how a pack made by `shojiku font add` is used
    /// without rewriting the locale. These resolve FIRST, so a face id
    /// they define shadows a bundled one.
    #[arg(long = "font-pack", value_name = "ID")]
    pub font_pack: Vec<String>,
    /// Locale pack search dir (repeatable, earlier wins). Adds to
    /// $SHOJIKU_LOCALE_DIR then ./packs/locale.
    #[arg(long)]
    pub locale_dir: Vec<PathBuf>,
    /// Never fetch fonts. A face whose file is missing locally and is not
    /// already cached fails instead of downloading. Rendering itself is
    /// offline either way — only cache-filling is affected.
    #[arg(long)]
    pub offline: bool,
    /// Extra host a pinned font may be fetched from, e.g. an internal
    /// mirror (repeatable). Adds to the built-in allowlist.
    #[arg(long = "font-fetch-allow", value_name = "HOST")]
    pub font_fetch_allow: Vec<String>,
    /// Directory bundled image assets resolve against. Defaults to the
    /// template file's directory.
    #[arg(long)]
    pub assets_dir: Option<PathBuf>,
    /// Asset policy mode for params-supplied images.
    #[arg(long, value_enum, default_value_t = AssetModeArg::Open)]
    pub asset_mode: AssetModeArg,
    /// Item ids allowed to receive inline dynamic images even under
    /// `bundled-only` (repeatable).
    #[arg(long = "allow-dynamic-image")]
    pub allow_dynamic_image: Vec<String>,
    /// Item ids denied any dynamic image content even under `open`
    /// (repeatable).
    #[arg(long = "deny-dynamic-image")]
    pub deny_dynamic_image: Vec<String>,
    #[command(flatten)]
    pub limits: LimitArgs,
}

/// CLI mirror of [`AssetMode`] (kept separate so shojiku-image stays free
/// of clap).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, ValueEnum)]
pub enum AssetModeArg {
    /// Params may carry inline image content unless an item is denied.
    #[default]
    Open,
    /// Params may only select bundled assets; inline content needs an
    /// explicit per-item allow.
    BundledOnly,
}

impl From<AssetModeArg> for AssetMode {
    fn from(mode: AssetModeArg) -> Self {
        match mode {
            AssetModeArg::Open => AssetMode::Open,
            AssetModeArg::BundledOnly => AssetMode::BundledOnly,
        }
    }
}

impl RenderishArgs {
    /// Builds the asset policy from the CLI flags.
    pub(crate) fn asset_policy(&self) -> AssetPolicy {
        AssetPolicy {
            mode: self.asset_mode.into(),
            dynamic_allow: self.allow_dynamic_image.clone(),
            dynamic_deny: self.deny_dynamic_image.clone(),
        }
    }

    /// Assets directory: `--assets-dir` > the template's directory.
    pub(crate) fn assets_root(&self) -> PathBuf {
        if let Some(dir) = &self.assets_dir {
            return dir.clone();
        }
        let parent = self.templates.parent().unwrap_or(Path::new("."));
        if parent.as_os_str().is_empty() {
            PathBuf::from(".")
        } else {
            parent.to_path_buf()
        }
    }
}

#[derive(Debug, Args)]
pub struct RenderArgs {
    #[command(flatten)]
    pub common: RenderishArgs,
    /// Output PDF path, or `-` for stdout.
    #[arg(long)]
    pub output: String,
    #[command(flatten)]
    pub report: ReportArg,
}

#[derive(Debug, Args)]
pub struct PreviewArgs {
    #[command(flatten)]
    pub common: RenderishArgs,
    /// Output PNG path. A `{page}` placeholder is substituted per page and
    /// is required when more than one page is written.
    #[arg(long)]
    pub output: String,
    /// Output pixels per layout point (2.0 ≈ 144 dpi).
    #[arg(long, default_value_t = 2.0)]
    pub scale: f64,
    /// Render only this 1-based page (default: every page).
    #[arg(long)]
    pub page: Option<usize>,
}

impl ReportArg {
    /// The path `--report` named, if any.
    #[must_use]
    pub fn path(&self) -> Option<&Path> {
        self.report.as_deref()
    }
}
