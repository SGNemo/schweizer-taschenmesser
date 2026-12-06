//! The frozen picture as 32-bit pixels (`0xAARRGGBB` words, top-down rows, as a Windows DIB
//! section holds them): dimming for the overlay, cutting out the result, PNG.

use crate::geometry::Rect;

/// Halves every colour channel: the overlay's dark veil, computed once per snip.
pub fn dim(src: &[u32], dst: &mut [u32]) {
    for (d, s) in dst.iter_mut().zip(src) {
        *d = (s >> 1) & 0x007F_7F7F;
    }
}

/// Cuts `rect` out of a `width`-pixel-wide picture as RGBA bytes (alpha opaque). `rect` must lie
/// inside the picture; the part outside is ignored.
pub fn crop_rgba(src: &[u32], width: usize, rect: &Rect) -> Vec<u8> {
    let height = src.len().checked_div(width).unwrap_or(0);
    let pic = Rect::sized(0, 0, width as i32, height as i32);
    let r = rect.intersect(&pic);
    let mut out = Vec::with_capacity(r.width().max(0) as usize * r.height().max(0) as usize * 4);
    for y in r.top..r.bottom {
        let row = y as usize * width;
        for px in &src[row + r.left as usize..row + r.right as usize] {
            out.extend_from_slice(&[(px >> 16) as u8, (px >> 8) as u8, *px as u8, 0xFF]);
        }
    }
    out
}

/// RGBA bytes as a PNG file. Fast compression: the picture goes to the clipboard and the page right
/// away; the size is secondary.
pub fn encode_png(width: u32, height: u32, rgba: &[u8]) -> Result<Vec<u8>, png::EncodingError> {
    let mut out = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut out, width, height);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.set_compression(png::Compression::Fast);
        let mut w = enc.write_header()?;
        w.write_image_data(rgba)?;
    }
    Ok(out)
}
