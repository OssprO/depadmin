import { problemDetailsSchema } from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { RateSettings } from '../src/modules/settings/domain/index.js';
import { PrismaRateSettingsRepository } from '../src/modules/settings/infrastructure/prisma-rate-settings.repository.js';
import { AddMovement } from '../src/modules/cashbook/application/index.js';
import {
  type Actor,
  LocalDate,
  Money,
  UNIT_OF_WORK,
  UnitNumber,
  type UnitOfWork,
} from '../src/shared-kernel/index.js';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';
import { givenApprovedChange } from './support/reforms.js';

// Requests that race each other. The domain checks run first in every request, so two of
// them can pass at once; the database (constraints and row locks) has the last word, and
// the loser must get the same answer as if it had come second.

const ctx = useTestDatabase();
const OCTOBER_2 = FixedClock.on('2026-10-02').instant;
const clock = new FixedClock(OCTOBER_2);
const api = useTestApp({ clock });
const http = () => request(api.app.getHttpServer());
let admin: string;
const superadmin: Actor = { role: 'SUPERADMIN', userId: 'race-test' };

beforeEach(async () => {
  clock.instant = OCTOBER_2;
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [501, 502]);
  admin = await tokenFor(api.app, 'admin');
  await http()
    .put('/api/reporting-start')
    .auth(admin, { type: 'bearer' })
    .send({ month: '2026-09', openingBalance: 500000 })
    .expect(204);
  await http().post('/api/months/2026-10/open').auth(admin, { type: 'bearer' }).expect(200);
});

const statuses = (responses: request.Response[]) => responses.map((r) => r.status).sort();
const codeOf = (responses: request.Response[], status: number) =>
  problemDetailsSchema.parse(responses.find((r) => r.status === status)?.body).code;

