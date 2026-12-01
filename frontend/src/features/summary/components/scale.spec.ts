import { describe, expect, it } from 'vitest';
import { axisLabel, columnPath, slotsFor, ticksFor } from './scale';

describe('the scale of the summary’s charts', () => {
  it('splits an axis in round steps that cover every value', () => {
    // $4,200 of income at most: $0, $2,000, $4,000 and $6,000.
    expect(ticksFor(0, 420000)).toEqual([0, 200000, 400000, 600000]);
    // A balance from $18,247 to $22,432: the axis starts near it, not at zero.
    expect(ticksFor(1824702, 2243202, 3)).toEqual([1800000, 2000000, 2200000, 2400000]);
    // One month, or a flat balance: still an axis.
    expect(ticksFor(500000, 500000).length).toBeGreaterThan(1);
    expect(ticksFor(0, 0)).toContain(0);
  });

  it('labels the axis short, in pesos', () => {
    expect(axisLabel(250000)).toBe('$2.5k');
    expect(axisLabel(2250000)).toBe('$22.5k');
    expect(axisLabel(0)).toBe('$0');
  });

  it('grows columns from their baseline, and draws nothing for zero', () => {
    expect(columnPath(10, 20, 8, 30)).toMatch(/^M10,50V24/);
    expect(columnPath(10, 50, 8, 0)).toBe('');
  });

  it('fills the width with the months, and scrolls past 30 px a month', () => {
    expect(slotsFor(656, 12).width).toBe(656);
    expect(slotsFor(320, 24).width).toBeGreaterThan(320);
  });
});
