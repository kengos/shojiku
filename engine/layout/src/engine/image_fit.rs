//! Image `fit` math: the drawn size of an asset in its content box, held
//! to the layout length cap, and the layout item that draws the asset at
//! that size. Shared by image items and image table cells.

use shojiku_core::ImageFit;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticSink};
use shojiku_layout_box::{MAX_RESOLVED_PT, centered_start};

use super::overflow::exceeds;
use crate::tree::{ClipShape, ImageShape, LayoutItem};

/// `object-fit` math (CSS): the drawn size for an `iw × ih` asset in a
/// `cw × ch` content box. Aspect-preserving: `contain` fits inside
/// (letterbox), `cover` fills and overflows (min vs max scale).
fn fit_size(fit: ImageFit, (iw, ih): (f64, f64), cw: f64, ch: f64) -> (f64, f64) {
    match fit {
        ImageFit::Contain => {
            let scale = (cw / iw).min(ch / ih);
            (iw * scale, ih * scale)
        }
        ImageFit::Cover => {
            let scale = (cw / iw).max(ch / ih);
            (iw * scale, ih * scale)
        }
        ImageFit::Stretch => (cw, ch),
        ImageFit::None => (iw, ih),
    }
}

/// [`fit_size`], with a drawn width or height over [`MAX_RESOLVED_PT`]
/// replaced by the `contain` size and reported as `length_out_of_range`.
///
/// `none` draws an asset at its intrinsic size (an SVG viewBox unit or a
/// raster pixel per pt) and `cover` scales a long thin asset until its
/// shorter side fills the box, so its longer side can exceed the box many
/// times over: either can compute a drawn size larger than the content
/// box; the renderers scale every path and pixel by that size.
/// `contain` always fits inside the content box, whose own lengths are
/// already capped.
pub(super) fn fitted_size(
    fit: ImageFit,
    intrinsic: (f64, f64),
    cw: f64,
    ch: f64,
    diags: &mut impl DiagnosticSink,
) -> (f64, f64) {
    let (dw, dh) = fit_size(fit, intrinsic, cw, ch);
    let longer = dw.max(dh);
    if longer <= MAX_RESOLVED_PT {
        return (dw, dh);
    }
    diags.push(
        Diagnostic::new(Code::LengthOutOfRange)
            .arg("value", longer)
            .arg("max", MAX_RESOLVED_PT),
    );
    fit_size(ImageFit::Contain, intrinsic, cw, ch)
}

/// The layout item for an image of `drawn = (dw, dh)` centered in the
/// content box `content = (x, y, w, h)`: an [`ImageShape`], wrapped in a
/// [`ClipShape`] over the content box when `clips_to_viewport` is set
/// (an SVG, whose paths may leave its `viewBox`) or when the drawn width
/// or height exceeds the content box (`cover`/`none`). A raster that fits
/// stays a bare shape, with no clip node.
///
/// `drawn` is the result of [`fitted_size`], which the caller runs where
/// its diagnostics belong in the walk; this function pushes none.
pub(super) fn fitted_image_item(
    asset_id: String,
    (dw, dh): (f64, f64),
    clips_to_viewport: bool,
    (x, y, w, h): (f64, f64, f64, f64),
    opacity: f32,
    link: Option<String>,
) -> LayoutItem {
    let shape = LayoutItem::Image(ImageShape {
        asset_id,
        x: centered_start(x, w, dw),
        y: centered_start(y, h, dh),
        w: dw,
        h: dh,
        opacity,
        link,
    });
    if clips_to_viewport || exceeds(dw, w) || exceeds(dh, h) {
        LayoutItem::Clip(ClipShape {
            x,
            y,
            w,
            h,
            items: vec![shape],
            ..Default::default()
        })
    } else {
        shape
    }
}

#[cfg(test)]
mod tests;
