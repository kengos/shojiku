//! The blank canvas of one page: its pixel buffer, reserved so that a
//! refusal by the allocator is an error instead of an abort. Only this
//! buffer: the other buffers of a page are allocated as before.

use crate::RenderPngError;
use tiny_skia::{IntSize, Pixmap};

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
    blank_pixmap(width, height).ok_or(RenderPngError::CanvasAllocation { width, height })
}

/// The pixmap, or `None` when it cannot exist. tiny-skia's own `Pixmap::new`
/// allocates with `vec!`, which aborts when the allocator fails and panics
/// when the byte length passes `isize::MAX`; reserving the buffer here turns
/// both into `None`.
fn blank_pixmap(width: u64, height: u64) -> Option<Pixmap> {
    let (w, h) = (u32::try_from(width).ok()?, u32::try_from(height).ok()?);
    let size = IntSize::from_wh(w, h)?;
    let pixels = (w as usize).checked_mul(h as usize)?;
    let len = pixels.checked_mul(BYTES_PER_PIXEL)?;
    let mut data = Vec::new();
    data.try_reserve_exact(len).ok()?;
    // The two lines stand in for `vec![0; len]`: the reservation is the
    // step that can be refused, and `resize` then fills what was reserved
    // without allocating again.
    data.resize(len, 0);
    Pixmap::from_vec(data, size)
}
