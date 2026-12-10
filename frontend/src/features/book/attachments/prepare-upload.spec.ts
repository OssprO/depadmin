import { MAX_ATTACHMENT_BYTES } from '@depadmin/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareUpload, UploadRefused } from './prepare-upload';

// jsdom draws nothing: the bitmap and the canvas are stubbed, and each test says what the
// browser would answer (phase 43, docs/AUDITORIA-ETAPA-4.md B-01).

const file = (name: string, type: string, bytes = 1024) =>
  new File([new Uint8Array(bytes)], name, { type });

interface Drawn {
  width: number;
  height: number;
  close: ReturnType<typeof vi.fn>;
}

/** A browser that draws a `width` × `height` photo, and encodes it as `encoded` (or fails). */
function browserDrawing(width: number, height: number, encoded: Blob | null = new Blob(['jpeg'])) {
  const bitmap: Drawn = { width, height, close: vi.fn() };
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(() => Promise.resolve(bitmap)),
  );
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(encoded));
  return { bitmap, drawImage };
}

describe('prepareUpload', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends a PDF as it is', async () => {
    const pdf = file('estado.pdf', 'application/pdf');
    await expect(prepareUpload(pdf)).resolves.toBe(pdf);
  });

  it('refuses what is neither a photo nor a PDF, and what weighs over 10 MB', async () => {
    await expect(prepareUpload(file('notas.txt', 'text/plain'))).rejects.toThrow(
      new UploadRefused('Solo se aceptan fotos (JPG, PNG o WebP) y archivos PDF.'),
    );
    await expect(
      prepareUpload(file('grande.pdf', 'application/pdf', MAX_ATTACHMENT_BYTES + 1)),
    ).rejects.toThrow(new UploadRefused('El archivo pesa más de 10 MB.'));
  });

  it('leaves a photo to the server where the browser cannot draw it', async () => {
    // jsdom has no createImageBitmap: a JPEG goes as it is, a HEIC is refused here.
    const photo = file('ticket.jpg', 'image/jpeg');
    await expect(prepareUpload(photo)).resolves.toBe(photo);
    await expect(prepareUpload(file('ticket.HEIC', 'image/heic'))).rejects.toThrow(UploadRefused);

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('cannot decode'))),
    );
    await expect(prepareUpload(photo)).resolves.toBe(photo);
  });

  it('sends a small photo the server takes as it is', async () => {
    const { bitmap, drawImage } = browserDrawing(1200, 900);
    const photo = file('ticket.png', 'image/png');

    await expect(prepareUpload(photo)).resolves.toBe(photo);
    expect(drawImage).not.toHaveBeenCalled();
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('shrinks a large photo to 2,000 px on its longer side, as a JPEG', async () => {
    const { bitmap, drawImage } = browserDrawing(4000, 3000);

    const sent = await prepareUpload(file('ticket.png', 'image/png'));

    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 2000, 1500);
    expect(sent.name).toBe('ticket.jpg');
    expect(sent.type).toBe('image/jpeg');
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('turns a HEIC the browser can draw into a JPEG, named after it', async () => {
    browserDrawing(1000, 1500);

    const sent = await prepareUpload(file('IMG_0042.HEIC', 'image/heic'));
    expect(sent).toMatchObject({ name: 'IMG_0042.jpg', type: 'image/jpeg' });

    browserDrawing(1000, 1500);
    expect((await prepareUpload(file('.heic', 'image/heic'))).name).toBe('foto.jpg');
  });

  it('keeps the original when the photo cannot be encoded', async () => {
    browserDrawing(4000, 3000, null);
    const photo = file('ticket.webp', 'image/webp');
    await expect(prepareUpload(photo)).resolves.toBe(photo);
  });
});
