import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../../../test/support/database.js';
import { Instant, YearMonth } from '../../../shared-kernel/index.js';
import type { ReminderKey } from '../domain/index.js';
import { PrismaReminderLog } from './prisma-reminder-log.js';

const ctx = useTestDatabase();
const log = () => new PrismaReminderLog(ctx.database);
const now = Instant.ofEpochMillis(Date.parse('2026-12-01T15:00:00.000Z'));
const payment: ReminderKey = {
  kind: 'PAYMENT',
  month: YearMonth.parse('2026-12'),
  recipient: '401',
};

describe('PrismaReminderLog', () => {
  it('claims a reminder once, by kind, month and recipient', async () => {
    expect(await log().claim(payment, now)).toBe(true);
    expect(await log().claim(payment, now.plusSeconds(60))).toBe(false);

    expect(await log().claim({ ...payment, recipient: '402' }, now)).toBe(true);
    expect(await log().claim({ ...payment, month: YearMonth.parse('2027-01') }, now)).toBe(true);
    expect(await log().claim({ ...payment, kind: 'CLOSE_MONTHS' }, now)).toBe(true);
    expect(
      await log().claim(
        { kind: 'MONTH_LEFT_OPEN', month: payment.month, recipient: 'superadmin' },
        now,
      ),
    ).toBe(true);
    expect(await ctx.database.client.reminderSent.count()).toBe(5);
  });

  it('lets only one of two runs at once claim it', async () => {
    const claims = await Promise.all(
      [1, 2].map(() => ctx.database.run(() => log().claim(payment, now))),
    );
    expect(claims.sort()).toEqual([false, true]);
  });

  it('is undone with the unit of work that failed to enqueue its emails', async () => {
    await expect(
      ctx.database.run(async () => {
        await log().claim(payment, now);
        throw new Error('the outbox failed');
      }),
    ).rejects.toThrow('the outbox failed');
    expect(await log().claim(payment, now)).toBe(true);
  });

  it('stores only a depto or the superadmin as whom', async () => {
    await expect(log().claim({ ...payment, recipient: 'admin' }, now)).rejects.toThrow(
      /reminder_sent_recipient/,
    );
  });
});
