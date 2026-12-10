import { describe, expect, it } from 'vitest';
import { pngSize } from './png.ts';
import { pngHeader } from './testing.ts';

describe('pngSize', () => {
  it('reads the width and height from the header', () => {
    expect(pngSize(pngHeader(824, 1830))).toEqual({ width: 824, height: 1830 });
  });

  it('refuses what is not a PNG', () => {
    expect(() => pngSize(new TextEncoder().encode('GIF89a and some more bytes here'))).toThrow(
      'Not a PNG',
    );
  });
});
