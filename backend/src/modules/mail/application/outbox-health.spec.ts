import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { type Actor, type OutgoingEmail, UnitNumber } from '../../../shared-kernel/index.js';
import { OutboxMessage } from '../domain/index.js';
import { GetOutboxStatus } from './outbox-health.js';
import { FakeEmailSender, InMemoryOutboxRepository } from './testing.js';

const superadmin: Actor = { role: 'SUPERADMIN', userId: 'u-admin' };

describe('GetOutboxStatus', () => {
  const clock = FixedClock.on('2026-12-04');
  const email = (sendBy = clock.now().plusDays(3)): OutgoingEmail => ({
    kind: 'NOTICE',
    to: 'a@ejemplo.mx',
    subject: 'Aviso',
    paragraphs: ['Hola.'],
    action: null,
    urgent: false,
    sendBy,
  });

  it('counts what waits, since when, and what gave up in the last week', async () => {
    const repository = new InMemoryOutboxRepository();
    const sender = new FakeEmailSender();
    const status = new GetOutboxStatus(repository, sender, clock);
    const at = (daysAgo: number) => clock.now().plusDays(-daysAgo);
    const message = (id: string, daysAgo: number) =>
      OutboxMessage.enqueue(id, email(), at(daysAgo));

    await repository.add(message('old-pending', 2));
    await repository.add(message('new-pending', 0));
    await repository.add(message('failed', 3).failed('550', true, at(3)));
    await repository.add(message('failed-long-ago', 9).failed('550', true, at(9)));
    await repository.add(message('expired', 1).expired(at(1)));
    await repository.add(message('sent', 1).sent(at(1)));

    expect(await status.execute(superadmin)).toEqual({
      pending: 2,
      oldestPendingAt: at(2),
      failed: 1,
      expired: 1,
      delivers: true,
      since: at(7),
    });
    sender.configured = false;
    expect((await status.execute(superadmin)).delivers).toBe(false);
  });

  it('is the superadmin’s', async () => {
    const status = new GetOutboxStatus(
      new InMemoryOutboxRepository(),
      new FakeEmailSender(),
      clock,
    );
    await expect(
      status.execute({ role: 'OWNER', userId: 'u-1', unit: UnitNumber.of(501) }),
    ).rejects.toThrow(withCode('SUPERADMIN_ONLY'));
  });
});
