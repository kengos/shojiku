//! `shojiku-image` — image assets for the render pipeline.
//!
//! Owns everything between "an image was referenced" and "positioned,
//! validated bytes/vectors are ready to draw": source classification
//! (bundled file / data URI / inline SVG / remote URL), the host-side
//! [`AssetPolicy`] deciding which sources are acceptable per item, the
//! [`ImageLimits`] on their size and number, the raster header checks, the
//! SVG subset parser, and the [`AssetStore`] that layout measures from and
//! renderers draw from (mirroring how `FontStore` is shared between those
//! stages).

mod decode;
mod error;
#[doc(hidden)]
pub mod fuzz;
mod geom;
mod limits;
mod policy;
mod prepare;
mod raster;
mod source;
mod store;
mod svg;

pub use decode::{RgbaImage, decode_raster};
pub use error::ImageError;
pub use geom::PathCmd;
pub use limits::{ImageLimits, MAX_CELL_IMAGE_ASSETS};
pub use policy::{AssetMode, AssetPolicy};
pub use prepare::{
    asset_key, cell_asset_key, document_asset_key, prepare_assets, prepare_assets_injected,
};
pub use raster::{RasterFormat, checked_dimensions, sniff};
pub use source::{DataUriPayload, ImageSource, classify, decode_data_uri};
pub use store::{Asset, AssetKind, AssetStore};
pub use svg::{
    Affine, GradientStop, GradientTransform, LinearGradient, RadialGradient, SpreadMode, SvgPaint,
    SvgPath, SvgTree, parse_svg,
};
