import { accountEmailSchema, unsubscribeResponseSchema } from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaUserRepository } from '../src/modules/identity/infrastructure/prisma-user.repository.js';
import { EmailCourier } from '../src/modules/mail/application/index.js';
import { FakeEmailSender } from '../src/modules/mail/application/testing.js';
import { EMAIL_SENDER } from '../src/modules/mail/domain/index.js';
import { SendReminders } from '../src/modules/reminders/application/index.js';
import { RateSettings } from '../src/modules/settings/domain/index.js';
import { PrismaRateSettingsRepository } from '../src/modules/settings/infrastructure/prisma-rate-settings.repository.js';
import { LocalDate } from '../src/shared-kernel/index.js';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

// 1 December 2026: the books start in October, which 502 held with November; 401 takes
// December and January. Nobody has paid.
const ctx = useTestDatabase();
const sender = new FakeEmailSender();
const api = useTestApp({
  clock: FixedClock.on('2026-12-01'),
  providers: [{ provide: EMAIL_SENDER, useValue: sender }],
});
const http = () => request(api.app.getHttpServer());

/** A confirmed address, set straight in the database. */
async function givenEmail(username: string, address: string) {
  const users = new PrismaUserRepository(ctx.database);
  const user = (await users.findByUsername(username))!;
  user.confirmEmail(user.requestEmail(address));
  await users.save(user);
}

beforeEach(async () => {
  sender.sent.length = 0;
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [401, 502]);
  await givenEmail('401', 'cuatro@ejemplo.mx');
  await givenEmail('502', 'cinco@ejemplo.mx');
  const admin = await tokenFor(api.app, 'admin');
  await http()
    .put('/api/reporting-start')
    .auth(admin, { type: 'bearer' })
    .send({ month: '2026-10', openingBalance: 500000 })
    .expect(204);
  await http().post('/api/months/2026-12/open').auth(admin, { type: 'bearer' }).expect(200);
});

async function sent() {
  await api.app.get(EmailCourier).idle();
  return sender.sent;
}

describe('the daily reminders (ADR-0035)', () => {
  it('sends what is due once, each to its depto, with a way out', async () => {
    const send = api.app.get(SendReminders);

    expect(await send.execute()).toEqual({ skipped: null, sent: 4, emails: 4 });
    const emails = await sent();
    expect(emails.map(({ to, subject }) => `${to}: ${subject}`).sort()).toEqual([
      'cinco@ejemplo.mx: Depto 502: $2,100 por pagar',
      'cinco@ejemplo.mx: Tu turno termina el 30 de noviembre',
      'cuatro@ejemplo.mx: Depto 401: $2,100 por pagar',
      'cuatro@ejemplo.mx: Tu turno de administrador empieza el 1 de diciembre',
    ]);
    const payment = emails.find(({ subject }) => subject === 'Depto 401: $2,100 por pagar')!;
    expect(payment.paragraphs).toContain('De diciembre de 2026: $700 de cuota.');
    expect(payment.paragraphs).toContain('De antes: $1,400, de octubre y noviembre de 2026.');
    expect(payment.unsubscribe?.oneClick).toMatch(
      /^\/api\/email\/unsubscribe\/[\w-]+\.PAYMENT_REMINDERS\./,
    );
    const handover = emails.find(({ subject }) => subject.startsWith('Tu turno termina'))!;
    expect(handover.paragraphs).toContain(
      'Cierra octubre y noviembre de 2026, con todos sus movimientos.',
    );

    // Again later that day, or the next: all sent.
    expect(await send.execute()).toEqual({ skipped: null, sent: 0, emails: 0 });
    expect(await ctx.database.client.reminderSent.count()).toBe(4);

    // Its link stops the payment reminders, and only them.
    const stopped = await http().post(payment.unsubscribe!.oneClick).expect(200);
    expect(unsubscribeResponseSchema.parse(stopped.body)).toEqual({
      topic: 'PAYMENT_REMINDERS',
      accounts: ['401'],
    });
    const mine = await http()
      .get('/api/account/email')
      .auth(await tokenFor(api.app, '401'), { type: 'bearer' })
      .expect(200);
    expect(accountEmailSchema.parse(mine.body).optOuts).toEqual(['PAYMENT_REMINDERS']);
  });

  it('turns a topic off from Mi cuenta', async () => {
    const owner = await tokenFor(api.app, '502');
    await http()
      .put('/api/account/email/topics/SHIFT_REMINDERS')
      .auth(owner, { type: 'bearer' })
      .send({ receive: false })
      .expect(200);

    await api.app.get(SendReminders).execute();
    expect((await sent()).map(({ to, subject }) => `${to}: ${subject}`).sort()).toEqual([
      'cinco@ejemplo.mx: Depto 502: $2,100 por pagar',
      'cuatro@ejemplo.mx: Depto 401: $2,100 por pagar',
      'cuatro@ejemplo.mx: Tu turno de administrador empieza el 1 de diciembre',
    ]);
  });
});
