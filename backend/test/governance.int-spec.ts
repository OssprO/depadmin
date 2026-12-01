import {
  auditLogPageSchema,
  documentVersionSchema,
  governingDocumentSchema,
  problemDetailsSchema,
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

const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-12-01') });
const http = () => request(api.app.getHttpServer());

let admin: string;
let owner401: string;

beforeEach(async () => {
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [401]);
  [admin, owner401] = await Promise.all([tokenFor(api.app, 'admin'), tokenFor(api.app, '401')]);
});

const expectProblem = (response: request.Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  expect(problemDetailsSchema.parse(response.body).code).toBe(code);
};

const agreements = {
  text: '## Cuotas\n- Cada depto paga {{cuota}} al mes.\n- Quien no toma su turno paga {{multa}} por mes.',
  effectiveFrom: '2026-08-01',
  reason: 'Rol de administración 2026-2028',
};

const setInitial = (token: string, body: object = agreements) =>
  http().put('/api/documents/AGREEMENTS/initial').auth(token, { type: 'bearer' }).send(body);

describe('documents API', () => {
  it('is transcribed by the superadmin and read by everyone with its amounts', async () => {
    const empty = governingDocumentSchema.parse(
      (await http().get('/api/documents/AGREEMENTS').auth(owner401, { type: 'bearer' }).expect(200))
        .body,
    );
    expect(empty).toEqual({
      kind: 'AGREEMENTS',
      current: null,
      versions: [],
      canSetInitial: false,
    });

    const saved = governingDocumentSchema.parse((await setInitial(admin).expect(200)).body);
    expect(saved.canSetInitial).toBe(true);

    const read = governingDocumentSchema.parse(
      (await http().get('/api/documents/AGREEMENTS').auth(owner401, { type: 'bearer' }).expect(200))
        .body,
    );
    expect(read.current).toMatchObject({
      number: 1,
      origin: 'INITIAL',
      effectiveFrom: '2026-08-01',
      validUntil: null,
      text: agreements.text,
      parameters: { cuota: 70000, limpieza: 27000, basura: 15000, multa: 50000 },
    });
    expect(read.versions.map((version) => version.number)).toEqual([1]);
    const first = documentVersionSchema.parse(
      (
        await http()
          .get('/api/documents/AGREEMENTS/versions/1')
          .auth(owner401, { type: 'bearer' })
          .expect(200)
      ).body,
    );
    expect(first.text).toBe(agreements.text);

    const log = auditLogPageSchema.parse(
      (
        await http()
          .get('/api/audit-log?entity=governing_document')
          .auth(owner401, { type: 'bearer' })
          .expect(200)
      ).body,
    );
    expect(log.entries[0]).toMatchObject({
      action: 'DOCUMENT_VERSION_ADDED',
      entityId: 'AGREEMENTS',
    });
  });

  it('refuses the transcription to anyone but the superadmin, and a wrong one', async () => {
    expectProblem(await setInitial(owner401), 403, 'SUPERADMIN_ONLY');
    expectProblem(
      await setInitial(admin, { ...agreements, text: 'Se paga {{agua}}.' }),
      400,
      'VALIDATION_FAILED',
    );
    expectProblem(
      await setInitial(admin, { ...agreements, effectiveFrom: '2026-12-02' }),
      422,
      'DOCUMENT_DATE_IN_FUTURE',
    );
    expectProblem(
      await http().get('/api/documents/RECIPES').auth(owner401, { type: 'bearer' }),
      400,
      'VALIDATION_FAILED',
    );
    expectProblem(
      await http().get('/api/documents/AGREEMENTS/versions/2').auth(owner401, { type: 'bearer' }),
      404,
      'DOCUMENT_VERSION_NOT_FOUND',
    );
    await http().get('/api/documents/AGREEMENTS').expect(401);
  });

  it('prints only the version in force', async () => {
    await setInitial(admin).expect(200);
    const response = await http()
      .get('/api/documents/AGREEMENTS/document.pdf')
      .auth(owner401, { type: 'bearer' })
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="ley-de-acuerdos.pdf"',
    );
    expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expectProblem(
      await http()
        .get('/api/documents/HOUSE_RULES/document.pdf')
        .auth(owner401, { type: 'bearer' }),
      404,
      'DOCUMENT_NOT_FOUND',
    );
  });
});
