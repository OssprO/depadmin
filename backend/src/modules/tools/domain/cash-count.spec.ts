import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, Instant, Money, UnitNumber } from '../../../shared-kernel/index.js';
import { assertMaySaveCashCount, PIECES_MAX, SavedCashCount } from './index.js';

const at = Instant.ofEpochMillis(Date.parse('2027-01-12T00:40:00.000Z'));

describe('SavedCashCount', () => {
  it('keeps the pieces counted, the account and the cash it was compared with', () => {
    const count = SavedCashCount.save(
      'u501',
      { pieces: { 'bill-500': 3, 'coin-1000': 0, 'coin-50': 4 }, account: Money.ofPesos(1234.56) },
      Money.ofPesos(4250),
      at,
    );

    expect(count.pieces).toEqual({ 'bill-500': 3, 'coin-50': 4 });
    expect(count.account.centavos).toBe(123456);
    expect(count.cashAtSave?.centavos).toBe(425000);
    expect(count.savedAt).toBe(at);
  });

  it.each([-1, 1.5, PIECES_MAX + 1])('refuses %s pieces', (pieces) => {
    expect(() =>
      SavedCashCount.save('u', { pieces: { 'bill-20': pieces }, account: Money.ZERO }, null, at),
    ).toThrow(withCode('CASH_COUNT_INVALID'));
  });

  it('refuses a negative account', () => {
    expect(() =>
      SavedCashCount.save('u', { pieces: {}, account: Money.ofCentavos(-1) }, null, at),
    ).toThrow(withCode('CASH_COUNT_INVALID'));
  });
});

describe('who keeps a count (phase 38)', () => {
  it('is any owner, never a reader nor the superadmin', () => {
    const owner: Actor = { role: 'OWNER', userId: 'u', unit: UnitNumber.of(302) };
    expect(() => assertMaySaveCashCount(owner)).not.toThrow();
    expect(() =>
      assertMaySaveCashCount({ role: 'READER', userId: 'r', unit: UnitNumber.of(302) }),
    ).toThrow(withCode('READ_ONLY'));
    expect(() => assertMaySaveCashCount({ role: 'SUPERADMIN', userId: 'a' })).toThrow(
      withCode('OWNERS_ONLY'),
    );
  });
});
