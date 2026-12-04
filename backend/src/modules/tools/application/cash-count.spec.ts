import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, Money, UnitNumber } from '../../../shared-kernel/index.js';
import type { GetMonthHistory } from '../../reports/application/index.js';
import { ClearCashCount, GetCashCount, SaveCashCount } from './cash-count.js';
import { InMemoryCashCountRepository } from './testing.js';

/** The history as `GetMonthHistory` answers it: only the newest month's cash matters here. */
const historyWith = (cash: number | null) =>
  ({
    execute: () =>
      Promise.resolve({
        reportingStarted: cash !== null,
        months: cash === null ? [] : [{ closingBalance: Money.ofCentavos(cash) }],
      }),
  }) as unknown as GetMonthHistory;

const o501: Actor = { role: 'OWNER', userId: 'u501', unit: UnitNumber.of(501) };
const o401: Actor = { role: 'OWNER', userId: 'u401', unit: UnitNumber.of(401) };
const count = { pieces: { 'bill-1000': 4 }, account: Money.ofPesos(250) };

function setup(cash: number | null = 425000) {
  const counts = new InMemoryCashCountRepository();
  const clock = FixedClock.on('2027-01-12');
  return {
    counts,
    clock,
    get: new GetCashCount(counts),
    save: new SaveCashCount(counts, historyWith(cash), clock),
    clear: new ClearCashCount(counts),
  };
}

describe('the cash counter’s saved state (phase 38)', () => {
  it('keeps an owner’s count with the book’s cash at that moment, and only theirs', async () => {
    const { get, save, clock } = setup();

    await save.execute(o501, count);

    const saved = await get.execute(o501);
    expect(saved).toMatchObject({ userId: 'u501', pieces: { 'bill-1000': 4 } });
    expect(saved?.account.centavos).toBe(25000);
    expect(saved?.cashAtSave?.centavos).toBe(425000);
    expect(saved?.savedAt).toEqual(clock.now());
    expect(await get.execute(o401)).toBeNull();
  });

  it('keeps only the last one', async () => {
    const { get, save } = setup();
    await save.execute(o501, count);
    await save.execute(o501, { pieces: { 'coin-50': 2 }, account: Money.ZERO });

    expect((await get.execute(o501))?.pieces).toEqual({ 'coin-50': 2 });
  });

  it('saves no cash before the books start', async () => {
    const { get, save } = setup(null);
    await save.execute(o501, count);

    expect((await get.execute(o501))?.cashAtSave).toBeNull();
  });

  it('forgets it on «Borrar lo guardado», leaving the others', async () => {
    const { get, save, clear } = setup();
    await save.execute(o501, count);
    await save.execute(o401, count);
    await clear.execute(o501);

    expect(await get.execute(o501)).toBeNull();
    expect(await get.execute(o401)).not.toBeNull();
  });

  it('lets neither a reader nor the superadmin keep one', async () => {
    const { save, counts } = setup();

    await expect(
      save.execute({ role: 'READER', userId: 'r', unit: UnitNumber.of(501) }, count),
    ).rejects.toThrow(withCode('READ_ONLY'));
    await expect(save.execute({ role: 'SUPERADMIN', userId: 'a' }, count)).rejects.toThrow(
      withCode('OWNERS_ONLY'),
    );
    expect(counts.rows.size).toBe(0);
  });
});
