import {
  monthlyReportSchema,
  problemDetailsSchema,
  temporaryDelegationResponseSchema,
} from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { RateSettings } from '../src/modules/settings/domain/index.js';
import { PrismaRateSettingsRepository } from '../src/modules/settings/infrastructure/prisma-rate-settings.repository.js';
import { LocalDate } from '../src/shared-kernel/index.js';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

// Phase 35 (ADR-0045) through the API: 502 holds October and November 2026 and asks 501 to
// cover some days; while it does, 501 writes the book and nobody pays a penalty.

const ctx = useTestDatabase();
const clock = FixedClock.on('2026-10-02');
const api = useTestApp({ clock });
const http = () => request(api.app.getHttpServer());
let admin: string;
let owner501: string;
let owner502: string;

beforeEach(async () => {
  clock.instant = FixedClock.on('2026-10-02').instant;
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [501, 502]);
  [admin, owner501, owner502] = await Promise.all([
    tokenFor(api.app, 'admin'),
    tokenFor(api.app, '501'),
    tokenFor(api.app, '502'),
  ]);
  await http()
    .put('/api/reporting-start')
    .auth(admin, { type: 'bearer' })
    .send({ month: '2026-10', openingBalance: 500000 })
    .expect(204);
});

const view = async (token: string) =>
  temporaryDelegationResponseSchema.parse(
    (
      await http()
        .get('/api/shifts/temporary-delegation')
        .auth(token, { type: 'bearer' })
        .expect(200)
    ).body,
  );
const addCleaning = (token: string) =>
  http().post('/api/movements').auth(token, { type: 'bearer' }).send({
    date: '2026-10-02',
    category: 'CLEANING',
    amount: 27000,
    unit: null,
    description: null,
    week: null,
  });

describe('a temporary delegation, through the API', () => {
  it('lets 501 write October once it accepts, audited, and charges no penalty', async () => {
    await http().post('/api/months/2026-10/open').auth(owner502, { type: 'bearer' }).expect(200);
    expect((await addCleaning(owner501)).status).toBe(403);
    const before = await view(owner502);
    expect(before).toMatchObject({ canRequest: true, lastDay: '2026-11-30', current: null });
    expect(before.candidates).toEqual([501]);

    await http()
      .post('/api/shifts/temporary-delegations')
      .auth(owner502, { type: 'bearer' })
      .send({ delegateUnit: 501, startsOn: '2026-10-02', endsOn: null })
      .expect(204);
    const incoming = await view(owner501);
    expect(incoming.current).toMatchObject({
      administratorUnit: 502,
      delegateUnit: 501,
      state: 'PENDING',
      actions: { accept: true, reject: true, withdraw: false, end: false },
    });
    await http()
      .post(`/api/shifts/temporary-delegations/${incoming.current!.id}/accept`)
      .auth(owner501, { type: 'bearer' })
      .expect(204);

    expect((await addCleaning(owner501)).status).toBe(201);
    const october = monthlyReportSchema.parse(
      (await http().get('/api/months/2026-10').auth(owner501, { type: 'bearer' }).expect(200)).body,
    );
    expect(october.canWrite).toBe(true);
    // The shift is still 502's.
    expect(october.administration?.responsibleUnits).toEqual([502]);
    expect(await ctx.database.client.charge.count({ where: { type: 'SHIFT_SKIP_PENALTY' } })).toBe(
      0,
    );
    const log = await ctx.database.client.auditLog.findMany({
      where: { entity: 'temporary_delegation', entityId: incoming.current!.id },
      orderBy: { occurredAt: 'asc' },
    });
    expect(log.map((entry) => entry.action)).toEqual([
      'TEMPORARY_DELEGATION_REQUESTED',
      'TEMPORARY_DELEGATION_ACCEPTED',
    ]);

    // 502 takes it back: 501 stops writing at once.
    await http()
      .post(`/api/shifts/temporary-delegations/${incoming.current!.id}/end`)
      .auth(owner502, { type: 'bearer' })
      .expect(204);
    expect((await addCleaning(owner501)).status).toBe(403);
  });

  it('refuses the superadmin a request, and a day past the period', async () => {
    const refused = await http()
      .post('/api/shifts/temporary-delegations')
      .auth(admin, { type: 'bearer' })
      .send({ delegateUnit: 501, startsOn: '2026-10-02', endsOn: null });
    expect(refused.status).toBe(403);
    expect(problemDetailsSchema.parse(refused.body).code).toBe('SHIFT_ADMIN_ONLY');

    const late = await http()
      .post('/api/shifts/temporary-delegations')
      .auth(owner502, { type: 'bearer' })
      .send({ delegateUnit: 501, startsOn: '2026-10-02', endsOn: '2026-12-01' });
    expect(late.status).toBe(422);
    expect(problemDetailsSchema.parse(late.body).code).toBe('TEMPORARY_DELEGATION_PAST_PERIOD');

    const reversed = await http()
      .post('/api/shifts/temporary-delegations')
      .auth(owner502, { type: 'bearer' })
      .send({ delegateUnit: 501, startsOn: '2026-10-05', endsOn: '2026-10-04' });
    expect(reversed.status).toBe(400);
  });

  it('keeps one open per period in the database', async () => {
    const row = {
      periodStart: new Date('2026-10-01'),
      administratorUnit: 502,
      delegateUnit: 501,
      requestedBy: (await ctx.database.client.user.findFirstOrThrow({ where: { username: '502' } }))
        .id,
      requestedAt: new Date(),
      startsOn: new Date('2026-10-03'),
      lastDay: new Date('2026-11-30'),
      status: 'PENDING' as const,
    };
    await ctx.database.client.temporaryDelegation.create({
      data: { id: '00000000-0000-4000-8000-000000000001', ...row },
    });

    await expect(
      ctx.database.client.temporaryDelegation.create({
        data: { id: '00000000-0000-4000-8000-000000000002', ...row },
      }),
    ).rejects.toThrow(/one_open_per_period|unique/i);
    await expect(
      ctx.database.client.temporaryDelegation.create({
        data: {
          id: '00000000-0000-4000-8000-000000000003',
          ...row,
          status: 'REJECTED',
          delegateUnit: 502,
        },
      }),
    ).rejects.toThrow(/other_depto|check/i);
  });
});
