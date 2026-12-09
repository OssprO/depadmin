import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { LocalDate, Money } from '../../../shared-kernel/index.js';
import { RateSettings } from './rate-settings.js';
import { RateTimeline, rateAgreement } from './rate-timeline.js';

const d = (text: string) => LocalDate.parse(text);
const pesos = (amount: number) => Money.ofPesos(amount);

describe('RateTimeline', () => {
  const fee = RateTimeline.of([
    { effectiveFrom: d('2027-01-01'), amount: pesos(800) },
    { effectiveFrom: d('2026-01-01'), amount: pesos(700) },
  ]);

  it('returns the value in force on each date', () => {
    expect(fee.amountOn(d('2026-12-31')).equals(pesos(700))).toBe(true);
    expect(fee.amountOn(d('2027-01-01')).equals(pesos(800))).toBe(true);
    expect(fee.amountOn(d('2030-06-15')).equals(pesos(800))).toBe(true);
  });

  it('orders the changes by date, however they come (phase 43)', () => {
    const timeline = RateTimeline.of([
      { effectiveFrom: d('2027-01-01'), amount: pesos(800) },
      { effectiveFrom: d('2026-01-01'), amount: pesos(700) },
    ]);
    expect(timeline.history.map((c) => String(c.effectiveFrom))).toEqual([
      '2026-01-01',
      '2027-01-01',
    ]);
    expect(timeline.amountOn(d('2027-01-01')).equals(pesos(800))).toBe(true);
  });

  it('puts a new change after the latest, not after any other (phase 43)', () => {
    const three = RateTimeline.of([
      { effectiveFrom: d('2026-01-01'), amount: pesos(700) },
      { effectiveFrom: d('2027-01-01'), amount: pesos(800) },
      { effectiveFrom: d('2028-01-01'), amount: pesos(900) },
    ]);
    expect(() => three.withChange({ effectiveFrom: d('2027-06-01'), amount: pesos(1) })).toThrow(
      withCode('RATE_CHANGE_NOT_LATEST'),
    );
  });

  it('has no value before its first change', () => {
    expect(() => fee.amountOn(d('2025-12-31'))).toThrow(withCode('RATE_NOT_DEFINED'));
  });

  it('only appends changes after the latest one', () => {
    const later = fee.withChange({ effectiveFrom: d('2028-01-01'), amount: pesos(900) });
    expect(later.history.map((c) => c.amount.toString())).toEqual(['700.00', '800.00', '900.00']);
    expect(fee.history).toHaveLength(2); // immutable
    expect(() => fee.withChange({ effectiveFrom: d('2027-01-01'), amount: pesos(1) })).toThrow(
      withCode('RATE_CHANGE_NOT_LATEST'),
    );
  });

  it('takes back a scheduled change, but never the first value', () => {
    const scheduled = fee.withChange({ effectiveFrom: d('2028-01-01'), amount: pesos(900) });
    const back = scheduled.withoutChange(d('2028-01-01'));
    expect(back.amountOn(d('2028-06-01')).equals(pesos(800))).toBe(true);
    // Any later change, not only the latest one.
    expect(scheduled.withoutChange(d('2027-01-01')).history).toHaveLength(2);
    expect(() => fee.withoutChange(d('2026-01-01'))).toThrow(withCode('RATE_CHANGE_FIRST'));
    expect(() => fee.withoutChange(d('2026-02-01'))).toThrow(withCode('RATE_CHANGE_NOT_FOUND'));
  });

  it('keeps the agreement a change came from', () => {
    const agreed = rateAgreement(d('2026-11-10'), '  Asamblea de noviembre  ');
    expect(agreed.summary).toBe('Asamblea de noviembre');
    const later = fee.withChange({
      effectiveFrom: d('2028-01-01'),
      amount: pesos(900),
      agreement: agreed,
    });
    expect(later.history.at(-1)?.agreement).toEqual(agreed);
    expect(() => rateAgreement(d('2026-11-10'), '   ')).toThrow(withCode('RATE_AGREEMENT_INVALID'));
    expect(rateAgreement(d('2026-11-10'), 'x'.repeat(300)).summary).toHaveLength(300);
    expect(() => rateAgreement(d('2026-11-10'), 'x'.repeat(301))).toThrow(
      withCode('RATE_AGREEMENT_INVALID'),
    );
  });

  it('takes values from before the first one, for months that had none in force yet', () => {
    const earlier = fee.withEarlier({ effectiveFrom: d('2022-05-01'), amount: pesos(600) });
    expect(earlier.amountOn(d('2023-06-01')).equals(pesos(600))).toBe(true);
    expect(earlier.amountOn(d('2026-06-01')).equals(pesos(700))).toBe(true);
    expect(() => fee.withEarlier({ effectiveFrom: d('2026-01-01'), amount: pesos(1) })).toThrow(
      withCode('RATE_CHANGE_NOT_EARLIER'),
    );
  });

  it('rejects empty, duplicated or non-positive histories', () => {
    expect(() => RateTimeline.of([])).toThrow(withCode('RATE_INVALID'));
    expect(() =>
      RateTimeline.of([
        { effectiveFrom: d('2026-01-01'), amount: pesos(1) },
        { effectiveFrom: d('2026-01-01'), amount: pesos(2) },
      ]),
    ).toThrow(withCode('RATE_INVALID'));
    expect(() => RateTimeline.of([{ effectiveFrom: d('2026-01-01'), amount: Money.ZERO }])).toThrow(
      withCode('RATE_INVALID'),
    );
  });
});

