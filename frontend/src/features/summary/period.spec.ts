import { describe, expect, it } from 'vitest';
import { isValidPeriod, lastTwelve, monthsIn, periodFrom, yearPeriod } from './period';

describe('the period of a summary', () => {
  it('counts its months, both ends included', () => {
    expect(monthsIn(yearPeriod(2026))).toBe(12);
    expect(monthsIn({ from: '2025-11', to: '2026-02' })).toBe(4);
    expect(monthsIn({ from: '2026-03', to: '2026-02' })).toBe(0);
    expect(monthsIn({ from: '2026-13', to: '2027-01' })).toBe(0);
  });

  it('covers 1 to 24 months', () => {
    expect(isValidPeriod({ from: '2026-10', to: '2026-10' })).toBe(true);
    expect(isValidPeriod({ from: '2025-01', to: '2026-12' })).toBe(true);
    expect(isValidPeriod({ from: '2024-12', to: '2026-12' })).toBe(false);
  });

  it('comes from the address, or is this year', () => {
    expect(periodFrom({ from: '2025-08', to: '2026-07' }, '2026-10')).toEqual({
      from: '2025-08',
      to: '2026-07',
    });
    expect(periodFrom({ from: 'ayer' }, '2026-10')).toEqual({ from: '2026-01', to: '2026-12' });
    expect(lastTwelve('2026-10')).toEqual({ from: '2025-11', to: '2026-10' });
  });
});
