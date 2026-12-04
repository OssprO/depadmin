import { dashboardSchema } from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { RateSettings } from '../src/modules/settings/domain/index.js';
import { PrismaRateSettingsRepository } from '../src/modules/settings/infrastructure/prisma-rate-settings.repository.js';
import { JobRunLog } from '../src/platform/jobs/job-run-log.js';
import { LocalDate } from '../src/shared-kernel/index.js';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

// 1 December 2026: the books start in October with $5,000; 401 takes the shift today.
const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-12-01') });
const http = () => request(api.app.getHttpServer());

async function home(username: string) {
  const response = await http()
    .get('/api/dashboard')
    .auth(await tokenFor(api.app, username), { type: 'bearer' })
    .expect(200);
  return dashboardSchema.parse(response.body);
}

beforeEach(async () => {
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [401, 502]);
  const admin = await tokenFor(api.app, 'admin');
  await http()
    .put('/api/reporting-start')
    .auth(admin, { type: 'bearer' })
    .send({ month: '2026-10', openingBalance: 500000 })
    .expect(204);
  await http().post('/api/months/2026-12/open').auth(admin, { type: 'bearer' }).expect(200);
});

describe('GET /api/dashboard (phase 41)', () => {
  it('gives an owner the building’s figures and its depto, ordered for who holds the shift', async () => {
    const ofHolder = await home('401');

    expect(ofHolder.audience).toBe('ADMINISTRATOR');
    expect(ofHolder.cash).toMatchObject({ ok: true, data: { balance: 500000 } });
    expect(ofHolder.collection).toMatchObject({
      ok: true,
      data: { units: 10, fees: { charged: 700000, paid: 0, owed: 700000 } },
    });
    expect(ofHolder.myUnit).toMatchObject({
      ok: true,
      data: { unit: 401, nextShift: { start: '2026-12', end: '2027-01', current: true } },
    });
    expect(ofHolder.rates).toEqual({
      ok: true,
      data: { maintenanceFee: 70000, cleaningPerVisit: 27000, garbageWeekly: 15000 },
    });
    expect(ofHolder.week?.ok).toBe(true);
    expect(ofHolder.system).toBeNull();

    expect((await home('502')).audience).toBe('OWNER');
  });

  it('tells the superadmin the jobs’ last runs and the backups that backup.sh wrote down', async () => {
    const log = api.app.get(JobRunLog);
    await log.record({ name: 'purge-files', at: new Date(), failed: false, note: 'Purged 2' });
    await log.record({ name: 'purge-files', at: new Date(), failed: true, note: 'x'.repeat(900) });
    // What infra/backup.sh runs with psql once restic has the copy.
    await ctx.database.client.$executeRawUnsafe(
      `INSERT INTO backup_run (mode, snapshot) VALUES ('nightly', '1a2b3c4d'), ('local', NULL)`,
    );

    const { system, audience, myUnit } = await home('admin');

    expect(audience).toBe('SUPERADMIN');
    expect(myUnit).toBeNull();
    if (!system?.ok) throw new Error('No system widget');
    expect(system.data.version).toBe('dev');
    expect(system.data.backups.lastNightly).not.toBeNull();
    expect(system.data.backups.lastLocal).not.toBeNull();
    expect(system.data.jobs.find((job) => job.name === 'purge-files')).toMatchObject({
      failed: true,
      late: false,
    });
    expect(system.data.jobs.find((job) => job.name === 'send-reminders')).toMatchObject({
      lastRunAt: null,
      late: true,
    });
    const run = await ctx.database.client.jobRun.findUniqueOrThrow({
      where: { name: 'purge-files' },
    });
    expect(run.note).toHaveLength(500);
    expect(run.lastSuccessAt).not.toBeNull();
    await expect(
      ctx.database.client.$executeRawUnsafe(`INSERT INTO backup_run (mode) VALUES ('weekly')`),
    ).rejects.toThrow(/backup_run_mode/);
  });
});
