import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { LocalDate } from '../../../shared-kernel/index.js';
import { assertNoOverlap, PaletteSchedule, paletteOn } from './palette-schedule.js';

const d = (text: string) => LocalDate.parse(text);
const today = d('2026-11-20');
const schedule = (id: string, from: string, to: string) =>
  PaletteSchedule.schedule({ id, palette: 'navidad', from: d(from), to: d(to) }, today);

describe('PaletteSchedule', () => {
  it('runs from its first to its last day, both included', () => {
    const december = schedule('a', '2026-12-01', '2026-12-31');
    expect(december.covers(d('2026-12-01'))).toBe(true);
    expect(december.covers(d('2026-12-31'))).toBe(true);
    expect(december.covers(d('2027-01-01'))).toBe(false);
    expect(december.covers(d('2026-11-30'))).toBe(false);
    expect(schedule('b', '2026-11-20', '2026-11-20').covers(today)).toBe(true);
  });

  it('refuses a reversed period, and one already over', () => {
    expect(() => schedule('a', '2026-12-31', '2026-12-01')).toThrow(
      withCode('PALETTE_PERIOD_INVALID'),
    );
    expect(() => schedule('a', '2026-11-01', '2026-11-19')).toThrow(
      withCode('PALETTE_PERIOD_OVER'),
    );
    // One that already started but goes on is fine.
    expect(schedule('a', '2026-11-01', '2026-11-20').to).toEqual(today);
  });

  it('keeps one palette a day', () => {
    const december = schedule('a', '2026-12-01', '2026-12-31');
    const existing = [december];
    expect(() => assertNoOverlap(schedule('b', '2026-12-31', '2027-01-06'), existing)).toThrow(
      withCode('PALETTES_OVERLAP'),
    );
    expect(() => assertNoOverlap(schedule('b', '2026-11-25', '2026-12-01'), existing)).toThrow(
      withCode('PALETTES_OVERLAP'),
    );
    expect(() =>
      assertNoOverlap(schedule('b', '2027-01-01', '2027-01-06'), existing),
    ).not.toThrow();
    // A schedule never clashes with itself.
    expect(() => assertNoOverlap(december, existing)).not.toThrow();
  });

  it('finds the palette of a day', () => {
    const schedules = [
      schedule('a', '2026-12-01', '2026-12-31'),
      schedule('b', '2027-03-20', '2027-04-30'),
    ];
    expect(paletteOn(schedules, d('2026-12-24'))?.id).toBe('a');
    expect(paletteOn(schedules, d('2027-02-14'))).toBeNull();
  });
});
