import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LocalDate, Money, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import { CHARGE_TYPES, Charge, compareChargesForPayment } from './charge.js';
import { allocatePayments, type UnitPayment } from './payment-allocation.js';

// Phase 43: properties of the payment allocation, checked over generated charges and
// payments instead of hand-picked cases. Whatever a depto owes and pays, no centavo is lost
// or invented, nothing is covered twice, and the oldest charge is always covered first.

const unit = UnitNumber.of(302);
const firstMonth = YearMonth.of(2026, 8);
const firstDay = LocalDate.of(2026, 8, 1);

const monthAt = (index: number) => {
  let month = firstMonth;
  for (let i = 0; i < index; i++) month = month.next();
  return month;
};

/** Up to 30 charges of distinct months and types, each of $0.01 to $2,000.00. */
const charges = fc
  .uniqueArray(
    fc.record({
      month: fc.integer({ min: 0, max: 23 }),
      type: fc.constantFrom(...CHARGE_TYPES),
      amount: fc.integer({ min: 1, max: 200_000 }),
    }),
    { maxLength: 30, selector: ({ month, type }) => `${month}:${type}` },
  )
  .map((rows) =>
    rows.map(({ month, type, amount }) =>
      Charge.create(unit, monthAt(month), type, Money.ofCentavos(amount)),
    ),
  );

/** Up to 30 payments of $0.01 to $3,000.00, some of them on the same day. */
const payments = fc
  .uniqueArray(
    fc.record({
      id: fc.uuid(),
      day: fc.integer({ min: 0, max: 730 }),
      amount: fc.integer({ min: 1, max: 300_000 }),
    }),
    { maxLength: 30, selector: ({ id }) => id },
  )
  .map((rows) =>
    rows.map(({ id, day, amount }): UnitPayment => ({
      id,
      unit,
      date: firstDay.plusDays(day),
      amount: Money.ofCentavos(amount),
    })),
  );

const total = (amounts: readonly Money[]) => Money.sum(amounts).centavos;

/** What each key received, in centavos. */
function receivedBy<T>(rows: readonly T[], key: (row: T) => string, amount: (row: T) => Money) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(key(row), (totals.get(key(row)) ?? 0) + amount(row).centavos);
  return totals;
}

describe('allocatePayments, over generated charges and payments (phase 43)', () => {
  it('neither loses nor invents a centavo: allocated plus credit is what was paid', () => {
    fc.assert(
      fc.property(charges, payments, (owed, paid) => {
        const { allocations, unappliedCredit } = allocatePayments(unit, owed, paid);
        expect(total(allocations.map((a) => a.amount)) + unappliedCredit.centavos).toBe(
          total(paid.map((p) => p.amount)),
        );
      }),
    );
  });

  it('covers exactly the smaller of what is owed and what is paid', () => {
    fc.assert(
      fc.property(charges, payments, (owed, paid) => {
        const { allocations } = allocatePayments(unit, owed, paid);
        expect(total(allocations.map((a) => a.amount))).toBe(
          Math.min(total(owed.map((c) => c.amount)), total(paid.map((p) => p.amount))),
        );
      }),
    );
  });

  it('never covers a charge beyond its amount, nor spends a payment beyond its own', () => {
    fc.assert(
      fc.property(charges, payments, (owed, paid) => {
        const { allocations } = allocatePayments(unit, owed, paid);
        const byCharge = receivedBy(
          allocations,
          (a) => a.chargeKey,
          (a) => a.amount,
        );
        for (const charge of owed) {
          expect(byCharge.get(charge.key) ?? 0).toBeLessThanOrEqual(charge.amount.centavos);
        }
        const byPayment = receivedBy(
          allocations,
          (a) => a.paymentId,
          (a) => a.amount,
        );
        for (const payment of paid) {
          expect(byPayment.get(payment.id) ?? 0).toBeLessThanOrEqual(payment.amount.centavos);
        }
        expect(allocations.every((a) => a.amount.isPositive())).toBe(true);
      }),
    );
  });

  it('covers the oldest charges first: none gets money while an earlier one is still owed', () => {
    fc.assert(
      fc.property(charges, payments, (owed, paid) => {
        const { allocations, unappliedCredit } = allocatePayments(unit, owed, paid);
        const byCharge = receivedBy(
          allocations,
          (a) => a.chargeKey,
          (a) => a.amount,
        );
        const ordered = [...owed].sort(compareChargesForPayment);
        const due = ordered.map((c) => c.amount.centavos - (byCharge.get(c.key) ?? 0));
        const firstOwed = due.findIndex((left) => left > 0);
        if (firstOwed >= 0) {
          expect(ordered.slice(firstOwed + 1).every((c) => !byCharge.has(c.key))).toBe(true);
          // While anything is owed, no payment is left over as credit.
          expect(unappliedCredit.isZero()).toBe(true);
        }
      }),
    );
  });

  it('does not depend on the order the rows arrive in', () => {
    fc.assert(
      fc.property(
        charges,
        payments,
        fc.infiniteStream(fc.double({ min: 0, max: 1, noNaN: true })),
        (owed, paid, randoms) => {
          const shuffle = <T>(rows: readonly T[]) =>
            rows
              .map((row) => ({ row, at: randoms.next().value as number }))
              .sort((a, b) => a.at - b.at)
              .map(({ row }) => row);
          const once = allocatePayments(unit, owed, paid);
          const again = allocatePayments(unit, shuffle(owed), shuffle(paid));
          expect(again.unappliedCredit.centavos).toBe(once.unappliedCredit.centavos);
          expect(
            again.allocations.map((a) => [a.paymentId, a.chargeKey, a.amount.centavos]),
          ).toEqual(once.allocations.map((a) => [a.paymentId, a.chargeKey, a.amount.centavos]));
        },
      ),
    );
  });
});

describe('Money, over generated amounts (phase 43)', () => {
  const centavos = fc.integer({ min: -1_000_000_000, max: 1_000_000_000 });

  it('adds and subtracts whole centavos exactly, in any order', () => {
    fc.assert(
      fc.property(centavos, centavos, centavos, (a, b, c) => {
        const [x, y, z] = [a, b, c].map((n) => Money.ofCentavos(n)) as [Money, Money, Money];
        expect(
          x
            .plus(y)
            .plus(z)
            .equals(x.plus(y.plus(z))),
        ).toBe(true);
        expect(x.plus(y).equals(y.plus(x))).toBe(true);
        expect(x.plus(y).minus(y).equals(x)).toBe(true);
        expect(Money.sum([x, y, z]).centavos).toBe(a + b + c);
      }),
    );
  });

  it('reads any amount written with two decimals as its exact centavos', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 999_999_999 }), (cents) => {
        const pesos = Number(`${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`);
        expect(Money.ofPesos(pesos).centavos).toBe(cents);
      }),
    );
  });
});
