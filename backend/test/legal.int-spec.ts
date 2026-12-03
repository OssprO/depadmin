import {
  currentUserSchema,
  legalAcceptancesResponseSchema,
  legalDocumentResponseSchema,
  legalVersionSchema,
  problemDetailsSchema,
  sessionResponseSchema,
  termsStatusSchema,
} from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { givenAccounts, PASSWORD, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-12-03') });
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

const publish = async (document: string, text: string, summary = 'Primera versión') =>
  legalVersionSchema.parse(
    (
      await http()
        .post(`/api/legal/documents/${document}/versions`)
        .auth(admin, { type: 'bearer' })
        .send({ text, summary })
        .expect(201)
    ).body,
  );

const publishBoth = async () => {
  await publish('TERMS_OF_USE', '## Uso\n- Solo para el edificio.');
  await publish('PRIVACY_NOTICE', '## Datos\nGuardamos tu nombre de usuario.');
};

const accept = (token: string, versions: { document: string; number: number }[]) =>
  http().post('/api/legal/acceptance').auth(token, { type: 'bearer' }).send({ versions });

const both = [
  { document: 'TERMS_OF_USE', number: 1 },
  { document: 'PRIVACY_NOTICE', number: 1 },
];

describe('legal API', () => {
  it('blocks nothing until the documents are published', async () => {
    await http().get('/api/units').auth(owner401, { type: 'bearer' }).expect(200);
    const me = currentUserSchema.parse(
      (await http().get('/api/auth/me').auth(owner401, { type: 'bearer' }).expect(200)).body,
    );
    expect(me.mustAcceptTerms).toBe(false);
  });

  it('publishes them for anyone to read, without a session', async () => {
    const empty = legalDocumentResponseSchema.parse(
      (await http().get('/api/legal/documents/PRIVACY_NOTICE').expect(200)).body,
    );
    expect(empty).toEqual({ document: 'PRIVACY_NOTICE', current: null, versions: [] });

    await publishBoth();
    await publish('PRIVACY_NOTICE', '## Datos\nGuardamos tu usuario y tu correo.', 'El correo');

    const privacy = legalDocumentResponseSchema.parse(
      (await http().get('/api/legal/documents/PRIVACY_NOTICE').expect(200)).body,
    );
    expect(privacy.current).toMatchObject({ number: 2, summary: 'El correo' });
    expect(privacy.versions.map((version) => version.number)).toEqual([2, 1]);
    const first = legalVersionSchema.parse(
      (await http().get('/api/legal/documents/PRIVACY_NOTICE/versions/1').expect(200)).body,
    );
    expect(first.text).toBe('## Datos\nGuardamos tu nombre de usuario.');
    expectProblem(
      await http().get('/api/legal/documents/TERMS_OF_USE/versions/9'),
      404,
      'LEGAL_VERSION_NOT_FOUND',
    );
    expectProblem(await http().get('/api/legal/documents/RULES'), 400, 'VALIDATION_FAILED');
  });

  it('lets only the superadmin publish, and never the same text twice', async () => {
    expectProblem(
      await http()
        .post('/api/legal/documents/TERMS_OF_USE/versions')
        .auth(owner401, { type: 'bearer' })
        .send({ text: 'Texto', summary: 'Primera' }),
      403,
      'SUPERADMIN_ONLY',
    );
    await publish('TERMS_OF_USE', 'Texto');
    expectProblem(
      await http()
        .post('/api/legal/documents/TERMS_OF_USE/versions')
        .auth(admin, { type: 'bearer' })
        .send({ text: ' Texto ', summary: 'Otra' }),
      409,
      'LEGAL_TEXT_UNCHANGED',
    );
    expectProblem(
      await http()
        .post('/api/legal/documents/TERMS_OF_USE/versions')
        .auth(admin, { type: 'bearer' })
        .send({ text: 'Cuota de {{cuota}}', summary: 'Otra' }),
      400,
      'VALIDATION_FAILED',
    );
  });

  it('blocks the API to whoever has not accepted, but for the session and the documents', async () => {
    await publishBoth();

    // Told at sign-in, at refresh and by /me.
    const login = sessionResponseSchema.parse(
      (
        await http()
          .post('/api/auth/login')
          .send({ username: '401', password: PASSWORD })
          .expect(200)
      ).body,
    );
    expect(login.user.mustAcceptTerms).toBe(true);
    const me = currentUserSchema.parse(
      (await http().get('/api/auth/me').auth(owner401, { type: 'bearer' }).expect(200)).body,
    );
    expect(me.mustAcceptTerms).toBe(true);

    expectProblem(
      await http().get('/api/units').auth(owner401, { type: 'bearer' }),
      403,
      'TERMS_NOT_ACCEPTED',
    );
    expectProblem(
      await http().get('/api/notices').auth(owner401, { type: 'bearer' }),
      403,
      'TERMS_NOT_ACCEPTED',
    );
    // The superadmin publishes them and is never asked.
    await http().get('/api/units').auth(admin, { type: 'bearer' }).expect(200);
    expectProblem(await accept(admin, both), 409, 'LEGAL_ACCEPTANCE_NOT_NEEDED');

    const status = termsStatusSchema.parse(
      (await http().get('/api/legal/acceptance').auth(owner401, { type: 'bearer' }).expect(200))
        .body,
    );
    expect(status.pending.map(({ current, accepted }) => [current.document, accepted])).toEqual([
      ['TERMS_OF_USE', null],
      ['PRIVACY_NOTICE', null],
    ]);

    await accept(owner401, both).expect(204);
    await http().get('/api/units').auth(owner401, { type: 'bearer' }).expect(200);
    const after = termsStatusSchema.parse(
      (await http().get('/api/legal/acceptance').auth(owner401, { type: 'bearer' }).expect(200))
        .body,
    );
    expect(after.pending).toEqual([]);
  });

  it('asks again for a new version, showing the one accepted before', async () => {
    await publishBoth();
    await accept(owner401, both).expect(204);
    await publish('PRIVACY_NOTICE', '## Datos\nGuardamos tu usuario y tu correo.', 'El correo');

    expectProblem(
      await http().get('/api/units').auth(owner401, { type: 'bearer' }),
      403,
      'TERMS_NOT_ACCEPTED',
    );
    const status = termsStatusSchema.parse(
      (await http().get('/api/legal/acceptance').auth(owner401, { type: 'bearer' }).expect(200))
        .body,
    );
    expect(status.pending).toHaveLength(1);
    expect(status.pending[0]?.current.number).toBe(2);
    expect(status.pending[0]?.accepted?.number).toBe(1);

    // The version read is no longer the one in force.
    expectProblem(
      await accept(owner401, [{ document: 'PRIVACY_NOTICE', number: 1 }]),
      409,
      'LEGAL_VERSION_OUTDATED',
    );
    await accept(owner401, [{ document: 'PRIVACY_NOTICE', number: 2 }]).expect(204);
    await http().get('/api/units').auth(owner401, { type: 'bearer' }).expect(200);
  });

  it('keeps each acceptance, shows them to the superadmin and writes them in the audit log', async () => {
    await publishBoth();
    await accept(owner401, both).expect(204);
    // Twice by mistake (two taps) is recorded once.
    await accept(owner401, both).expect(204);

    expectProblem(
      await http().get('/api/legal/acceptances').auth(owner401, { type: 'bearer' }),
      403,
      'SUPERADMIN_ONLY',
    );
    const list = legalAcceptancesResponseSchema.parse(
      (await http().get('/api/legal/acceptances').auth(admin, { type: 'bearer' }).expect(200)).body,
    );
    expect(list.current).toEqual({ TERMS_OF_USE: 1, PRIVACY_NOTICE: 1 });
    expect(list.accounts).toEqual([
      expect.objectContaining({
        username: '401',
        role: 'OWNER',
        unit: 401,
        accepted: {
          TERMS_OF_USE: { number: 1, acceptedAt: '2026-12-03T18:00:00.000Z' },
          PRIVACY_NOTICE: { number: 1, acceptedAt: '2026-12-03T18:00:00.000Z' },
        },
      }),
    ]);

    const owner = list.accounts[0]?.userId ?? '';
    const audit = await ctx.database.client.auditLog.findMany({
      where: { OR: [{ entityId: owner }, { entity: 'legal_document' }] },
      orderBy: { occurredAt: 'asc' },
    });
    expect(audit.map((entry) => [entry.action, entry.entityLabel])).toEqual(
      expect.arrayContaining([
        ['LEGAL_VERSION_ACCEPTED', 'TERMS_OF_USE'],
        ['LEGAL_VERSION_ACCEPTED', 'PRIVACY_NOTICE'],
      ]),
    );
    expect(audit.filter((entry) => entry.action === 'LEGAL_VERSION_ACCEPTED')).toHaveLength(2);
  });

  it('keeps versions and acceptances as they were: the database refuses changes', async () => {
    await publishBoth();
    await accept(owner401, both).expect(204);
    await expect(
      ctx.database.client.legalDocumentVersion.updateMany({ data: { text: 'Otro' } }),
    ).rejects.toThrow(/append-only/);
    await expect(ctx.database.client.legalAcceptance.deleteMany()).rejects.toThrow(/append-only/);
  });
});
