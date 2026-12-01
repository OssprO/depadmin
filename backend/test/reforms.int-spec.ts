import {
  auditLogPageSchema,
  governingDocumentSchema,
  pendingVotesSchema,
  problemDetailsSchema,
  reformSchema,
  reformsToApplySchema,
  votingRulesResponseSchema,
} from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

// Reforms by vote (ADR-0038), against Postgres: December 2026 is 401's, so 401 proposes.

const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-12-02') });
const http = () => request(api.app.getHttpServer());

const UNITS = [101, 102, 201, 202, 301, 302, 401, 402, 501, 502];
const tokens = new Map<string, string>();
const token = (who: number | 'admin') => tokens.get(String(who)) ?? '';

beforeEach(async () => {
  await givenAccounts(ctx.database, UNITS);
  tokens.clear();
  for (const who of ['admin', ...UNITS.map(String)]) tokens.set(who, await tokenFor(api.app, who));
  await http()
    .put('/api/documents/HOUSE_RULES/initial')
    .auth(token('admin'), { type: 'bearer' })
    .send({
      text: '## Ruido\n- Sábado y domingo, hasta las 2:00.',
      effectiveFrom: '2023-01-14',
      reason: 'Minuta de la reunión del 14 de enero de 2023',
    })
    .expect(200);
});

const expectProblem = (response: request.Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  expect(problemDetailsSchema.parse(response.body).code).toBe(code);
};

const as = (who: number | 'admin') => ({
  get: (path: string) => http().get(path).auth(token(who), { type: 'bearer' }),
  post: (path: string, body: object = {}) =>
    http().post(path).auth(token(who), { type: 'bearer' }).send(body),
});

/** 401 proposes a reform of the house rules and opens its vote. */
async function opened(title = 'Ruido el fin de semana'): Promise<string> {
  const proposed = reformSchema.parse(
    (
      await as(401)
        .post('/api/documents/HOUSE_RULES/reforms', {
          title,
          reason: 'Se pidió terminar a la 1:00 los sábados.',
          text: `## Ruido\n- ${title}: hasta la 1:00.`,
        })
        .expect(201)
    ).body,
  );
  await as(401).post(`/api/reforms/${proposed.id}/publish`).expect(200);
  return proposed.id;
}

const vote = (unit: number, id: string, inFavor = true) =>
  as(unit).post(`/api/reforms/${id}/votes`, { inFavor });

