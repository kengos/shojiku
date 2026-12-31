//! Test-only fixture builders shared by the raster tests.

/// Builds a minimal valid PNG (fixed-color square) for tests.
pub fn tiny_png(width: u32, height: u32) -> Vec<u8> {
    // A PNG is: signature, IHDR, IDAT (zlib'd scanlines), IEND. The
    // IDAT here uses stored (uncompressed) deflate blocks.
    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();

    let mut ihdr = Vec::new();
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    // 8-bit grayscale, no interlace.
    ihdr.extend_from_slice(&[8, 0, 0, 0, 0]);
    push_chunk(&mut out, b"IHDR", &ihdr);

    // Raw scanlines: each row is a filter byte + `width` gray pixels.
    let mut raw = Vec::new();
    for _ in 0..height {
        raw.push(0u8);
        raw.extend(std::iter::repeat_n(0x55u8, width as usize));
    }
    push_chunk(&mut out, b"IDAT", &zlib(&raw));

    push_chunk(&mut out, b"IEND", &[]);
    out
}

/// `raw` in a zlib wrapper around a single stored deflate block.
fn zlib(raw: &[u8]) -> Vec<u8> {
    let mut idat = vec![0x78, 0x01];
    let len = raw.len() as u16;
    idat.push(0x01);
    idat.extend_from_slice(&len.to_le_bytes());
    idat.extend_from_slice(&(!len).to_le_bytes());
    idat.extend_from_slice(raw);
    idat.extend_from_slice(&adler32(raw).to_be_bytes());
    idat
}

/// A PNG of 2 x 1 indexed pixels, both of the first color, with a `PLTE`
/// chunk of this content when one is given.
pub fn indexed_png(palette: Option<&[u8]>) -> Vec<u8> {
    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
    push_chunk(&mut out, b"IHDR", &[0, 0, 0, 2, 0, 0, 0, 1, 8, 3, 0, 0, 0]);
    if let Some(palette) = palette {
        push_chunk(&mut out, b"PLTE", palette);
    }
    push_chunk(&mut out, b"IDAT", &zlib(&[0, 0, 0]));
    push_chunk(&mut out, b"IEND", &[]);
    out
}

fn push_chunk(out: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    let mut crc_input = kind.to_vec();
    crc_input.extend_from_slice(data);
    out.extend_from_slice(&crc32(&crc_input).to_be_bytes());
}

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

fn adler32(data: &[u8]) -> u32 {
    let (mut a, mut b) = (1u32, 0u32);
    for &byte in data {
        a = (a + u32::from(byte)) % 65521;
        b = (b + a) % 65521;
    }
    (b << 16) | a
}

/// Builds a one-frame GIF whose logical screen is `screen` (width,
/// height) and whose first frame is `frame` (left, top, width, height).
pub fn gif_with_frame(screen: (u16, u16), frame: (u16, u16, u16, u16)) -> Vec<u8> {
    let mut out = Vec::new();
    {
        let palette = [0, 0, 0, 255, 255, 255];
        let mut encoder =
            gif::Encoder::new(&mut out, screen.0, screen.1, &palette).expect("gif encoder");
        let pixels = vec![1u8; usize::from(frame.2) * usize::from(frame.3)];
        let first = gif::Frame {
            left: frame.0,
            top: frame.1,
            width: frame.2,
            height: frame.3,
            buffer: std::borrow::Cow::Owned(pixels),
            ..Default::default()
        };
        encoder.write_frame(&first).expect("gif frame");
    }
    out
}

/// A PNG of this size and color type, 8 bits a channel, up to the first byte
/// of its pixels.
pub fn png_start(width: u32, height: u32, color: png::ColorType) -> Vec<u8> {
    png_start_of_depth(8, width, height, color)
}

/// [`png_start`] with this many bits a channel.
pub fn png_start_of_depth(depth: u8, width: u32, height: u32, color: png::ColorType) -> Vec<u8> {
    let mut ihdr = Vec::new();
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    ihdr.extend_from_slice(&[depth, color as u8, 0, 0, 0]);
    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
    push_chunk(&mut out, b"IHDR", &ihdr);
    out.extend_from_slice(b"\0\0\0\x01IDAT");
    out
}

/// A chunk of a WebP: its name, its length and its content.
pub fn webp_chunk(name: &[u8; 4], content: &[u8]) -> Vec<u8> {
    let mut out = name.to_vec();
    out.extend_from_slice(&(content.len() as u32).to_le_bytes());
    out.extend_from_slice(content);
    out.resize(out.len().next_multiple_of(2), 0);
    out
}

/// A WebP of these chunks.
pub fn webp_file(chunks: &[Vec<u8>]) -> Vec<u8> {
    let content = [b"WEBP".to_vec(), chunks.concat()].concat();
    webp_chunk(b"RIFF", &content)
}

/// The header of an extended WebP that is this size and has these flags.
pub fn webp_header(flags: u8, width: u32, height: u32) -> Vec<u8> {
    let mut content = vec![flags, 0, 0, 0];
    content.extend_from_slice(&(width - 1).to_le_bytes()[..3]);
    content.extend_from_slice(&(height - 1).to_le_bytes()[..3]);
    webp_chunk(b"VP8X", &content)
}

/// The pixels of a lossless WebP of this size, one color.
pub fn webp_lossless(width: u32, height: u32) -> Vec<u8> {
    let mut out = Vec::new();
    let pixels = [10, 20, 30].repeat((width * height) as usize);
    image_webp::WebPEncoder::new(&mut out)
        .encode(&pixels, width, height, image_webp::ColorType::Rgb8)
        .expect("webp encode");
    let size = u32::from_le_bytes([out[16], out[17], out[18], out[19]]);
    out[20..20 + size as usize].to_vec()
}

