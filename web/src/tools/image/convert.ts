import { cropRect, decodePlan, fitSize, type CropRatio, type OutType } from './logic';

export interface ConvertOptions {
  type: OutType;
  /** 0.4–1 for JPG/WebP. */
  quality: number;
  maxSide: number | undefined;
  crop: CropRatio;
}

export interface Converted {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Width and height of the picture (as its EXIF rotation shows it) from the file header, without
 * keeping a full-resolution copy in memory. Rejects if the browser cannot read the format.
 */
export function readSize(file: Blob): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ w: img.naturalWidth, h: img.naturalHeight });
      } else reject(new Error('decode'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode'));
    };
    img.src = url;
  });
}

/**
 * Decodes (rotated as the EXIF says, scaled down while decoding where the result is smaller), crops,
 * scales and re-encodes in a canvas: nothing leaves the device, and the bitmap is released at once.
 */
export async function convert(
  file: Blob,
  size: { w: number; h: number },
  o: ConvertOptions,
): Promise<Converted> {
  const planned = decodePlan(size.w, size.h, o.crop, o.maxSide);
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
    ...(planned.resize
      ? {
          resizeWidth: planned.resize.w,
          resizeHeight: planned.resize.h,
          resizeQuality: 'high' as const,
        }
      : {}),
  });
  try {
    // An engine that ignored the resize (or read the header differently) decoded another size: crop
    // and scale from the bitmap as it is, never with coordinates it does not have.
    const expected = planned.resize ?? size;
    let { crop: c, out } = planned;
    if (bitmap.width !== expected.w || bitmap.height !== expected.h) {
      c = cropRect(bitmap.width, bitmap.height, o.crop);
      out = fitSize(c.w, c.h, o.maxSide);
    }
    const canvas = document.createElement('canvas');
    canvas.width = out.w;
    canvas.height = out.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no-canvas');
    if (o.type === 'image/jpeg') {
      // JPG has no transparency: paint white first instead of black.
      // eslint-disable-next-line no-restricted-syntax -- the exported file's own background, not interface colour
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, out.w, out.h);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, c.x, c.y, c.w, c.h, 0, 0, out.w, out.h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, o.type, o.quality),
    );
    // A browser that cannot write the format silently falls back to PNG: treat that as a failure.
    if (!blob || blob.type !== o.type) throw new Error('encode');
    return { blob, width: out.w, height: out.h };
  } finally {
    bitmap.close();
  }
}
