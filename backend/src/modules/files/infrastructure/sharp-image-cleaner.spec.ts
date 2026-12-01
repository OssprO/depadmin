import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { fakeJpeg } from '../../../../test/support/file-store.js';
import { SharpImageCleaner } from './sharp-image-cleaner.js';

const cleaner = new SharpImageCleaner();

/** A photo as a phone takes it: with where it was taken, and turned by its EXIF. */
async function phonePhoto(width: number, height: number, orientation = 1) {
  return new Uint8Array(
    await sharp({ create: { width, height, channels: 3, background: '#4a7' } })
      .jpeg()
      .withMetadata({ orientation })
      .withExif({
        IFD0: { Make: 'Telefono', Model: 'X' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '19/1 25/1 0/1' },
      })
      .toBuffer(),
  );
}

describe('SharpImageCleaner', () => {
  it('drops the metadata, where the photo was taken among it', async () => {
    const photo = await phonePhoto(400, 300);
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const cleaned = await cleaner.clean(photo, 'image/jpeg');
    const metadata = await sharp(cleaned).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.exif).toBeUndefined();
    expect([metadata.width, metadata.height]).toEqual([400, 300]);
  });

  it('turns it upright and shrinks it to 2,000 px at most', async () => {
    // Taken sideways: stored 3000 wide, shown 1500 wide once turned.
    const cleaned = await cleaner.clean(await phonePhoto(3000, 1500, 6), 'image/jpeg');
    const { width, height, orientation } = await sharp(cleaned).metadata();
    expect([width, height]).toEqual([1000, 2000]);
    expect(orientation).toBeUndefined();
  });

  it('keeps a PNG a PNG, and drops what was hidden after the image', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 4, background: '#fff0' } })
      .png()
      .toBuffer();
    const smuggled = new Uint8Array([...png, ...new TextEncoder().encode('<script>x</script>')]);

    const cleaned = await cleaner.clean(smuggled, 'image/png');
    expect((await sharp(cleaned).metadata()).format).toBe('png');
    expect(Buffer.from(cleaned).includes('<script>')).toBe(false);
  });

  it('refuses a file that only looks like a photo', async () => {
    await expect(cleaner.clean(fakeJpeg(200), 'image/jpeg')).rejects.toThrow(
      withCode('FILE_UNREADABLE'),
    );
  });
});