/// A 3x2 lossy WebP (`VP8 ` chunk, written by cwebp) whose height field
/// carries the scaling code 1 in its top two bits: `0x4002`, size 2.
pub const WEBP_LOSSY_SCALED_HEIGHT: [u8; 56] = [
    0x52, 0x49, 0x46, 0x46, 0x30, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
    0x24, 0x00, 0x00, 0x00, 0x70, 0x01, 0x00, 0x9d, 0x01, 0x2a, 0x03, 0x00, 0x02, 0x40, 0x02, 0x00,
    0x34, 0x25, 0x8c, 0x02, 0x74, 0x01, 0x88, 0x40, 0x00, 0xfe, 0xf9, 0x93, 0x6c, 0x19, 0x6d, 0xb1,
    0x51, 0x18, 0x4d, 0x24, 0x76, 0x00, 0x00, 0x00,
];

/// The pixels of a lossy WebP of 3 x 2 px.
pub fn webp_lossy() -> Vec<u8> {
    WEBP_LOSSY_SCALED_HEIGHT[20..].to_vec()
}

/// A frame of an animated WebP: where it is, its size and its chunks.
pub fn webp_frame((x, y): (u32, u32), (width, height): (u32, u32), chunks: &[Vec<u8>]) -> Vec<u8> {
    let mut content = Vec::new();
    for field in [x / 2, y / 2, width - 1, height - 1, 0] {
        content.extend_from_slice(&field.to_le_bytes()[..3]);
    }
    content.push(0);
    content.extend(chunks.concat());
    webp_chunk(b"ANMF", &content)
}

/// An animated WebP with alpha, of this size and this one frame.
pub fn webp_animation(width: u32, height: u32, frame: Vec<u8>) -> Vec<u8> {
    webp_file(&[
        webp_header(0x12, width, height),
        webp_chunk(b"ANIM", &[0; 6]),
        frame,
    ])
}

/// An alpha chunk of 3 x 2 opaque pixels, not compressed: those of
/// [`webp_lossy`].
pub fn webp_alpha() -> Vec<u8> {
    webp_chunk(b"ALPH", &[0, 255, 255, 255, 255, 255, 255])
}

/// A tiny 4x3 solid JPEG (generated once with `sips`; JPEG has no
/// pure-Rust encoder in the tree). Colors are approximate after lossy
/// compression, so tests assert structure, not exact bytes.
const TINY_JPEG_B64: &str = "/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAABKADAAQAAAABAAAAAwAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAAwAEAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A8Pooor+dz/SA/9k=";

/// The bytes of [`TINY_JPEG_B64`].
pub fn jpeg_bytes() -> Vec<u8> {
    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    STANDARD.decode(TINY_JPEG_B64).expect("jpeg fixture")
}

/// [`jpeg_bytes`] with its header saying this size.
pub fn jpeg_of(width: u16, height: u16) -> Vec<u8> {
    let mut out = jpeg_bytes();
    let frame = out
        .windows(4)
        .position(|w| w == [0xFF, 0xC0, 0x00, 0x11])
        .expect("a baseline frame header");
    out[frame + 5..frame + 7].copy_from_slice(&height.to_be_bytes());
    out[frame + 7..frame + 9].copy_from_slice(&width.to_be_bytes());
    out
}

/// A GIF of this size up to the first byte of its first frame's pixels; the
/// frame is the logical screen.
pub fn gif_start(width: u16, height: u16) -> Vec<u8> {
    let size = [width.to_le_bytes(), height.to_le_bytes()].concat();
    let mut out = b"GIF89a".to_vec();
    out.extend_from_slice(&size);
    // A global palette of two colors, then the image descriptor.
    out.extend_from_slice(&[0x80, 0, 0, 0, 0, 0, 255, 255, 255, 0x2C, 0, 0, 0, 0]);
    out.extend_from_slice(&size);
    out.extend_from_slice(&[0, 2, 1]);
    out
}

/// [`jpeg_of`] `size` with a second frame header, of `other`, in a comment
/// that only imagesize reads.
pub fn jpeg_of_two_sizes(size: (u16, u16), other: (u16, u16)) -> Vec<u8> {
    let mut out = vec![0xFF, 0xD8, 0xFF, 0xFF, 0, 8];
    // A comment, whose text is the start of a frame header.
    out.extend_from_slice(&[0xFF, 0xFE, 0, 13, 0, 0, 0xFF, 0xC0, 0, 0x11, 8]);
    out.extend_from_slice(&other.1.to_be_bytes());
    out.extend_from_slice(&other.0.to_be_bytes());
    out.extend_from_slice(&jpeg_of(size.0, size.1)[2..]);
    out
}

/// [`jpeg_bytes`] with only the first `components` of the three its frame
/// header has, and one of them in its scan.
pub fn jpeg_of_components(components: u8) -> Vec<u8> {
    let jpeg = jpeg_bytes();
    let at = |marker: u8| {
        jpeg.windows(2)
            .position(|w| w == [0xFF, marker])
            .expect("the marker")
    };
    let (frame, scan) = (at(0xC0), at(0xDA));
    let kept = 10 + 3 * usize::from(components);
    let mut out = jpeg[..frame + kept].to_vec();
    out[frame + 3] = 8 + 3 * components;
    out[frame + 9] = components;
    out.extend_from_slice(&jpeg[frame + 19..scan]);
    out.extend_from_slice(&[0xFF, 0xDA, 0, 8, 1, 1, 0, 0, 0x3F, 0]);
    out.extend_from_slice(&jpeg[scan + 14..]);
    out
}
