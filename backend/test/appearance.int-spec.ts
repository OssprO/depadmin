import {
  currentPaletteResponseSchema,
  paletteScheduleSchema,
  paletteSchedulesResponseSchema,
  problemDetailsSchema,
} from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

const ctx = useTestDatabase();
// 20 November 2026: Día de muertos is over, Navidad is ahead.
const api = useTestApp({ clock: FixedClock.on('2026-11-20') });
const http = () => request(api.app.getHttpServer());

let admin: string;
let owner401: string;

beforeEach(async () => {
  await givenAccounts(ctx.database, [401]);
  [admin, owner401] = await Promise.all([tokenFor(api.app, 'admin'), tokenFor(api.app, '401')]);
});

const expectProblem = (response: request.Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  expect(problemDetailsSchema.parse(response.body).code).toBe(code);
};

describe('appearance API', () => {
  it('lets the superadmin schedule palettes, shown to everyone on their days', async () => {
    const current = async () =>
      currentPaletteResponseSchema.parse(
        (await http().get('/api/appearance/palette').expect(200)).body,
      );
    expect(await current()).toEqual({ palette: null, until: null });

    const today = paletteScheduleSchema.parse(
      (
        await http()
          .post('/api/appearance/palettes')
          .auth(admin, { type: 'bearer' })
          .send({ palette: 'muertos', from: '2026-11-01', to: '2026-11-20' })
          .expect(201)
      ).body,
    );
    await http()
      .post('/api/appearance/palettes')
      .auth(admin, { type: 'bearer' })
      .send({ palette: 'navidad', from: '2026-12-01', to: '2026-12-31' })
      .expect(201);

    // Public: the login shows it too.
    expect(await current()).toEqual({ palette: 'muertos', until: '2026-11-20' });
    const list = paletteSchedulesResponseSchema.parse(
      (await http().get('/api/appearance/palettes').auth(owner401, { type: 'bearer' }).expect(200))
        .body,
    );
    expect(list.map((schedule) => schedule.palette)).toEqual(['muertos', 'navidad']);

    expectProblem(
      await http()
        .post('/api/appearance/palettes')
        .auth(admin, { type: 'bearer' })
        .send({ palette: 'primavera', from: '2026-12-24', to: '2027-01-06' }),
      409,
      'PALETTES_OVERLAP',
    );
    expectProblem(
      await http()
        .post('/api/appearance/palettes')
        .auth(owner401, { type: 'bearer' })
        .send({ palette: 'primavera', from: '2027-03-20', to: '2027-04-30' }),
      403,
      'SUPERADMIN_ONLY',
    );
    expectProblem(
      await http()
        .post('/api/appearance/palettes')
        .auth(admin, { type: 'bearer' })
        .send({ palette: 'neón', from: '2027-03-20', to: '2027-04-30' }),
      400,
      'VALIDATION_FAILED',
    );

    await http()
      .delete(`/api/appearance/palettes/${today.id}`)
      .auth(admin, { type: 'bearer' })
      .expect(204);
    expect(await current()).toEqual({ palette: null, until: null });
    const log = await ctx.database.client.auditLog.findMany({
      where: { entity: 'palette_schedule', entityId: today.id },
      orderBy: { id: 'asc' },
    });
    expect(log.map((entry) => entry.action)).toEqual([
      'PALETTE_SCHEDULED',
      'PALETTE_SCHEDULE_REMOVED',
    ]);
    await http().get('/api/appearance/palettes').expect(401);
  });
});
