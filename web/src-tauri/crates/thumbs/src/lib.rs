//! Device exchange: a small preview of a received image (package 2c, concept
//! `docs/design/device-exchange/CONCEPT.md` §5). Made on the receiving device, in Rust, from the
//! finished file; the shell keeps it as a small JPEG in the app's cache and hands its bytes to the
//! page by the file's token – never a path.
//!
//! An image from another device is untrusted input, so the decoder is fenced in:
//! * the type comes from the file's first bytes (JPEG, PNG, WebP, GIF), never from its name or the
//!   sender's media type – SVG, HEIC and everything else get no preview;
//! * at most [`MAX_BYTES`] on disk, at most [`MAX_SIDE`] pixels a side and [`MAX_PIXELS`] in all
//!   (read from the header before anything is decoded), the decoder's memory capped as well;
//! * an animated GIF or WebP gives its first frame;
//! * anything that fails is simply no preview (`None`).
//!
//! Pure Rust (`image` with its own decoders), no `unsafe`, nothing logged.

#![forbid(unsafe_code)]

use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits};
use std::io::{Cursor, Read};
use std::path::Path;

/// Files above this size get no preview.
pub const MAX_BYTES: u64 = 20 * 1024 * 1024;
/// At most this many pixels (width × height).
pub const MAX_PIXELS: u64 = 40_000_000;
/// At most this many pixels on either side.
pub const MAX_SIDE: u32 = 16_384;
/// The preview fits in this square.
pub const EDGE: u32 = 320;
/// JPEG quality of the preview.
const QUALITY: u8 = 78;

/// The image types that get a preview, told apart by their first bytes.
fn sniff(head: &[u8]) -> Option<ImageFormat> {
    if head.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some(ImageFormat::Jpeg)
    } else if head.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(ImageFormat::Png)
    } else if head.starts_with(b"GIF87a") || head.starts_with(b"GIF89a") {
        Some(ImageFormat::Gif)
    } else if head.len() >= 12 && &head[..4] == b"RIFF" && &head[8..12] == b"WEBP" {
        Some(ImageFormat::WebP)
    } else {
        None
    }
}

/// Whether a file of this name and media type may get a preview at all (cheap pre-check; the
/// first bytes decide). SVG and HEIC never do.
pub fn may_preview(mime: &str) -> bool {
    matches!(
        mime.to_ascii_lowercase().as_str(),
        "image/jpeg" | "image/png" | "image/gif" | "image/webp"
    )
}

fn limits() -> Limits {
    let mut l = Limits::default();
    l.max_image_width = Some(MAX_SIDE);
    l.max_image_height = Some(MAX_SIDE);
    // RGBA of the largest allowed image plus room for the decoder's own buffers
    l.max_alloc = Some(MAX_PIXELS * 4 + 64 * 1024 * 1024);
    l
}

/// The preview of the image in `bytes` as JPEG, or `None`.
pub fn from_bytes(bytes: &[u8]) -> Option<Vec<u8>> {
    if bytes.len() as u64 > MAX_BYTES {
        return None;
    }
    let format = sniff(&bytes[..bytes.len().min(16)])?;
    let mut reader = ImageReader::with_format(Cursor::new(bytes), format);
    reader.limits(limits());
    let mut decoder = reader.into_decoder().ok()?;
    let (w, h) = decoder.dimensions();
    if w == 0 || h == 0 || w > MAX_SIDE || h > MAX_SIDE || u64::from(w) * u64::from(h) > MAX_PIXELS
    {
        return None;
    }
    let orientation = decoder.orientation().ok();
    let mut image = DynamicImage::from_decoder(decoder).ok()?;
    if let Some(o) = orientation {
        image.apply_orientation(o);
    }
    let small = image.thumbnail(EDGE, EDGE).to_rgb8();
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, QUALITY)
        .encode_image(&small)
        .ok()?;
    Some(out)
}

