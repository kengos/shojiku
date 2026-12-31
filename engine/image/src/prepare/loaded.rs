//! What each image source loaded to, kept for one preparation, so an image
//! that many items and rows name is read once. It holds no decision about a
//! user of an image: the caller checks the policy before it asks here, and
//! reports a failure for each user.

use crate::error::ImageError;
use crate::store::AssetKind;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::rc::Rc;

/// Why a source is not an image that can be used.
#[derive(Debug)]
pub(crate) struct Refusal {
    pub(crate) error: ImageError,
    /// Whether it is the answer of the decoder of the image's format.
    pub(crate) by_decoder: bool,
}

impl From<ImageError> for Refusal {
    fn from(error: ImageError) -> Self {
        Self {
            error,
            by_decoder: false,
        }
    }
}

/// The result of loading one source, shared by everything that names it.
pub(super) type Outcome = Rc<Result<AssetKind, Refusal>>;

/// The outcomes so far, by source text and by bundled file. `'a` is the
/// template and the params, which hold every source text: a text is never
/// copied, and its address stays its own.
#[derive(Default)]
pub(super) struct Loaded<'a> {
    /// By where the text is. A text is found by its address first.
    by_address: HashMap<(*const u8, usize), Outcome>,
    by_text: HashMap<&'a str, Outcome>,
    by_file: HashMap<PathBuf, Outcome>,
}

impl<'a> Loaded<'a> {
    /// The outcome of a source text without the white space around it: a
    /// `data:` URI, SVG markup, or a bundled path as it is written. `load`
    /// runs for the first of equal texts.
    pub(super) fn text(
        &mut self,
        text: &'a str,
        load: impl FnOnce(&mut Self) -> Outcome,
    ) -> Outcome {
        let address = (text.as_ptr(), text.len());
        if let Some(outcome) = self.by_address.get(&address) {
            return Rc::clone(outcome);
        }
        let known = self.by_text.get(text).map(Rc::clone);
        let outcome = known.unwrap_or_else(|| {
            let outcome = load(self);
            self.by_text.insert(text, Rc::clone(&outcome));
            outcome
        });
        self.by_address.insert(address, Rc::clone(&outcome));
        outcome
    }

    /// The outcome of a bundled file, whatever path the source wrote for it.
    /// `load` runs for the first path that leads to the file, so its error
    /// must not quote that path.
    pub(super) fn file(
        &mut self,
        name: &Path,
        load: impl FnOnce() -> Result<AssetKind, Refusal>,
    ) -> Outcome {
        if let Some(outcome) = self.by_file.get(name) {
            return Rc::clone(outcome);
        }
        let outcome = Rc::new(load());
        self.by_file.insert(name.to_path_buf(), Rc::clone(&outcome));
        outcome
    }
}

#[cfg(test)]
mod tests;
