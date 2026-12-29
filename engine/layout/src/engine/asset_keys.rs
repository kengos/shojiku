//! The asset key of an image item, worked out once in one layout: a cell
//! lays the same item out for every element, and the key of a long `src:`
//! is a digest of the text.

use shojiku_core::ImageItem;
use std::collections::HashMap;

/// The keys so far, by the address of the item. Layout borrows the template
/// and copies no image item, so an address stays the address of one item.
#[derive(Default)]
pub(super) struct AssetKeys(HashMap<*const ImageItem, Option<String>>);

impl AssetKeys {
    /// [`shojiku_image::asset_key`] of an item of the template.
    pub(super) fn get(&mut self, image: &ImageItem) -> Option<String> {
        self.0
            .entry(std::ptr::from_ref(image))
            .or_insert_with(|| shojiku_image::asset_key(image))
            .clone()
    }
}

#[cfg(test)]
mod tests;
