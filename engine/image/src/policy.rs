//! Host-side policy for which image sources are acceptable.
//!
//! The template already forms the first security layer: only items that
//! declare a `data` binding can receive params-supplied content at all.
//! This policy is the second, host-owned layer — it can shrink (never
//! grow) what the template allows, per item. How large an image may be is
//! not decided here but by [`ImageLimits`](crate::ImageLimits).

use crate::error::ImageError;

/// How dynamic (params-supplied) image content is treated.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum AssetMode {
    /// Params may carry inline content (data URIs / SVG text) unless an
    /// item is explicitly denied.
    #[default]
    Open,
    /// Params may only *select* bundled assets; inline content is
    /// rejected except for items explicitly allowed (e.g. QR codes).
    BundledOnly,
}

/// Source rules enforced while loading assets.
#[derive(Debug, Clone, Default)]
pub struct AssetPolicy {
    /// Dynamic-content mode.
    pub mode: AssetMode,
    /// Item ids that may receive inline dynamic content even under
    /// [`AssetMode::BundledOnly`].
    pub dynamic_allow: Vec<String>,
    /// Item ids that must never receive dynamic content, even under
    /// [`AssetMode::Open`].
    pub dynamic_deny: Vec<String>,
}

impl AssetPolicy {
    /// Whether `item_id` is denied *any* dynamic content.
    pub fn is_denied(&self, item_id: Option<&str>) -> bool {
        item_id.is_some_and(|id| self.dynamic_deny.iter().any(|d| d == id))
    }

    /// Whether `item_id` may receive inline dynamic content (data URIs /
    /// SVG text from params). Bundled-asset *selection* via params is not
    /// gated here — it stays within compile-time content.
    pub fn allows_inline_dynamic(&self, item_id: Option<&str>) -> bool {
        if self.is_denied(item_id) {
            return false;
        }
        match self.mode {
            AssetMode::Open => true,
            AssetMode::BundledOnly => {
                item_id.is_some_and(|id| self.dynamic_allow.iter().any(|a| a == id))
            }
        }
    }
}

/// Checks an asset's byte length against a byte cap: a length above `cap`
/// is [`TooLarge`](ImageError::TooLarge), a length equal to `cap` passes.
/// The length is a `u64` so a file length from the filesystem is compared
/// without narrowing. `TooLarge.len` is the length converted with
/// `as usize`, which truncates a length above `usize::MAX` on a 32-bit
/// target (only the file length `load_confined` passes can be that large).
pub(crate) fn check_byte_cap(len: u64, cap: usize) -> Result<(), ImageError> {
    if len > cap as u64 {
        Err(ImageError::TooLarge {
            len: len as usize,
            cap,
        })
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests;
