//! The limits a host can set, bundled: the `…Limits` of each crate that owns
//! some, and the one check of a host's `(key, value)` pairs (`pairs`). No row
//! lives here; each is in its owner's `limits.rs`.
//!
//! Pure: reading an argument or a JSON document is the host's part.

use serde_json::Value;
use shojiku_core::limit::{Set, Table};
use shojiku_core::{InputLimits, LimitSpec};
use shojiku_image::ImageLimits;
use shojiku_layout::LayoutLimits;
use shojiku_render_png::PngLimits;

#[cfg(feature = "clap")]
pub mod flags;
mod pairs;

pub use pairs::{LimitError, from_json_pairs, from_pairs, refusals};

/// Every limit a host can set, at its default unless the host gave a value.
/// A host makes one with [`Limits::from_pairs`] or
/// [`Limits::from_json_pairs`], reads the documents under its `input`
/// ([`load_sources`](crate::load_sources) and the functions beside it) and
/// hands the whole to [`prepare`](crate::prepare) in
/// [`PrepareCtx`](crate::PrepareCtx).
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Limits {
    /// The limits the template, the definitions and the params are read under.
    pub input: InputLimits,
    /// The limits of the layout.
    pub layout: LayoutLimits,
    /// The limits on the images of a document.
    pub image: ImageLimits,
    /// The limits of the PNG preview.
    pub png: PngLimits,
}

/// One row of [`Limits::specs`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub struct LimitRow {
    /// The name a host gives the limit, such as `maxPreviewPixels`.
    pub key: &'static str,
    /// The value in effect when the host gives none.
    pub default: u64,
    /// The largest value accepted; the smallest is 1.
    pub most: u64,
    /// One sentence: what the limit bounds.
    pub doc: &'static str,
}

impl LimitRow {
    /// The flag that sets the limit on a command line, without its dashes:
    /// `maxPages` is `max-pages`.
    #[must_use]
    pub fn flag(&self) -> String {
        let mut flag = String::new();
        for letter in self.key.chars() {
            if letter.is_ascii_uppercase() {
                flag.push('-');
            }
            flag.push(letter.to_ascii_lowercase());
        }
        flag
    }

    /// What the `--help` of a program says of that flag.
    #[must_use]
    pub fn flag_help(&self) -> String {
        format!(
            "{} Default {}, at most {}",
            self.doc, self.default, self.most
        )
    }
}

impl Limits {
    /// The limits a host named, the rest at their defaults: [`from_pairs`]
    /// over the engine's limits alone.
    ///
    /// # Errors
    /// Every pair that is refused, in the order given: a key given a second
    /// time, a key that no limit has, a value outside 1 to the most.
    pub fn from_pairs<'a>(
        pairs: impl IntoIterator<Item = (&'a str, u64)>,
    ) -> Result<Self, Vec<LimitError>> {
        from_pairs(pairs)
    }

    /// [`from_pairs`](Self::from_pairs) for the members of a JSON `limits`
    /// object, in the order written and with any repeated key kept, so that
    /// a repeat is reported instead of the later value winning:
    /// [`from_json_pairs`] over the engine's limits alone.
    ///
    /// # Errors
    /// As [`from_pairs`](Self::from_pairs), and a value that is not a JSON
    /// integer of zero or more on a key that exists.
    pub fn from_json_pairs(pairs: &[(String, Value)]) -> Result<Self, Vec<LimitError>> {
        from_json_pairs(pairs)
    }

    /// Every limit a host can set: key, default, most and description. A
    /// list of limits for a reader is made from this, not written by hand.
    pub fn specs() -> impl Iterator<Item = LimitRow> {
        let Self {
            input,
            layout,
            image,
            png,
        } = Self::default();
        rows(InputLimits::SPECS, input)
            .chain(rows(LayoutLimits::SPECS, layout))
            .chain(rows(ImageLimits::SPECS, image))
            .chain(rows(PngLimits::SPECS, png))
    }

    /// Every limit a host can set with its value in these limits, in the
    /// order of [`specs`](Self::specs).
    pub fn values(&self) -> impl Iterator<Item = (&'static str, u64)> {
        let Self {
            input,
            layout,
            image,
            png,
        } = *self;
        values(InputLimits::SPECS, input)
            .chain(values(LayoutLimits::SPECS, layout))
            .chain(values(ImageLimits::SPECS, image))
            .chain(values(PngLimits::SPECS, png))
    }
}

/// The engine's limits as one table: the pair is offered to each owner in
/// turn, and the first that has the key answers.
impl Table for Limits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        let Self {
            input,
            layout,
            image,
            png,
        } = self;
        input
            .set(key, value)
            .or_else(|| layout.set(key, value))
            .or_else(|| image.set(key, value))
            .or_else(|| png.set(key, value))
    }

    fn has(key: &str) -> bool {
        InputLimits::has(key)
            || LayoutLimits::has(key)
            || ImageLimits::has(key)
            || PngLimits::has(key)
    }
}

/// The rows of one table, with the defaults read from `defaults`. A host with
/// a table of its own lists its rows with this, after [`Limits::specs`].
pub fn rows<T: 'static>(
    specs: &'static [LimitSpec<T>],
    defaults: T,
) -> impl Iterator<Item = LimitRow> {
    specs.iter().map(move |spec| LimitRow {
        key: spec.key,
        default: spec.value(&defaults),
        most: spec.most,
        doc: spec.doc,
    })
}

/// The keys of one table, each with its value in `limits`: what a host with a
/// table of its own puts after [`Limits::values`].
pub fn values<T: 'static>(
    specs: &'static [LimitSpec<T>],
    limits: T,
) -> impl Iterator<Item = (&'static str, u64)> {
    specs
        .iter()
        .map(move |spec| (spec.key, spec.value(&limits)))
}

#[cfg(test)]
mod image_tests;
#[cfg(test)]
mod input_tests;
#[cfg(test)]
mod layout_tests;
#[cfg(test)]
mod pipeline_tests;
#[cfg(test)]
mod tests;
