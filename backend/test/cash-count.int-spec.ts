import {
  cashCountResponseSchema,
  problemDetailsSchema,
  savedCashCountSchema,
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

// The cash counter's saved state (phase 38, ADR-0049). The books start in November 2026 with
// $4,250.00 in the box.
const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-11-27') });
const http = () => request(api.app.getHttpServer());

let admin: string;
let owner501: string;
let owner502: string;

beforeEach(async () => {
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
    .send({ month: '2026-11', openingBalance: 425000 })
    .expect(204);
  await http().post('/api/months/2026-11/open').auth(admin, { type: 'bearer' }).expect(200);
});

const savedOf = async (token: string) =>
  cashCountResponseSchema.parse(
    (await http().get('/api/tools/cash-count').auth(token, { type: 'bearer' }).expect(200)).body,
  ).saved;

const count = { pieces: { 'bill-1000': 4, 'coin-50': 3 }, account: 123456 };

describe('the cash counter API (phase 38)', () => {
  it('keeps an owner’s own count with the book’s cash, and nobody else reads it', async () => {
    const saved = savedCashCountSchema.parse(
      (
        await http()
          .put('/api/tools/cash-count')
          .auth(owner502, { type: 'bearer' })
          .send(count)
          .expect(200)
      ).body,
    );
    expect(saved).toMatchObject({ ...count, cashAtSave: 425000 });

    expect(await savedOf(owner502)).toEqual(saved);
    // Not the shift's: 501 has its own, empty, and the superadmin none.
    expect(await savedOf(owner501)).toBeNull();
    expect(await savedOf(admin)).toBeNull();

    await http().delete('/api/tools/cash-count').auth(owner502, { type: 'bearer' }).expect(204);
    expect(await savedOf(owner502)).toBeNull();
  });

  it('writes nothing to the audit log', async () => {
    const before = await ctx.database.client.auditLog.count();
    await http().put('/api/tools/cash-count').auth(owner501, { type: 'bearer' }).send(count);
    await http().delete('/api/tools/cash-count').auth(owner501, { type: 'bearer' });

    expect(await ctx.database.client.auditLog.count()).toBe(before);
  });

  it('refuses the superadmin, and pieces the counter does not have', async () => {
    const refused = await http()
      .put('/api/tools/cash-count')
      .auth(admin, { type: 'bearer' })
      .send(count);
    expect(refused.status).toBe(403);
    expect(problemDetailsSchema.parse(refused.body).code).toBe('OWNERS_ONLY');

    const invalid = await http()
      .put('/api/tools/cash-count')
      .auth(owner501, { type: 'bearer' })
      .send({ pieces: { 'bill-3': 1 }, account: 0 });
    expect(invalid.status).toBe(400);
    expect(problemDetailsSchema.parse(invalid.body).code).toBe('VALIDATION_FAILED');
  });
});
