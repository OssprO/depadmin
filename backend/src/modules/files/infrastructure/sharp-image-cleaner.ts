import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { ValidationError } from '../../../shared-kernel/index.js';
import { type ImageCleaner, type ImageMediaType, MAX_IMAGE_SIDE } from '../domain/index.js';

/** A photo of a phone is about 12 MP; this refuses decompression bombs well above that. */
const MAX_INPUT_PIXELS = 50_000_000;

/**
 * Re-encodes with sharp (libvips): turned upright by its EXIF orientation, shrunk to fit
 * `MAX_IMAGE_SIDE`, and written anew in its own format. Sharp keeps no metadata unless told
 * to, so the location, camera and the rest of the EXIF stay behind, and so does anything
 * appended to the image. Only the first frame of an animation is kept.
 */
@Injectable()
export class SharpImageCleaner implements ImageCleaner {
  async clean(bytes: Uint8Array, type: ImageMediaType): Promise<Uint8Array> {
    try {
      const image = sharp(bytes, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS })
        .rotate()
        .resize({
          width: MAX_IMAGE_SIDE,
          height: MAX_IMAGE_SIDE,
          fit: 'inside',
          withoutEnlargement: true,
        });
      const encoded =
        type === 'image/png'
          ? image.png({ compressionLevel: 9 })
          : type === 'image/webp'
            ? image.webp({ quality: 82 })
            : image.jpeg({ quality: 82, mozjpeg: true });
      return new Uint8Array(await encoded.toBuffer());
    } catch {
      throw new ValidationError('FILE_UNREADABLE', `Not a ${type} that can be read`);
    }
  }
}
