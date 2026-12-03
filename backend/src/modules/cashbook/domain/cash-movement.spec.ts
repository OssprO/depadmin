import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { Money, UnitNumber } from '../../../shared-kernel/index.js';
import { CashMovement } from './cash-movement.js';
import { d, expense, garbage, otherIncome, payment, pesos } from './testing.js';

describe('CashMovement', () => {
  it('derives direction, sign and month from category and date', () => {
    const income = CashMovement.record('p1', payment('2026-09-03', 501));
    expect(income.direction).toBe('IN');
    expect(income.signedAmount.equals(pesos(700))).toBe(true);
    expect(String(income.month)).toBe('2026-09');

    const garbage = CashMovement.record('g1', expense('2026-09-06', 'GARBAGE', 150));
    expect(garbage.direction).toBe('OUT');
    expect(garbage.signedAmount.equals(pesos(-150))).toBe(true);
  });

  it('requires a positive amount', () => {
    expect(() => CashMovement.record('x', payment('2026-09-03', 501, 0))).toThrow(
      withCode('MOVEMENT_AMOUNT_INVALID'),
    );
    expect(() =>
      CashMovement.record('x', {
        ...expense('2026-09-03', 'GARBAGE', 150),
        amount: Money.ofPesos(-150),
      }),
    ).toThrow(withCode('MOVEMENT_AMOUNT_INVALID'));
  });

  it('requires a depto on unit payments and forbids it elsewhere', () => {
    expect(() => CashMovement.record('x', { ...payment('2026-09-03', 501), unit: null })).toThrow(
      withCode('MOVEMENT_UNIT_REQUIRED'),
    );
    expect(() =>
      CashMovement.record('x', {
        ...expense('2026-09-03', 'CLEANING', 270),
        unit: UnitNumber.of(501),
      }),
    ).toThrow(withCode('MOVEMENT_UNIT_NOT_ALLOWED'));
  });

  it('requires a description on free-form rows and trims it', () => {
    expect(() => CashMovement.record('x', otherIncome('2026-09-03', 300, '  '))).toThrow(
      withCode('MOVEMENT_DESCRIPTION_REQUIRED'),
    );
    expect(() => CashMovement.record('x', expense('2026-09-03', 'OTHER_EXPENSE', 80))).toThrow(
      withCode('MOVEMENT_DESCRIPTION_REQUIRED'),
    );
    const row = CashMovement.record('x', expense('2026-09-03', 'OTHER_EXPENSE', 80, '  Focos  '));
    expect(row.details.description).toBe('Focos');
    expect(
      CashMovement.record('y', expense('2026-09-03', 'GARBAGE', 150, ' ')).details.description,
    ).toBeNull();
  });

  it('revises with the same rules', () => {
    const row = CashMovement.record('p1', payment('2026-09-03', 501));
    row.revise({ amount: pesos(1400) });
    expect(row.amount.equals(pesos(1400))).toBe(true);
    expect(() => row.revise({ category: 'GARBAGE' })).toThrow(
      withCode('MOVEMENT_UNIT_NOT_ALLOWED'),
    );
    row.revise({ category: 'GARBAGE', unit: null, week: d('2026-08-31') });
    expect(row.direction).toBe('OUT');
  });

  it('names the week a garbage row pays for, by its Monday, and only on garbage', () => {
    const late = CashMovement.record('g1', garbage('2026-09-08', '2026-08-31'));
    expect(String(late.details.week)).toBe('2026-08-31');
    expect(() =>
      CashMovement.record('x', { ...expense('2026-09-06', 'GARBAGE', 150), week: null }),
    ).toThrow(withCode('MOVEMENT_WEEK_REQUIRED'));
    expect(() => CashMovement.record('x', garbage('2026-09-06', '2026-09-06'))).toThrow(
      withCode('MOVEMENT_WEEK_INVALID'),
    );
    expect(() =>
      CashMovement.record('x', {
        ...expense('2026-09-07', 'CLEANING', 270),
        week: d('2026-09-07'),
      }),
    ).toThrow(withCode('MOVEMENT_WEEK_NOT_ALLOWED'));
  });

  it('says how a depto paid, only on a payment, and «sin indicar» by default', () => {
    expect(CashMovement.record('p', payment('2026-09-03', 501)).details.paymentMethod).toBeNull();
    const deposit = CashMovement.record('p', {
      ...payment('2026-09-03', 501),
      paymentMethod: 'DEPOSIT',
    });
    expect(deposit.details.paymentMethod).toBe('DEPOSIT');
    expect(() =>
      CashMovement.record('x', {
        ...expense('2026-09-07', 'OTHER_EXPENSE', 270, 'Foco'),
        paymentMethod: 'CASH',
      }),
    ).toThrow(withCode('MOVEMENT_PAYMENT_METHOD_NOT_ALLOWED'));
  });

  it('soft-deletes and then refuses changes', () => {
    const row = CashMovement.record('p1', payment('2026-09-03', 501));
    row.remove();
    expect(row.isRemoved).toBe(true);
    expect(() => row.remove()).toThrow(withCode('MOVEMENT_REMOVED'));
    expect(() => row.revise({ amount: pesos(1) })).toThrow(withCode('MOVEMENT_REMOVED'));
    expect(CashMovement.restore('p1', payment('2026-09-03', 501), true).isRemoved).toBe(true);
  });
});