describe('concurrent requests', () => {
  it('charges the fee a month opens with, even when a rate change races the opening', async () => {
    // 1 November, before anyone opens it: 502 applies a fee approved for November itself.
    clock.instant = FixedClock.on('2026-11-01').instant;
    const [owner502, admin] = await Promise.all([
      tokenFor(api.app, '502'),
      tokenFor(api.app, 'admin'), // the earlier token expired meanwhile
    ]);
    const id = await givenApprovedChange(ctx.database, {
      parameter: 'maintenanceFee',
      value: 80000,
      appliesFrom: '2026-11',
      unit: 502,
    });
    const [change, opening] = await Promise.all([
      http()
        .post(`/api/reforms/${id}/apply`)
        .auth(owner502, { type: 'bearer' })
        .send({ from: '2026-11' }),
      http().post('/api/months/2026-11/open').auth(admin, { type: 'bearer' }),
    ]);

    expect(opening.status).toBe(200);
    // Either the change came first and November charges it, or the opening did and the
    // change is refused: never a change accepted for a month already charged without it.
    expect([200, 409]).toContain(change.status);
    if (change.status === 409) {
      expect(problemDetailsSchema.parse(change.body).code).toBe('RATE_CHANGE_TOO_EARLY');
    }
    const fees = await ctx.database.client.charge.findMany({
      where: { month: new Date('2026-11-01T00:00:00Z'), type: 'MAINTENANCE_FEE' },
    });
    expect(fees.length).toBeGreaterThan(0);
    const expected = change.status === 200 ? 80000 : 70000;
    expect(fees.every((fee) => fee.amount === expected)).toBe(true);
  });

  it('pays a garbage week once when several confirmations race', async () => {
    const confirm = () =>
      http().post('/api/movements').auth(admin, { type: 'bearer' }).send({
        date: '2026-10-01',
        category: 'GARBAGE',
        amount: 15000,
        unit: null,
        description: null,
        week: '2026-09-28',
      });

    // Enough of them that two often deadlock on the exclusion constraint: the one Postgres
    // aborts runs again and gets the same 409 as the rest.
    const responses = await Promise.all(Array.from({ length: 6 }, confirm));

    expect(statuses(responses)).toEqual([201, 409, 409, 409, 409, 409]);
    expect(codeOf(responses, 409)).toBe('GARBAGE_WEEK_PAID');
    expect(await ctx.database.client.cashMovement.count()).toBe(1);
  });

  it('delegates the same months once when two delegations race', async () => {
    const delegate = (delegateUnit: number) =>
      http()
        .post('/api/shifts/delegations')
        .auth(admin, { type: 'bearer' })
        .send({ from: '2026-12', to: '2027-01', delegateUnit, reason: 'OTHER' });

    const responses = await Promise.all([delegate(402), delegate(301)]);

    expect(statuses(responses)).toEqual([201, 409]);
    expect(codeOf(responses, 409)).toBe('DELEGATIONS_OVERLAP');
  });

  it('keeps one temporary delegation per period when two requests race', async () => {
    const owner502 = await tokenFor(api.app, '502');
    const ask = () =>
      http()
        .post('/api/shifts/temporary-delegations')
        .auth(owner502, { type: 'bearer' })
        .send({ delegateUnit: 501, startsOn: '2026-10-03', endsOn: '2026-10-06' });

    const responses = await Promise.all([ask(), ask()]);

    expect(statuses(responses)).toEqual([204, 409]);
    expect(codeOf(responses, 409)).toBe('TEMPORARY_DELEGATION_EXISTS');
    expect(await ctx.database.client.temporaryDelegation.count()).toBe(1);
  });

  it('lets only one of accepting and withdrawing a temporary delegation win', async () => {
    const [owner501, owner502] = await Promise.all([
      tokenFor(api.app, '501'),
      tokenFor(api.app, '502'),
    ]);
    await http()
      .post('/api/shifts/temporary-delegations')
      .auth(owner502, { type: 'bearer' })
      .send({ delegateUnit: 501, startsOn: '2026-10-03', endsOn: null })
      .expect(204);
    const { id } = await ctx.database.client.temporaryDelegation.findFirstOrThrow();

    const responses = await Promise.all([
      http()
        .post(`/api/shifts/temporary-delegations/${id}/accept`)
        .auth(owner501, { type: 'bearer' }),
      http()
        .post(`/api/shifts/temporary-delegations/${id}/withdraw`)
        .auth(owner502, { type: 'bearer' }),
    ]);

    expect(statuses(responses)).toEqual([204, 409]);
    expect(codeOf(responses, 409)).toBe('TEMPORARY_DELEGATION_ANSWERED');
    const { status } = await ctx.database.client.temporaryDelegation.findFirstOrThrow();
    expect(status).toBe(responses[0]?.status === 204 ? 'ACCEPTED' : 'WITHDRAWN');
  });

  it('closes the month only after a row being written commits, and counts it', async () => {
    const unitOfWork = api.app.get<UnitOfWork>(UNIT_OF_WORK);
    const add = api.app.get(AddMovement);
    let release = () => {};
    let written = () => {};
    const isWritten = new Promise<void>((resolve) => (written = resolve));
    // A $700 payment to September whose transaction has not committed yet.
    const writing = unitOfWork.run(async () => {
      await add.execute(superadmin, {
        date: LocalDate.of(2026, 9, 30),
        category: 'UNIT_PAYMENT',
        amount: Money.ofPesos(700),
        unit: UnitNumber.of(501),
        description: null,
        week: null,
      });
      written();
      await new Promise<void>((resolve) => (release = resolve));
    });
    await isWritten;

    const closing = http().post('/api/months/2026-09/close').auth(admin, { type: 'bearer' });
    const early = await Promise.race([
      closing.then(() => 'closed'),
      new Promise((resolve) => setTimeout(() => resolve('waiting'), 500)),
    ]);
    expect(early).toBe('waiting');

    release();
    await writing;
    expect((await closing).status).toBe(204);
    const september = await ctx.database.client.monthlyReport.findFirst({
      where: { month: new Date('2026-09-01') },
    });
    expect(september?.closingBalance).toBe(570000);
  });
});
