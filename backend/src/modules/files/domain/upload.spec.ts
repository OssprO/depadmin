import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { checkUpload, cleanFileName, MAX_FILE_BYTES, mediaTypeOf } from './upload.js';

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(
    values.flatMap((value) =>
      typeof value === 'string' ? Array.from(value, (char) => char.charCodeAt(0)) : [value],
    ),
  );

describe('what a file is, by its first bytes', () => {
  it('tells the four kinds accepted apart', () => {
    expect(mediaTypeOf(bytes(0xff, 0xd8, 0xff, 0xe1, 0, 0))).toBe('image/jpeg');
    expect(mediaTypeOf(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png');
    expect(mediaTypeOf(bytes('RIFF', 0x24, 0, 0, 0, 'WEBPVP8 '))).toBe('image/webp');
    expect(mediaTypeOf(bytes('%PDF-1.7\n'))).toBe('application/pdf');
  });

  it('refuses the rest, whatever its name says', () => {
    expect(mediaTypeOf(bytes('GIF89a'))).toBeNull();
    expect(mediaTypeOf(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(mediaTypeOf(bytes('<!DOCTYPE html><script>'))).toBeNull();
    expect(mediaTypeOf(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).toBeNull();
    expect(mediaTypeOf(bytes(0xff, 0xd8))).toBeNull();
    expect(() => checkUpload(bytes('<html>'))).toThrow(withCode('FILE_TYPE_UNSUPPORTED'));
  });

  it('refuses an empty file and one over 10 MB', () => {
    expect(() => checkUpload(new Uint8Array())).toThrow(withCode('FILE_EMPTY'));
    const large = new Uint8Array(MAX_FILE_BYTES + 1);
    large.set([0xff, 0xd8, 0xff]);
    expect(() => checkUpload(large)).toThrow(withCode('FILE_TOO_LARGE'));
    expect(checkUpload(large.subarray(0, MAX_FILE_BYTES))).toBe('image/jpeg');
  });
});

describe('the name a file is kept with', () => {
  it('keeps the last part, with the extension of what it is', () => {
    expect(cleanFileName('C:\\Users\\vecina\\Ticket señal.JPG', 'image/jpeg')).toBe(
      'Ticket señal.jpg',
    );
    expect(cleanFileName('../../etc/passwd', 'application/pdf')).toBe('passwd.pdf');
    expect(cleanFileName('factura.pdf.exe', 'application/pdf')).toBe('factura.pdf.pdf');
    expect(cleanFileName('IMG_0042.HEIC', 'image/jpeg')).toBe('IMG_0042.jpg');
  });

  it('drops control characters and quotes, and cuts a long name', () => {
    expect(cleanFileName('a"b\u0000c\nd.png', 'image/png')).toBe('abcd.png');
    expect(cleanFileName(`${'x'.repeat(150)}.webp`, 'image/webp')).toBe(`${'x'.repeat(100)}.webp`);
    expect(cleanFileName('   .jpg', 'image/jpeg')).toBe('archivo.jpg');
    expect(cleanFileName('', 'application/pdf')).toBe('archivo.pdf');
  });
});
