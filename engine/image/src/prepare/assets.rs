//! The assets of one preparation as they are loaded, and the report of what
//! each SVG among them leaves out.

use crate::store::{Asset, AssetKind, AssetStore};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector};

/// The assets so far.
#[derive(Default)]
pub(super) struct Assets {
    store: AssetStore,
}

impl Assets {
    pub(super) fn contains(&self, key: &str) -> bool {
        self.store.contains(key)
    }

    /// Records an asset, surfacing any SVG parse warnings under its path.
    pub(super) fn insert(
        &mut self,
        key: String,
        kind: AssetKind,
        path: &str,
        diags: &mut DiagnosticCollector,
    ) {
        if let AssetKind::Svg(tree) = &kind {
            for warning in &tree.warnings {
                diags.push(
                    Diagnostic::new(Code::SvgUnsupported)
                        .arg("detail", warning.as_str())
                        .with_path(path.to_string()),
                );
            }
        }
        self.store.insert(Asset { id: key, kind });
    }

    pub(super) fn into_store(self) -> AssetStore {
        self.store
    }
}
