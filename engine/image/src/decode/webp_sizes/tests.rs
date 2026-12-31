//! Unit tests for the size checks of a WebP: how far they read a file, and
//! that they are silent about one they cannot follow.

use super::*;
use crate::raster::test_support::{
    webp_alpha, webp_animation, webp_chunk, webp_file, webp_frame, webp_header, webp_lossy,
};

/// A frame of 2 x 2 px with pixels of 3 x 2 px.
fn frame() -> Vec<u8> {
    let pixels = webp_chunk(b"VP8 ", &webp_lossy());
    webp_frame((0, 0), (2, 2), &[webp_alpha(), pixels])
}

fn check(bytes: &[u8]) -> Result<(), String> {
    check_alpha_frame(bytes).map_err(|e| e.to_string())
}

fn refused() -> Result<(), String> {
    Err("unsupported or malformed image data: the first frame of the WebP is not the size of its pixels".to_string())
}

#[test]
fn a_file_is_read_up_to_the_size_of_its_pixels_and_an_earlier_end_is_no_answer() {
    let file = webp_animation(4, 4, frame());
    // `RIFF` 12, `VP8X` 18, `ANIM` 14, `ANMF` 8 + 16, `ALPH` 16, `VP8 ` 8 + 10.
    for end in 0..=file.len() {
        let expected = if end < 102 { Ok(()) } else { refused() };
        assert_eq!(check(&file[..end]), expected, "the first {end} bytes");
    }
}

#[test]
fn chunks_before_the_frame_are_stepped_over_with_their_padding() {
    let file = webp_file(&[
        webp_header(0x12, 4, 4),
        webp_chunk(b"ABCD", &[1, 2, 3]),
        webp_chunk(b"ANIM", &[0; 6]),
        frame(),
    ]);
    assert_eq!(check(&file), refused());
}

#[test]
fn a_length_past_the_file_is_an_end_only_where_a_chunk_is_stepped_over() {
    let file = webp_animation(4, 4, frame());
    for length in [100, 0xFFFF_FFFE, 0xFFFF_FFFF_u32] {
        let stated = |at: usize| {
            let mut file = file.clone();
            file[at..at + 4].copy_from_slice(&length.to_le_bytes());
            check(&file)
        };
        // Those of `ANIM` and `ALPH`, and then of `ANMF` and `VP8 `.
        assert_eq!((stated(34), stated(72)), (Ok(()), Ok(())), "{length}");
        assert_eq!((stated(48), stated(88)), (refused(), refused()), "{length}");
    }
}

#[test]
fn a_frame_without_an_alpha_chunk_is_left_to_the_decoder() {
    let pixels = webp_chunk(b"VP8 ", &webp_lossy());
    let frame = webp_frame((0, 0), (2, 2), &[pixels.clone(), pixels]);
    assert_eq!(check(&webp_animation(4, 4, frame)), Ok(()));
}

#[test]
fn an_alpha_frame_is_compared_whatever_the_chunk_of_its_pixels_is_called() {
    let pixels = webp_chunk(b"ABCD", &webp_lossy());
    let frame = webp_frame((0, 0), (2, 2), &[webp_alpha(), pixels]);
    assert_eq!(check(&webp_animation(4, 4, frame)), refused());
}

fn lossy_check(bytes: &[u8], canvas: Size) -> Result<(), String> {
    check_lossy_frames(bytes, canvas).map_err(|e| e.to_string())
}

fn larger() -> Result<(), String> {
    Err(
        "unsupported or malformed image data: a frame of the WebP is larger than its canvas"
            .to_string(),
    )
}

#[test]
fn a_lossy_frame_is_compared_once_its_header_is_whole() {
    let file = webp_file(&[webp_header(0, 2, 2), webp_chunk(b"VP8 ", &webp_lossy())]);
    // `RIFF` 12, `VP8X` 18, `VP8 ` 8 + 10.
    for end in 0..=file.len() {
        let expected = if end < 48 { Ok(()) } else { larger() };
        assert_eq!(
            lossy_check(&file[..end], (2, 2)),
            expected,
            "the first {end} bytes"
        );
    }
}

#[test]
fn a_side_of_a_lossy_frame_is_compared_without_its_scaling_code() {
    // 3 x 2 px, each side with a scaling code.
    let mut pixels = webp_lossy();
    pixels[6..10].copy_from_slice(&[3, 0xC0, 2, 0x80]);
    let chunk = webp_chunk(b"VP8 ", &pixels);
    assert_eq!(lossy_check(&chunk, (3, 2)), Ok(()));
    assert_eq!(lossy_check(&chunk, (2, 2)), larger());
    assert_eq!(lossy_check(&chunk, (3, 1)), larger());
}

#[test]
fn bytes_that_are_not_the_header_of_a_lossy_frame_are_not_compared() {
    let chunk = webp_chunk(b"VP8 ", &webp_lossy());
    // The name, then the start code.
    for at in [0, 1, 2, 3, 11, 12, 13] {
        let mut other = chunk.clone();
        other[at] ^= 1;
        assert_eq!(lossy_check(&other, (1, 1)), Ok(()), "byte {at}");
    }
}

#[test]
fn every_lossy_frame_of_a_file_is_compared() {
    let mut small = webp_lossy();
    small[6] = 1;
    let (small, large) = (
        webp_chunk(b"VP8 ", &small),
        webp_chunk(b"VP8 ", &webp_lossy()),
    );
    let file = webp_file(&[small.clone(), large]);
    assert_eq!(lossy_check(&file, (2, 2)), larger());
    assert_eq!(
        lossy_check(&webp_file(&[small.clone(), small]), (2, 2)),
        Ok(())
    );
}
