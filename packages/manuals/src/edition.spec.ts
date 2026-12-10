import { describe, expect, it } from 'vitest';
import { appVersion, editionOf, spanishDate } from './edition.ts';

describe('the edition', () => {
  it('writes the day in Spanish, in the building’s time zone', () => {
    // 3:00 on 1 January in UTC is still 31 December in Mexico City.
    expect(spanishDate(new Date('2027-01-01T03:00:00Z'))).toBe('31 de diciembre de 2026');
  });

  it('takes the version it is given', () => {
    expect(editionOf(new Date('2026-12-09T18:00:00Z'), '1.13.0')).toEqual({
      version: '1.13.0',
      date: '9 de diciembre de 2026',
    });
  });

  it('computes the next release from the tags, or says «dev» without them', () => {
    expect(appVersion()).toMatch(/^(\d+\.\d+\.\d+|dev)$/);
  });
});
