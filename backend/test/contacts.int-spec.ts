import {
  buildingServiceSchema,
  createReaderResponseSchema,
  directorySchema,
  problemDetailsSchema,
  sessionResponseSchema,
  unitContactSchema,
} from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

// The agenda (phase 34). 27 November 2026: 502 holds October and November.
const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-11-27') });
const http = () => request(api.app.getHttpServer());

let admin: string;
let owner502: string;
let owner501: string;

beforeEach(async () => {
  await givenAccounts(ctx.database, [501, 502]);
  [admin, owner502, owner501] = await Promise.all([
    tokenFor(api.app, 'admin'),
    tokenFor(api.app, '502'),
    tokenFor(api.app, '501'),
  ]);
});

const expectProblem = (response: request.Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  expect(problemDetailsSchema.parse(response.body).code).toBe(code);
};

/** A tenant of 501, signed in. */
async function tenantToken() {
  const created = createReaderResponseSchema.parse(
    (
      await http()
        .post('/api/users')
        .auth(admin, { type: 'bearer' })
        .send({ username: 'inquilino.501', unit: 501, expiresOn: null })
        .expect(201)
    ).body,
  );
  const session = await http()
    .post('/api/auth/login')
    .send({ username: 'inquilino.501', password: created.temporaryPassword })
    .expect(200);
  return sessionResponseSchema.parse(session.body).accessToken;
}

const ana = { unit: 302, name: 'Ana Pérez', phone: '+52 55 1234 5678', email: '', note: 'Dueña' };

const directoryAs = async (token: string) =>
  directorySchema.parse(
    (await http().get('/api/contacts').auth(token, { type: 'bearer' }).expect(200)).body,
  );

describe('the agenda API (phase 34)', () => {
  it('lets the shift administrator keep a depto contact, audited without its phone', async () => {
    const added = unitContactSchema.parse(
      (
        await http()
          .post('/api/contacts/units')
          .auth(owner502, { type: 'bearer' })
          .send(ana)
          .expect(201)
      ).body,
    );
    expect(added).toMatchObject({ unit: 302, phone: '5512345678', email: null, note: 'Dueña' });

    await http()
      .put(`/api/contacts/units/${added.id}`)
      .auth(owner502, { type: 'bearer' })
      .send({ ...ana, email: 'Ana@Ejemplo.mx' })
      .expect(200);

    const directory = await directoryAs(owner501);
    expect(directory.canEdit).toBe(false);
    expect(directory.units.find(({ unit }) => unit === 302)?.contacts).toEqual([
      { ...added, email: 'ana@ejemplo.mx' },
    ]);
    expect((await directoryAs(owner502)).canEdit).toBe(true);

    await http()
      .delete(`/api/contacts/units/${added.id}`)
      .auth(owner502, { type: 'bearer' })
      .expect(204);
    expect((await directoryAs(admin)).units.every(({ contacts }) => contacts.length === 0)).toBe(
      true,
    );

    const audited = await ctx.database.client.auditLog.findMany({
      where: { entityId: added.id },
      orderBy: { id: 'asc' },
    });
    expect(audited.map((entry) => [entry.action, entry.entityLabel])).toEqual([
      ['UNIT_CONTACT_ADDED', '302 · Ana Pérez'],
      ['UNIT_CONTACT_REVISED', '302 · Ana Pérez'],
      ['UNIT_CONTACT_REMOVED', '302 · Ana Pérez'],
    ]);
    expect(JSON.stringify(audited.map((entry) => entry.changes))).not.toMatch(
      /5512345678|ejemplo/i,
    );
  });

  it('lets the shift administrator keep the services', async () => {
    const added = buildingServiceSchema.parse(
      (
        await http()
          .post('/api/contacts/services')
          .auth(owner502, { type: 'bearer' })
          .send({ name: 'Gas', contactName: '', phone: '', notes: 'Pipa los lunes' })
          .expect(201)
      ).body,
    );
    expect(added).toMatchObject({ name: 'Gas', contactName: null, phone: null });

    await http()
      .put(`/api/contacts/services/${added.id}`)
      .auth(owner502, { type: 'bearer' })
      .send({ name: 'Gas', contactName: 'Don Beto', phone: '55 2222 3333', notes: null })
      .expect(200);
    expect((await directoryAs(owner501)).services).toEqual([
      { id: added.id, name: 'Gas', contactName: 'Don Beto', phone: '5522223333', notes: null },
    ]);

    await http()
      .delete(`/api/contacts/services/${added.id}`)
      .auth(owner502, { type: 'bearer' })
      .expect(204);
    expect((await directoryAs(owner501)).services).toEqual([]);
  });

  it('shows the superadmin the agenda but refuses their edits', async () => {
    expect((await directoryAs(admin)).canEdit).toBe(false);
    expectProblem(
      await http().post('/api/contacts/units').auth(admin, { type: 'bearer' }).send(ana),
      403,
      'SHIFT_ADMIN_ONLY',
    );
    expectProblem(
      await http()
        .post('/api/contacts/services')
        .auth(admin, { type: 'bearer' })
        .send({ name: 'Gas', contactName: null, phone: null, notes: null }),
      403,
      'SHIFT_ADMIN_ONLY',
    );
  });

  it('refuses an owner without the shift', async () => {
    expectProblem(
      await http().post('/api/contacts/units').auth(owner501, { type: 'bearer' }).send(ana),
      403,
      'SHIFT_ADMIN_ONLY',
    );
  });

  it('is closed to a read-only user', async () => {
    const tenant = await tenantToken();

    expectProblem(
      await http().get('/api/contacts').auth(tenant, { type: 'bearer' }),
      403,
      'OWNERS_ONLY',
    );
    expectProblem(
      await http().post('/api/contacts/units').auth(tenant, { type: 'bearer' }).send(ana),
      403,
      'READ_ONLY',
    );
  });

  it('validates the phone and answers 404 for what does not exist', async () => {
    expectProblem(
      await http()
        .post('/api/contacts/units')
        .auth(owner502, { type: 'bearer' })
        .send({ ...ana, phone: '1234' }),
      400,
      'VALIDATION_FAILED',
    );
    expectProblem(
      await http()
        .delete('/api/contacts/units/00000000-0000-4000-8000-000000000000')
        .auth(owner502, { type: 'bearer' }),
      404,
      'CONTACT_NOT_FOUND',
    );
    expectProblem(
      await http()
        .delete('/api/contacts/services/00000000-0000-4000-8000-000000000000')
        .auth(owner502, { type: 'bearer' }),
      404,
      'SERVICE_NOT_FOUND',
    );
  });
});
