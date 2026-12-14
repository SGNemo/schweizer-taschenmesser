use screen_snip::geometry::Rect;
use screen_snip::pixels::{crop_rgba, dim, encode_png};
use std::io::Cursor;

fn px(r: u8, g: u8, b: u8) -> u32 {
    0xFF00_0000 | (u32::from(r) << 16) | (u32::from(g) << 8) | u32::from(b)
}

#[test]
fn dim_halves_every_channel_and_clears_alpha() {
    let src = [
        0xFFFF_FFFF,
        px(0x20, 0x40, 0x60),
        0xFF00_0000,
        px(1, 3, 255),
    ];
    let mut dst = [0u32; 4];
    dim(&src, &mut dst);
    assert_eq!(dst[0], 0x007F_7F7F);
    assert_eq!(dst[1], 0x0010_2030);
    assert_eq!(dst[2], 0);
    // no bit leaks from one channel into the next
    assert_eq!(dst[3], 0x0000_017F);
}

#[test]
fn dim_stops_at_the_shorter_slice() {
    let src = [0xFFFF_FFFF; 4];
    let mut dst = [0xDEAD_BEEF; 2];
    dim(&src, &mut dst);
    assert_eq!(dst, [0x007F_7F7F; 2]);
    let mut longer = [0xDEAD_BEEF; 6];
    dim(&src, &mut longer);
    assert_eq!(longer[4], 0xDEAD_BEEF);
}

fn picture() -> Vec<u32> {
    // 3 x 2
    vec![
        px(1, 2, 3),
        px(4, 5, 6),
        px(7, 8, 9),
        px(10, 11, 12),
        px(13, 14, 15),
        px(16, 17, 18),
    ]
}

#[test]
fn crop_orders_channels_as_rgba_and_forces_opaque_alpha() {
    let mut src = picture();
    src[0] &= 0x00FF_FFFF; // alpha 0 in the source
    let out = crop_rgba(&src, 3, &Rect::new(0, 0, 1, 1));
    assert_eq!(out, vec![1, 2, 3, 255]);
}

#[test]
fn crop_takes_the_inner_part_row_by_row() {
    let out = crop_rgba(&picture(), 3, &Rect::new(1, 0, 3, 2));
    assert_eq!(
        out,
        vec![
            4, 5, 6, 255, 7, 8, 9, 255, //
            13, 14, 15, 255, 16, 17, 18, 255
        ]
    );
}

#[test]
fn crop_whole_picture() {
    let out = crop_rgba(&picture(), 3, &Rect::new(0, 0, 3, 2));
    assert_eq!(out.len(), 3 * 2 * 4);
    assert_eq!(&out[20..24], &[16, 17, 18, 255]);
}

#[test]
fn crop_clips_to_the_picture() {
    let out = crop_rgba(&picture(), 3, &Rect::new(2, -5, 50, 50));
    assert_eq!(out, vec![7, 8, 9, 255, 16, 17, 18, 255]);
}

#[test]
fn crop_outside_or_empty_gives_nothing() {
    assert!(crop_rgba(&picture(), 3, &Rect::new(10, 10, 20, 20)).is_empty());
    assert!(crop_rgba(&picture(), 3, &Rect::new(1, 1, 1, 2)).is_empty());
    assert!(crop_rgba(&picture(), 3, &Rect::default()).is_empty());
    assert!(crop_rgba(&[], 3, &Rect::new(0, 0, 1, 1)).is_empty());
    assert!(crop_rgba(&picture(), 0, &Rect::new(0, 0, 1, 1)).is_empty());
}

#[test]
fn png_round_trip() {
    let (w, h) = (5u32, 3u32);
    let mut rgba = Vec::new();
    for i in 0..w * h {
        rgba.extend_from_slice(&[i as u8, (i * 7) as u8, 255 - i as u8, 255]);
    }
    let png = encode_png(w, h, &rgba).unwrap();
    assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");

    let mut reader = png::Decoder::new(Cursor::new(&png)).read_info().unwrap();
    let mut buf = vec![0; reader.output_buffer_size().unwrap()];
    let info = reader.next_frame(&mut buf).unwrap();
    assert_eq!((info.width, info.height), (w, h));
    assert_eq!(info.color_type, png::ColorType::Rgba);
    assert_eq!(info.bit_depth, png::BitDepth::Eight);
    assert_eq!(&buf[..info.buffer_size()], &rgba[..]);
}

#[test]
fn png_rejects_data_of_the_wrong_size() {
    assert!(encode_png(4, 4, &[0; 10]).is_err());
}

#[test]
fn crop_then_png_keeps_the_pixels() {
    let src = picture();
    let rect = Rect::new(0, 1, 2, 2);
    let rgba = crop_rgba(&src, 3, &rect);
    let png = encode_png(2, 1, &rgba).unwrap();
    let mut reader = png::Decoder::new(Cursor::new(&png)).read_info().unwrap();
    let mut buf = vec![0; reader.output_buffer_size().unwrap()];
    reader.next_frame(&mut buf).unwrap();
    assert_eq!(&buf[..8], &[10, 11, 12, 255, 13, 14, 15, 255]);
}
