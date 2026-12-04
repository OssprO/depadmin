import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { Money, YearMonth } from '../../../shared-kernel/index.js';
import { expense, garbage, otherIncome, payment, pesos } from '../../cashbook/domain/testing.js';
import { admin } from '../../shifts/application/testing.js';
import { booksFixture } from './testing.js';

const m = (text: string) => YearMonth.parse(text);

/**
 * The books from August 2026, on 3 October: August and September closed, October open.
 * 401 pays August and September in August; 402 pays in September, which goes to its August
 * fee; 501 pays both months late, on 1 October.
 */
async function threeMonths() {
  const fx = booksFixture('2026-10-03');
  await fx.setStart.execute(admin, { month: m('2026-08'), openingBalance: pesos(5000) });
  await fx.open.execute(admin, m('2026-10'));
  for (const row of [
    payment('2026-08-05', 401, 1400),
    garbage('2026-08-08', '2026-08-03'),
    expense('2026-08-10', 'CLEANING', 270),
    expense('2026-08-20', 'OTHER_EXPENSE', 120, 'Focos'),
    payment('2026-09-30', 402, 700),
    otherIncome('2026-09-12', 500, 'Cooperación'),
    expense('2026-09-20', 'OTHER_EXPENSE', 2500, 'Bomba de agua'),
    expense('2026-09-21', 'OTHER_EXPENSE', 120, 'Escoba'),
    payment('2026-10-01', 501, 1400),
    expense('2026-10-02', 'OTHER_EXPENSE', 300, 'Pintura'),
  ]) {
    await fx.add.execute(admin, row);
  }
  await fx.close.execute(admin, m('2026-08'));
  await fx.close.execute(admin, m('2026-09'));
  return fx;
}

describe('GetYearlySummary', () => {
  it('adds up to its months: income, expense, the balance and each type', async () => {
    const fx = await threeMonths();

    const summary = await fx.summary.execute(m('2026-01'), m('2026-12'));

    expect(summary.months.map((figures) => [String(figures.month), figures.status])).toEqual([
      ['2026-08', 'CLOSED'],
      ['2026-09', 'CLOSED'],
      ['2026-10', 'OPEN'],
    ]);
    expect(summary.income).toEqual(Money.sum(summary.months.map((f) => f.income)));
    expect(summary.expense).toEqual(Money.sum(summary.months.map((f) => f.expense)));
    expect(summary.openingBalance).toEqual(pesos(5000));
    expect(summary.closingBalance).toEqual(summary.months.at(-1)?.closingBalance);
    expect(summary.closingBalance).toEqual(
      summary.openingBalance.plus(summary.income).minus(summary.expense),
    );
    // Each month opens with what the one before closed.
    expect(summary.months[1]?.openingBalance).toEqual(summary.months[0]?.closingBalance);
    const { byCategory } = summary;
    expect(byCategory.UNIT_PAYMENT.plus(byCategory.OTHER_INCOME)).toEqual(summary.income);
    expect(Money.sum([byCategory.GARBAGE, byCategory.CLEANING, byCategory.OTHER_EXPENSE])).toEqual(
      summary.expense,
    );
    expect(byCategory.OTHER_EXPENSE).toEqual(pesos(3040));
    expect(summary.biggestExpenses.map((row) => [row.description, String(row.amount)])).toEqual([
      ['Bomba de agua', '2500.00'],
      ['Pintura', '300.00'],
      ['Focos', '120.00'],
      ['Escoba', '120.00'],
    ]);
  });

  it('tells how each month’s fees were paid: on time or ahead, late, or not yet', async () => {
    const fx = await threeMonths();

    const { fees } = await fx.summary.execute(m('2026-08'), m('2026-10'));

    expect(
      fees.map((fee) => [
        String(fee.month),
        String(fee.charged),
        String(fee.onTime),
        String(fee.late),
        String(fee.owed),
      ]),
    ).toEqual([
      // 401 on time; 402 in September and 501 in October, late.
      ['2026-08', '7000.00', '700.00', '1400.00', '4900.00'],
      // 401 ahead; 501 late.
      ['2026-09', '7000.00', '700.00', '700.00', '5600.00'],
      ['2026-10', '7000.00', '0.00', '0.00', '7000.00'],
    ]);
  });

  it('follows each depto’s arrears as each month ended', async () => {
    const fx = await threeMonths();

    const { arrears } = await fx.summary.execute(m('2026-08'), m('2026-10'));

    const of = (unit: number) =>
      arrears
        .find((row) => row.unit.value === unit)
        ?.months.map((month) => [month.monthsOwed, String(month.owed)]);
    expect(of(401)).toEqual([
      [0, '0.00'],
      [0, '0.00'],
      [1, '700.00'],
    ]);
    // Its September payment went to August, so September was owed instead.
    expect(of(402)).toEqual([
      [1, '700.00'],
      [1, '700.00'],
      [2, '1400.00'],
    ]);
    expect(of(501)).toEqual([
      [1, '700.00'],
      [2, '1400.00'],
      [1, '700.00'],
    ]);
  });

  it('tells how each depto paid each month’s fee, as of today', async () => {
    const fx = await threeMonths();

    const { arrears } = await fx.summary.execute(m('2026-08'), m('2026-10'));

    const of = (unit: number) =>
      arrears.find((row) => row.unit.value === unit)?.months.map((month) => month.fee);
    // 401 paid August and September in August; 402 paid August in September; 501 paid both
    // months on 1 October. October is owed by everyone.
    expect(of(401)).toEqual(['ON_TIME', 'ON_TIME', 'OWED']);
    expect(of(402)).toEqual(['LATE', 'OWED', 'OWED']);
    expect(of(501)).toEqual(['LATE', 'LATE', 'OWED']);
    expect(of(101)).toEqual(['OWED', 'OWED', 'OWED']);
  });

  it('covers 1 to 24 opened months, forwards', async () => {
    const fx = await threeMonths();
    const invalid = withCode('SUMMARY_RANGE_INVALID');

    await expect(fx.summary.execute(m('2026-10'), m('2026-09'))).rejects.toThrow(invalid);
    await expect(fx.summary.execute(m('2024-10'), m('2026-10'))).rejects.toThrow(invalid);
    await expect(fx.summary.execute(m('2025-01'), m('2025-12'))).rejects.toThrow(
      withCode('REPORT_NOT_FOUND'),
    );
  });

  it('counts the months of the history, but the fees and arrears only from the cut-over', async () => {
    const fx = booksFixture('2026-08-10');
    await fx.startWithHistory.execute(admin, {
      month: m('2026-06'),
      openingBalance: pesos(1000),
      cutover: m('2026-08'),
    });
    await fx.add.execute(admin, payment('2026-06-05', 101, 700));
    await fx.add.execute(admin, expense('2026-07-20', 'OTHER_EXPENSE', 400, 'PAGO DE LUZ'));
    await fx.open.execute(admin, m('2026-08'));

    const summary = await fx.summary.execute(m('2026-06'), m('2026-08'));

    expect(summary.months.map((f) => [String(f.month), f.historical])).toEqual([
      ['2026-06', true],
      ['2026-07', true],
      ['2026-08', false],
    ]);
    expect(String(summary.closingBalance)).toBe('1300.00');
    expect(String(summary.cutover)).toBe('2026-08');
    expect(summary.fees.map((fee) => String(fee.month))).toEqual(['2026-08']);
    expect(summary.arrears[0]?.months.map((month) => String(month.month))).toEqual(['2026-08']);
  });
});