describe('RateSettings', () => {
  const settings = RateSettings.startingOn(d('2026-08-01'));

  it('starts with the rates of the current reports', () => {
    const rates = settings.ratesOn(d('2026-08-15'));
    expect(Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, v.toString()]))).toEqual({
      maintenanceFee: '700.00',
      cleaningPerVisit: '270.00',
      garbageWeekly: '150.00',
      shiftSkipPenalty: '500.00',
    });
  });

  it('changes one rate from a date without touching the past or the others', () => {
    const updated = settings.change('cleaningPerVisit', {
      effectiveFrom: d('2027-01-01'),
      amount: pesos(300),
    });
    expect(updated.ratesOn(d('2026-12-31')).cleaningPerVisit.equals(pesos(270))).toBe(true);
    expect(updated.ratesOn(d('2027-01-01')).cleaningPerVisit.equals(pesos(300))).toBe(true);
    expect(updated.ratesOn(d('2027-01-01')).maintenanceFee.equals(pesos(700))).toBe(true);
    expect(settings.ratesOn(d('2027-01-01')).cleaningPerVisit.equals(pesos(270))).toBe(true);
  });

  it('takes back a scheduled change of one rate', () => {
    const scheduled = settings.change('maintenanceFee', {
      effectiveFrom: d('2027-01-01'),
      amount: pesos(800),
    });
    const back = scheduled.withdraw('maintenanceFee', d('2027-01-01'));
    expect(back.ratesOn(d('2027-01-01')).maintenanceFee.equals(pesos(700))).toBe(true);
  });

  it('accepts overrides and restores from stored history', () => {
    const custom = RateSettings.startingOn(d('2026-08-01'), { garbageWeekly: pesos(160) });
    expect(custom.ratesOn(d('2026-08-01')).garbageWeekly.equals(pesos(160))).toBe(true);

    const restored = RateSettings.restore({
      maintenanceFee: settings.historyOf('maintenanceFee'),
      cleaningPerVisit: settings.historyOf('cleaningPerVisit'),
      garbageWeekly: [{ effectiveFrom: d('2026-08-01'), amount: pesos(175) }],
      shiftSkipPenalty: settings.historyOf('shiftSkipPenalty'),
    });
    expect(restored.ratesOn(d('2026-09-01')).garbageWeekly.equals(pesos(175))).toBe(true);
  });
});
