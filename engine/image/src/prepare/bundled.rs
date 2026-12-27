//! Bundled-asset byte loading from either a filesystem directory (the CLI /
//! MCP hosts) or host-injected bytes (the WASM host). The traversal
//! confinement (`..`, absolute, prefix, root all rejected) is shared so both
//! roots reject an identical hostile path, and both enforce the same
//! `max_asset_bytes` cap before the bytes reach `kind_from_bytes`.

use crate::error::ImageError;
use crate::policy::{AssetPolicy, check_byte_cap};
use std::collections::BTreeMap;
use std::path::{Component, Path, PathBuf};

/// Where bundled `src:` / `data:`-selected paths resolve from. FS hosts pass
/// [`Dir`](AssetsRoot::Dir); a bytes-injecting host (WASM) passes
/// [`Injected`](AssetsRoot::Injected) with a map keyed by the same relative
/// path the template references (`.` segments dropped, `/`-joined).
#[derive(Clone, Copy)]
pub(super) enum AssetsRoot<'a> {
    /// No bundled sources configured; a bundled reference errors
    /// (`assets_root_missing`).
    None,
    /// Resolve bundled paths against this filesystem directory.
    Dir(&'a Path),
    /// Resolve bundled paths against host-injected bytes.
    Injected(&'a BTreeMap<String, Vec<u8>>),
}

/// The confined lookup key for `rel`: its `Normal` components joined by `/`
/// (`.` dropped), or [`Traversal`](ImageError::Traversal) if any component is
/// absolute, a prefix, root, or `..`. Both roots check a path with it, so an
/// injected host rejects the same paths.
fn confined_key(rel: &str) -> Result<String, ImageError> {
    let mut parts = Vec::new();
    for component in Path::new(rel).components() {
        match component {
            Component::Normal(part) => parts.push(part.to_string_lossy().into_owned()),
            Component::CurDir => {}
            _ => return Err(ImageError::Traversal(rel.to_string())),
        }
    }
    Ok(parts.join("/"))
}

/// A bundled asset that the root holds, found by [`locate`].
pub(super) enum BundledFile<'a> {
    /// The canonical path of an existing file under the filesystem root:
    /// symlinks are followed, so every spelling of one file gives one path.
    File(PathBuf),
    /// An entry of the injected map: its key and its bytes.
    Injected(&'a str, &'a [u8]),
}

/// Finds the bundled asset `rel` names, confining the path to the root. An
/// error here can quote `rel`; one from [`BundledFile::read`] never does.
/// `AssetsRoot::None` is the caller's `assets_root_missing` case and never
/// reaches here.
pub(super) fn locate<'a>(root: AssetsRoot<'a>, rel: &str) -> Result<BundledFile<'a>, ImageError> {
    let missing = || ImageError::Missing(rel.to_string());
    match root {
        AssetsRoot::None => Err(missing()),
        AssetsRoot::Dir(dir) => locate_confined(dir, rel).map(BundledFile::File),
        AssetsRoot::Injected(map) => {
            let entry = map.get_key_value(&confined_key(rel)?);
            let (key, bytes) = entry.ok_or_else(missing)?;
            Ok(BundledFile::Injected(key, bytes))
        }
    }
}

/// Resolves `rel` under the filesystem root (rejects absolute paths, `..`,
/// and symlinks escaping the root).
fn locate_confined(root: &Path, rel: &str) -> Result<PathBuf, ImageError> {
    // Reject a hostile path before touching the filesystem (parity with the
    // injected root); canonicalize below still catches symlink escapes.
    confined_key(rel)?;
    let root_canonical = root.canonicalize().map_err(io_err(root))?;
    let joined = root_canonical.join(rel);
    let full = joined.canonicalize().map_err(io_err(&joined))?;
    if !full.starts_with(&root_canonical) {
        return Err(ImageError::Traversal(rel.to_string()));
    }
    Ok(full)
}

impl BundledFile<'_> {
    /// What tells this file from every other under the same root.
    pub(super) fn name(&self) -> &Path {
        match self {
            BundledFile::File(path) => path,
            BundledFile::Injected(key, _) => Path::new(key),
        }
    }

    /// Reads the asset's bytes, enforcing the byte cap before reading.
    pub(super) fn read(&self, policy: &AssetPolicy) -> Result<Vec<u8>, ImageError> {
        match self {
            BundledFile::File(path) => {
                let len = std::fs::metadata(path).map_err(io_err(path))?.len();
                check_byte_cap(len, policy.max_asset_bytes)?;
                std::fs::read(path).map_err(io_err(path))
            }
            BundledFile::Injected(_, bytes) => {
                check_byte_cap(bytes.len() as u64, policy.max_asset_bytes)?;
                Ok(bytes.to_vec())
            }
        }
    }
}

fn io_err(path: &Path) -> impl FnOnce(std::io::Error) -> ImageError {
    let path = path.display().to_string();
    move |source| ImageError::Io { path, source }
}

#[cfg(test)]
mod tests;
