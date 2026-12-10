import { type StoredMediaType, ValidationError } from '../../../shared-kernel/index.js';

// What the app accepts as a file (ADR-0036): photos and PDFs, told apart by their first
// bytes, never by the name or by what the browser claims. SVG and HTML, which can carry
// scripts, are not among them.

/** The largest file accepted, in bytes. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** A photo is kept at most this wide and tall; the phone shrinks it before too. */
export const MAX_IMAGE_SIDE = 2000;
/** The longest name kept, before its extension. */
const MAX_NAME_LENGTH = 100;

export type ImageMediaType = Exclude<StoredMediaType, 'application/pdf'>;

const EXTENSIONS: Record<StoredMediaType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** The media type by its signature, or null when it is none of those accepted. */
export function mediaTypeOf(bytes: Uint8Array): StoredMediaType | null {
  const startsWith = (signature: readonly number[], offset = 0) =>
    bytes.length >= offset + signature.length &&
    signature.every((byte, i) => bytes[offset + i] === byte);
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // RIFF....WEBP
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'; // %PDF-
  return null;
}

/** What an upload is, or why it is refused. */
export function checkUpload(bytes: Uint8Array): StoredMediaType {
  if (bytes.length === 0) throw new ValidationError('FILE_EMPTY', 'The file is empty');
  if (bytes.length > MAX_FILE_BYTES) {
    throw new ValidationError(
      'FILE_TOO_LARGE',
      `${bytes.length} bytes, more than ${MAX_FILE_BYTES}`,
    );
  }
  const type = mediaTypeOf(bytes);
  if (!type) {
    throw new ValidationError('FILE_TYPE_UNSUPPORTED', 'Only JPG, PNG, WebP and PDF are kept');
  }
  return type;
}

export const isImage = (type: StoredMediaType): type is ImageMediaType =>
  type !== 'application/pdf';

/**
 * The name to keep: the last part of what was uploaded (no folders), without control
 * characters or quotes, at most 100 characters, and with the extension of what it is.
 */
export function cleanFileName(name: string, type: StoredMediaType): string {
  const last = name.normalize('NFC').split(/[\\/]/).at(-1) ?? '';
  // By code point, on purpose: a control character is one, whatever it is attached to.
  const stem = Array.from(last.replace(/\.[^.]*$/, ''))
    .filter((char) => char.charCodeAt(0) >= 0x20 && char !== '\u007f' && char !== '"')
    .join('')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return `${stem || 'archivo'}.${EXTENSIONS[type]}`;
}
