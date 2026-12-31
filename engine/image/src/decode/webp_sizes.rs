//! The sizes a WebP states, compared before its pixels are read: every lossy
//! frame with the canvas, and the first frame of an animation whose alpha is in
//! a chunk of its own with its pixels.
//!
//! Neither check says that a file can be read: of what it does not follow it
//! says nothing, and the decoder does.

use crate::error::ImageError;

/// Refuses a WebP that holds a lossy frame wider or higher than its canvas,
/// wherever in the file the frame is: which frame is drawn is for the decoder
/// to say. One in the metadata counts too.
pub(super) fn check_lossy_frames(bytes: &[u8], canvas: Size) -> Result<(), ImageError> {
    let larger = bytes.windows(18).any(|header| match *header {
        // The name of the chunk, its length, a tag and the start code.
        [
            b'V',
            b'P',
            b'8',
            b' ',
            _,
            _,
            _,
            _,
            _,
            _,
            _,
            0x9D,
            0x01,
            0x2A,
            w0,
            w1,
            h0,
            h1,
        ] => lossy_side(w0, w1) > canvas.0 || lossy_side(h0, h1) > canvas.1,
        _ => false,
    });
    if larger {
        return Err(ImageError::Bad(
            "a frame of the WebP is larger than its canvas".to_string(),
        ));
    }
    Ok(())
}

/// A side of a lossy frame: the low 14 bits. The other two are a scaling code.
fn lossy_side(low: u8, high: u8) -> u32 {
    u32::from(u16::from_le_bytes([low, high]) & 0x3FFF)
}

/// Refuses an animated WebP whose first frame has an alpha chunk and is not
/// the size of its pixels.
pub(super) fn check_alpha_frame(bytes: &[u8]) -> Result<(), ImageError> {
    match sizes(bytes) {
        Some((frame, pixels)) if frame != pixels => Err(ImageError::Bad(
            "the first frame of the WebP is not the size of its pixels".to_string(),
        )),
        _ => Ok(()),
    }
}

type Size = (u32, u32);

/// The size the first frame states, and the one its lossy pixels state.
fn sizes(bytes: &[u8]) -> Option<(Size, Size)> {
    // After `RIFF`, a length and `WEBP`.
    let mut chunk = Chunk::at(bytes.get(12..)?)?;
    while chunk.name != *b"ANMF" {
        chunk = chunk.next()?;
    }
    // Its place, its size, its duration and flags, then its chunks.
    let [_, _, _, _, _, _, w0, w1, w2, h0, h1, h2] = *chunk.rest.first_chunk::<12>()?;
    let side = |low, middle, high| u32::from_le_bytes([low, middle, high, 0]) + 1;
    let frame = (side(w0, w1, w2), side(h0, h1, h2));
    let alpha = Chunk::at(chunk.rest.get(16..)?)?;
    if alpha.name != *b"ALPH" {
        return None;
    }
    // A tag of 3 bytes and a start code of 3.
    let pixels = alpha.next()?.rest;
    let [_, _, _, _, _, _, w0, w1, h0, h1] = *pixels.first_chunk::<10>()?;
    Some((frame, (lossy_side(w0, w1), lossy_side(h0, h1))))
}

/// A chunk of a WebP: its name, the length it states, and the file from its
/// content on.
struct Chunk<'a> {
    name: [u8; 4],
    length: u32,
    rest: &'a [u8],
}

impl<'a> Chunk<'a> {
    fn at(bytes: &'a [u8]) -> Option<Self> {
        let (&name, bytes) = bytes.split_first_chunk::<4>()?;
        let (&length, rest) = bytes.split_first_chunk::<4>()?;
        let length = u32::from_le_bytes(length);
        Some(Chunk { name, length, rest })
    }

    /// The chunk after this one, which starts at an even length.
    fn next(&self) -> Option<Self> {
        let padded = self.length.checked_next_multiple_of(2)?;
        Self::at(self.rest.get(usize::try_from(padded).ok()?..)?)
    }
}

#[cfg(test)]
mod tests;