describe('reforms API', () => {
  it('goes from a private draft to the next version of the document with six votes', async () => {
    const draft = reformSchema.parse(
      (
        await as(401)
          .post('/api/documents/HOUSE_RULES/reforms', {
            title: 'Ruido el fin de semana',
            reason: 'Se pidió terminar a la 1:00 los sábados.',
            text: '## Ruido\n- Sábado y domingo, hasta la 1:00.',
          })
          .expect(201)
      ).body,
    );
    expect(draft).toMatchObject({ status: 'DRAFT', baseVersion: 1, proposerUnit: 401 });
    expect(draft.can).toMatchObject({ edit: true, publish: true });
    expectProblem(await as(501).get(`/api/reforms/${draft.id}`), 404, 'REFORM_NOT_FOUND');

    await as(401).post(`/api/reforms/${draft.id}/publish`).expect(200);
    expect(
      pendingVotesSchema.parse((await as(501).get('/api/reforms/pending').expect(200)).body),
    ).toEqual([
      {
        id: draft.id,
        kind: 'HOUSE_RULES',
        title: 'Ruido el fin de semana',
        closesOn: '2026-12-17',
      },
    ]);
    for (const unit of [101, 102, 201, 202, 301]) await vote(unit, draft.id).expect(200);
    await vote(302, draft.id, false).expect(200);
    const approved = reformSchema.parse((await vote(401, draft.id).expect(200)).body);

    expect(approved).toMatchObject({
      status: 'APPROVED',
      resultingVersion: 2,
      tally: { inFavor: 6, against: 1, pending: 3, inactive: 0 },
    });
    expect(approved.votes.find((row) => row.unit === 302)?.vote?.inFavor).toBe(false);
    const rules = governingDocumentSchema.parse(
      (await as(502).get('/api/documents/HOUSE_RULES').expect(200)).body,
    );
    expect(rules.current).toMatchObject({
      number: 2,
      origin: 'REFORM',
      effectiveFrom: '2026-12-02',
      text: '## Ruido\n- Sábado y domingo, hasta la 1:00.',
    });
    expect(rules.canSetInitial).toBe(false);
    const log = auditLogPageSchema.parse(
      (await as(502).get(`/api/audit-log?entity=reform&entityId=${draft.id}`).expect(200)).body,
    );
    expect(log.entries.map((entry) => entry.action).reverse()).toEqual([
      'REFORM_PUBLISHED',
      ...Array.from({ length: 7 }, () => 'REFORM_VOTE_CAST'),
      'REFORM_APPROVED',
    ]);
  });

  it('refuses what is not the caller’s to do', async () => {
    const draft = (who: number | 'admin') =>
      as(who).post('/api/documents/HOUSE_RULES/reforms', {
        title: 'Otra',
        reason: 'Motivo',
        text: 'Texto',
      });
    expectProblem(await draft('admin'), 403, 'SHIFT_ADMIN_ONLY');
    expectProblem(await draft(501), 403, 'SHIFT_ADMIN_ONLY');
    expectProblem(
      await as(401).post('/api/documents/HOUSE_RULES/reforms', {
        title: 'Otra',
        reason: 'Motivo',
        text: 'Se paga {{agua}}.',
      }),
      400,
      'VALIDATION_FAILED',
    );
    const id = await opened();
    await vote(501, id).expect(200);
    expectProblem(await vote(501, id), 409, 'ALREADY_VOTED');
    expectProblem(
      await as('admin').post(`/api/reforms/${id}/votes`, { inFavor: true }),
      403,
      'OWNERS_VOTE',
    );
    expectProblem(await as(501).post(`/api/reforms/${id}/withdraw`), 403, 'REFORM_NOT_YOURS');
    await http().get(`/api/reforms/${id}`).expect(401);
  });

  it('counts one vote of a depto when two arrive at once', async () => {
    const id = await opened();

    const responses = await Promise.all([vote(501, id), vote(501, id, false)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const reform = reformSchema.parse((await as(502).get(`/api/reforms/${id}`).expect(200)).body);
    expect(reform.tally.inFavor + reform.tally.against).toBe(1);
  });

  it('approves one reform of a document when two reach the majority at once', async () => {
    const first = await opened('Ruido en sábado');
    const second = await opened('Ruido en domingo');
    for (const unit of [101, 102, 201, 202, 301]) {
      await vote(unit, first).expect(200);
      await vote(unit, second).expect(200);
    }

    const responses = await Promise.all([vote(401, first), vote(401, second)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const statuses = await Promise.all(
      [first, second].map(
        async (id) =>
          reformSchema.parse((await as(502).get(`/api/reforms/${id}`).expect(200)).body).status,
      ),
    );
    expect(statuses.sort()).toEqual(['APPROVED', 'OUTDATED']);
    const rules = governingDocumentSchema.parse(
      (await as(502).get('/api/documents/HOUSE_RULES').expect(200)).body,
    );
    expect(rules.versions.map((version) => version.number)).toEqual([2, 1]);
  });

  it('changes the days to vote by vote, applied by the shift administrator for the next reform', async () => {
    const proposed = reformSchema.parse(
      (
        await as(401)
          .post('/api/parameters/reforms', {
            title: 'Votar en 20 días',
            reason: 'Quince días no alcanzan en vacaciones.',
            parameter: 'votingDays',
            value: 20,
            appliesFrom: '2026-12',
          })
          .expect(201)
      ).body,
    );
    expect(proposed).toMatchObject({
      target: 'PARAMETER',
      kind: null,
      text: null,
      currentValue: 15,
    });
    await as(401).post(`/api/reforms/${proposed.id}/publish`).expect(200);
    for (const unit of [101, 102, 201, 202, 301, 302]) await vote(unit, proposed.id).expect(200);
    expect(
      reformsToApplySchema.parse((await as(401).get('/api/reforms/to-apply').expect(200)).body),
    ).toEqual([{ id: proposed.id, title: 'Votar en 20 días', appliesFrom: '2026-12' }]);
    expect(
      reformsToApplySchema.parse((await as(501).get('/api/reforms/to-apply').expect(200)).body),
    ).toEqual([]);

    const applied = reformSchema.parse(
      (await as(401).post(`/api/reforms/${proposed.id}/apply`, { from: '2026-12' }).expect(200))
        .body,
    );

    expect(applied).toMatchObject({ appliedFrom: '2026-12', currentValue: 20 });
    expect(applied.can).toMatchObject({ apply: false, unapply: true });
    const rules = votingRulesResponseSchema.parse(
      (await as(502).get('/api/voting-rules').expect(200)).body,
    );
    expect(rules.map(({ rule, current }) => [rule, current])).toEqual([
      ['votingMajority', 6],
      ['votingDays', 20],
    ]);
    // The next reform is voted for 20 days.
    const next = await opened();
    expect(
      reformSchema.parse((await as(502).get(`/api/reforms/${next}`).expect(200)).body).closesOn,
    ).toBe('2026-12-22');
  });
});