/// The preview of the image file at `path` (read at most [`MAX_BYTES`]), or `None`.
pub fn from_file(path: &Path) -> Option<Vec<u8>> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    if !meta.is_file() || meta.len() > MAX_BYTES {
        return None;
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    std::fs::File::open(path)
        .ok()?
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    from_bytes(&bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb, RgbImage};

    fn encoded(img: &RgbImage, format: ImageFormat) -> Vec<u8> {
        let mut out = Cursor::new(Vec::new());
        DynamicImage::ImageRgb8(img.clone())
            .write_to(&mut out, format)
            .unwrap();
        out.into_inner()
    }

    fn sample(w: u32, h: u32) -> RgbImage {
        ImageBuffer::from_fn(w, h, |x, y| Rgb([(x % 256) as u8, (y % 256) as u8, 90]))
    }

    fn size_of(jpeg: &[u8]) -> (u32, u32) {
        image::load_from_memory_with_format(jpeg, ImageFormat::Jpeg)
            .unwrap()
            .to_rgb8()
            .dimensions()
    }

    #[test]
    fn every_allowed_type_gives_a_small_jpeg() {
        for format in [
            ImageFormat::Png,
            ImageFormat::Jpeg,
            ImageFormat::Gif,
            ImageFormat::WebP,
        ] {
            let bytes = encoded(&sample(1200, 800), format);
            let thumb = from_bytes(&bytes).unwrap_or_else(|| panic!("{format:?}"));
            assert!(thumb.starts_with(&[0xFF, 0xD8, 0xFF]));
            let (w, h) = size_of(&thumb);
            assert!(w <= EDGE && h <= EDGE, "{format:?}: {w}x{h}");
            assert_eq!(w, EDGE);
            assert!(thumb.len() < 64 * 1024);
        }
    }

    #[test]
    fn the_type_comes_from_the_bytes_not_the_name() {
        let png = encoded(&sample(40, 40), ImageFormat::Png);
        let dir = std::env::temp_dir().join(format!("nemo-thumbs-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // a PNG named .jpg still previews; a text named .png never does
        let disguised = dir.join("Foto.jpg");
        std::fs::write(&disguised, &png).unwrap();
        assert!(from_file(&disguised).is_some());
        let text = dir.join("bild.png");
        std::fs::write(&text, b"not an image at all").unwrap();
        assert!(from_file(&text).is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn svg_heic_and_others_get_no_preview() {
        let svg = br#"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>"#;
        assert!(from_bytes(svg).is_none());
        // the start of an HEIC file (ftyp heic)
        let heic = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic";
        assert!(from_bytes(heic).is_none());
        assert!(from_bytes(b"BM\x3a\x00\x00\x00\x00\x00\x00\x00\x36\x00\x00\x00").is_none());
        assert!(from_bytes(&[]).is_none());
        assert!(!may_preview("image/svg+xml") && !may_preview("image/heic"));
        assert!(may_preview("image/JPEG") && may_preview("image/webp"));
    }

    #[test]
    fn a_broken_image_is_no_preview() {
        let mut png = encoded(&sample(300, 300), ImageFormat::Png);
        png.truncate(png.len() / 2);
        assert!(from_bytes(&png).is_none());
        let mut jpeg = encoded(&sample(300, 300), ImageFormat::Jpeg);
        for b in jpeg.iter_mut().skip(200).step_by(7) {
            *b = 0;
        }
        // decodes to garbage or fails – never a panic
        let _ = from_bytes(&jpeg);
    }

    #[test]
    fn a_header_that_claims_too_many_pixels_is_refused_before_decoding() {
        // a valid 1×1 PNG whose header then says 20 000 × 20 000 (over the side limit) and
        // 10 000 × 5 000 (over the pixel limit): refused from the header alone
        for (w, h) in [(20_000u32, 20_000u32), (10_000, 5_000), (16_385, 1)] {
            let mut png = encoded(&sample(1, 1), ImageFormat::Png);
            png[16..20].copy_from_slice(&w.to_be_bytes());
            png[20..24].copy_from_slice(&h.to_be_bytes());
            let started = std::time::Instant::now();
            assert!(from_bytes(&png).is_none(), "{w}x{h}");
            assert!(started.elapsed() < std::time::Duration::from_secs(2));
        }
    }

    #[test]
    fn a_file_over_the_size_limit_is_not_read() {
        let mut big = encoded(&sample(10, 10), ImageFormat::Png);
        big.resize((MAX_BYTES + 1) as usize, 0);
        assert!(from_bytes(&big).is_none());
    }

    #[test]
    fn an_animated_gif_gives_its_first_frame() {
        use image::codecs::gif::GifEncoder;
        use image::{Delay, Frame, Rgba, RgbaImage};
        let mut out = Vec::new();
        {
            let mut enc = GifEncoder::new(&mut out);
            for colour in [[255u8, 0, 0, 255], [0, 0, 255, 255]] {
                let img = RgbaImage::from_pixel(64, 64, Rgba(colour));
                enc.encode_frame(Frame::from_parts(
                    img,
                    0,
                    0,
                    Delay::from_numer_denom_ms(100, 1),
                ))
                .unwrap();
            }
        }
        let thumb = from_bytes(&out).unwrap();
        let first = image::load_from_memory(&thumb).unwrap().to_rgb8();
        let px = first.get_pixel(10, 10);
        assert!(px[0] > 200 && px[2] < 60, "{px:?}");
    }
}
