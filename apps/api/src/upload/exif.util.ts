import sharp from 'sharp';

/**
 * Re-encode image buffers without EXIF / ICC / XMP metadata (Req 50.4).
 * Non-image buffers are returned unchanged.
 */
export async function stripImageExif(buffer: Buffer): Promise<Buffer> {
  if (!buffer || buffer.length === 0) {
    return buffer;
  }

  try {
    const pipeline = sharp(buffer, { failOn: 'none' }).rotate(); // apply orientation then drop EXIF
    const meta = await pipeline.metadata();
    const format = meta.format;

    if (format === 'jpeg') {
      return pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    }
    if (format === 'png') {
      return pipeline.png({ compressionLevel: 9 }).toBuffer();
    }
    if (format === 'webp') {
      return pipeline.webp({ quality: 90 }).toBuffer();
    }

    // Unknown / unsupported — pass through without claiming EXIF strip
    return buffer;
  } catch {
    // Corrupt or non-image payload: leave untouched; validation happens elsewhere
    return buffer;
  }
}

/** True when MIME indicates an image that should be EXIF-stripped before store. */
export function mimeRequiresExifStrip(mimeType: string): boolean {
  return (
    mimeType === 'image/jpeg' ||
    mimeType === 'image/png' ||
    mimeType === 'image/webp'
  );
}
