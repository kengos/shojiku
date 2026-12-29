//! The images one render draws: the asset store, and the krilla image made
//! from each raster in it.

use crate::RenderError;
use krilla::image::Image;
use shojiku_image::{Asset, AssetStore, RasterFormat};
use std::collections::HashMap;
use std::mem::{Discriminant, discriminant};
use std::sync::Arc;

/// The asset store of one render and the krilla images made so far. Making
/// one decodes the raster, so each is made once however often it is drawn.
pub(crate) struct Images<'a> {
    assets: &'a AssetStore,
    /// By the address of the bytes, which assets that hold the same image
    /// share, and the format they are read as. The store is borrowed for
    /// `'a`, so an address stays the address of the same bytes.
    rasters: HashMap<(*const Vec<u8>, Discriminant<RasterFormat>), Image>,
}

impl<'a> Images<'a> {
    pub(crate) fn new(assets: &'a AssetStore) -> Self {
        Self {
            assets,
            rasters: HashMap::new(),
        }
    }

    pub(crate) fn asset(&self, id: &str) -> Result<&'a Asset, RenderError> {
        self.assets
            .get(id)
            .ok_or_else(|| RenderError::UnknownAsset(id.to_string()))
    }

    /// The krilla image of the raster `bytes`; `id` names the asset in an
    /// error.
    pub(crate) fn raster(
        &mut self,
        id: &str,
        format: RasterFormat,
        bytes: &'a Arc<Vec<u8>>,
    ) -> Result<Image, RenderError> {
        let key = (Arc::as_ptr(bytes), discriminant(&format));
        if let Some(image) = self.rasters.get(&key) {
            return Ok(image.clone());
        }
        let data: krilla::Data = bytes.clone().into();
        let image = match format {
            RasterFormat::Png => Image::from_png(data, true),
            RasterFormat::Jpeg => Image::from_jpeg(data, true),
            RasterFormat::Gif => Image::from_gif(data, true),
            RasterFormat::Webp => Image::from_webp(data, true),
        }
        .map_err(|reason| bad_image_error(id, &reason))?;
        self.rasters.insert(key, image.clone());
        Ok(image)
    }
}

/// Maps a krilla image rejection. Named so the error path is directly
/// unit-testable.
pub(crate) fn bad_image_error(id: &str, reason: &str) -> RenderError {
    RenderError::BadImage {
        id: id.to_string(),
        reason: reason.to_string(),
    }
}

#[cfg(test)]
mod tests;
