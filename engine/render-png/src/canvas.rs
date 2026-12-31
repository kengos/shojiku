//! The buffers the size of a page: its canvas, a layer over it, and the mask
//! of a clip. Each is reserved so that a refusal by the allocator is an error
//! instead of an abort.

use crate::RenderPngError;
use tiny_skia::{IntSize, Mask, Pixmap};

/// Bytes per pixel of a tiny-skia pixmap (premultiplied RGBA8).
const BYTES_PER_PIXEL: usize = 4;

/// Allocates a blank (transparent) canvas. [`RenderRun::start`] has already
/// checked the pixel count against the cap, so a refusal here is not about
/// the cap: the size is one no pixmap can have (a zero dimension, a byte
/// length past what the target can address) or the allocator refused the
/// buffer. Each is [`RenderPngError::CanvasAllocation`], never a panic.
///
/// [`RenderRun::start`]: crate::RenderRun
pub(crate) fn new_canvas(width: u64, height: u64) -> Result<Pixmap, RenderPngError> {
    blank(width, height, BYTES_PER_PIXEL)
        .and_then(|(data, size)| Pixmap::from_vec(data, size))
        .ok_or(RenderPngError::CanvasAllocation { width, height })
}

/// Allocates a mask that hides the whole canvas, one byte per pixel. Fails as
/// [`new_canvas`] does.
pub(crate) fn new_mask(width: u64, height: u64) -> Result<Mask, RenderPngError> {
    blank(width, height, 1)
        .and_then(|(data, size)| Mask::from_vec(data, size))
        .ok_or(RenderPngError::CanvasAllocation { width, height })
}

/// A zeroed buffer of that many bytes per pixel and the size it is for, or
/// `None` when it cannot exist.
fn blank(width: u64, height: u64, bytes_per_pixel: usize) -> Option<(Vec<u8>, IntSize)> {
    let (w, h) = (u32::try_from(width).ok()?, u32::try_from(height).ok()?);
    let size = IntSize::from_wh(w, h)?;
    let pixels = (w as usize).checked_mul(h as usize)?;
    Some((zeroed(pixels.checked_mul(bytes_per_pixel)?)?, size))
}

/// `len` zero bytes, or `None` when the allocator refuses them. tiny-skia's
/// own buffers are made with `vec!`, which aborts when the allocator fails
/// and panics when the length passes `isize::MAX`; here the reservation is
/// the step that can be refused, and `resize` then fills what was reserved
/// without allocating again.
fn zeroed(len: usize) -> Option<Vec<u8>> {
    let mut data = Vec::new();
    data.try_reserve_exact(len).ok()?;
    data.resize(len, 0);
    Some(data)
}
