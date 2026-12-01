import { ATTACHMENT_MEDIA_TYPES, MAX_ATTACHMENT_BYTES } from '@depadmin/shared';

/** A photo is sent at most this wide and tall: the server keeps no more (ADR-0036). */
const MAX_SIDE = 2000;
const JPEG_QUALITY = 0.85;

/** What the file pickers offer: photos and PDFs, as the server keeps (ADR-0036). */
export const ACCEPT_FILES = ATTACHMENT_MEDIA_TYPES.join(',');

/** Why a file cannot go, in the words the form shows. */
export class UploadRefused extends Error {}

const ACCEPTED: readonly string[] = ATTACHMENT_MEDIA_TYPES;

/** «ticket.HEIC» → «ticket.jpg». */
const asJpegName = (name: string) => `${name.replace(/\.[^.]*$/, '') || 'foto'}.jpg`;

/**
 * A photo larger than 2,000 px is shrunk here, before it uses the phone's data: drawn on a
 * canvas, upright, and sent as JPEG. So is one the server would not take as it is (an
 * iPhone's HEIC, where the browser can draw it). A PDF goes as it is. The server checks and
 * re-encodes everything again; this only saves the trip.
 */
export async function prepareUpload(file: File): Promise<File> {
  const prepared = file.type.startsWith('image/') ? await shrunk(file) : file;
  if (!ACCEPTED.includes(prepared.type)) {
    throw new UploadRefused('Solo se aceptan fotos (JPG, PNG o WebP) y archivos PDF.');
  }
  if (prepared.size > MAX_ATTACHMENT_BYTES) {
    throw new UploadRefused('El archivo pesa más de 10 MB.');
  }
  return prepared;
}

async function shrunk(file: File): Promise<File> {
  // jsdom, and old browsers, cannot draw it: the server takes it as it is, or says why not.
  if (typeof createImageBitmap !== 'function') return file;
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  if (scale === 1 && ACCEPTED.includes(file.type)) {
    image.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
  );
  return blob ? new File([blob], asJpegName(file.name), { type: 'image/jpeg' }) : file;
}
