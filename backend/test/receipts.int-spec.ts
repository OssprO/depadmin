import {
  accountStatementSchema,
  monthlyReportSchema,
  problemDetailsSchema,
  receiptVerificationSchema,
} from '@depadmin/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { RateSettings } from '../src/modules/settings/domain/index.js';
import { PrismaRateSettingsRepository } from '../src/modules/settings/infrastructure/prisma-rate-settings.repository.js';
import { LocalDate } from '../src/shared-kernel/index.js';
import { givenAccounts, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

const ctx = useTestDatabase();
// 17 November 2026: the books start in October, and November is open.
const api = useTestApp({ clock: FixedClock.on('2026-11-17') });
const http = () => request(api.app.getHttpServer());
let admin: string;

beforeEach(async () => {
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [502]);
  admin = await tokenFor(api.app, 'admin');
  await http()
    .put('/api/reporting-start')
    .auth(admin, { type: 'bearer' })
    .send({ month: '2026-10', openingBalance: 500000 })
    .expect(204);
  await http().post('/api/months/2026-11/open').auth(admin, { type: 'bearer' }).expect(200);
});

const folioOf = async (id: string) =>
  (await ctx.database.client.cashMovement.findUniqueOrThrow({ where: { id } })).receiptNumber;
/** Records a row through the API; the response only has its id, the folio is read back. */
const add = async (body: object) => {
  const response = await http()
    .post('/api/movements')
    .auth(admin, { type: 'bearer' })
    .send({ unit: null, description: null, week: null, ...body })
    .expect(201);
  const { id } = z.object({ id: z.uuid() }).parse(response.body);
  return { id, receiptNumber: await folioOf(id) };
};
const pay = (unit: number, amount: number, date = '2026-11-10') =>
  add({ date, category: 'UNIT_PAYMENT', amount, unit });

/** The response body as bytes (supertest only buffers text and JSON on its own). */
const binary = (res: request.Response, done: (error: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

describe('folios', () => {
  it('numbers live payments one after another, and never reuses a removed one', async () => {
    const first = await pay(401, 140000);
    const cleaning = await add({ date: '2026-11-10', category: 'CLEANING', amount: 27000 });
    const second = await pay(302, 70000);
    await http().delete(`/api/movements/${second.id}`).auth(admin, { type: 'bearer' }).expect(204);
    const third = await pay(501, 70000);

    const folios = await Promise.all([first, cleaning, second, third].map((m) => folioOf(m.id)));
    const [one, none, two, three] = folios;
    expect(none).toBeNull();
    expect([two! - one!, three! - two!]).toEqual([1, 1]);
    expect(first.receiptNumber).toBe(one);
  });

  it('leaves the payments before the cut-over (the history) without one', async () => {
    const id = randomUUID();
    await ctx.database.client.cashMovement.create({
      data: {
        id,
        date: new Date('2026-09-15T00:00:00Z'),
        category: 'UNIT_PAYMENT',
        amount: 70000,
        unitNumber: 401,
      },
    });

    expect(await folioOf(id)).toBeNull();
  });
});

describe('receipts, statements and the CSV export', () => {
  it('downloads a payment’s receipt as a PDF named after its folio', async () => {
    const payment = await pay(401, 140000);

    const res = await http()
      .get(`/api/movements/${payment.id}/receipt.pdf`)
      .auth(admin, { type: 'bearer' })
      .buffer(true)
      .parse(binary)
      .expect(200);

    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="recibo-${String(payment.receiptNumber).padStart(4, '0')}.pdf"`,
    );
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  }, 20_000);

  it('has no receipt for an expense, and a statement only as of a closed month', async () => {
    const cleaning = await add({ date: '2026-11-10', category: 'CLEANING', amount: 27000 });
    const missing = await http()
      .get(`/api/movements/${cleaning.id}/receipt.pdf`)
      .auth(admin, { type: 'bearer' });
    expect(missing.status).toBe(404);
    expect(problemDetailsSchema.parse(missing.body).code).toBe('RECEIPT_NOT_FOUND');

    const open = await http()
      .get('/api/accounts/401/statement.pdf')
      .query({ through: '2026-11' })
      .auth(admin, { type: 'bearer' });
    expect(problemDetailsSchema.parse(open.body).code).toBe('MONTH_NOT_CLOSED');

    const today = await http()
      .get('/api/accounts/401/statement.pdf')
      .auth(admin, { type: 'bearer' })
      .buffer(true)
      .parse(binary)
      .expect(200);
    expect(today.headers['content-disposition']).toBe(
      'attachment; filename="estado-de-cuenta-401-2026-11-17.pdf"',
    );
  }, 20_000);

  it('lists the account’s payments with their folios', async () => {
    const payment = await pay(401, 140000);

    const res = await http().get('/api/accounts/401').auth(admin, { type: 'bearer' }).expect(200);

    expect(accountStatementSchema.parse(res.body).payments).toEqual([
      { id: payment.id, date: '2026-11-10', amount: 140000, receiptNumber: payment.receiptNumber },
    ]);
  });

  it('exports a range of months as CSV', async () => {
    await pay(401, 140000);
    await add({
      date: '2026-11-12',
      category: 'OTHER_EXPENSE',
      amount: 52000,
      description: 'Agua, bimestre',
    });

    const res = await http()
      .get('/api/movements.csv')
      .query({ from: '2026-10', to: '2026-11' })
      .auth(admin, { type: 'bearer' })
      .buffer(true)
      .parse(binary)
      .expect(200);

    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    const lines = (res.body as Buffer).toString('utf8').replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Fecha,Tipo,Depto,Descripción,Semana,Ingreso,Egreso,Folio,Forma de pago');
    expect(lines[2]).toBe('2026-11-12,Otro egreso,,"Agua, bimestre",,,520.00,,');

    const reversed = await http()
      .get('/api/movements.csv')
      .query({ from: '2026-11', to: '2026-10' })
      .auth(admin, { type: 'bearer' });
    expect(reversed.status).toBe(400);
  });
});

describe('how a payment was paid (phase 31)', () => {
  const book = async () =>
    z
      .object({
        movements: z.array(z.object({ id: z.uuid(), paymentMethod: z.string().nullable() })),
      })
      .parse(
        (await http().get('/api/months/2026-11').auth(admin, { type: 'bearer' }).expect(200)).body,
      ).movements;

  it('is kept, changed and shown, «sin indicar» when not said, and only on a payment', async () => {
    const transfer = await add({
      date: '2026-11-10',
      category: 'UNIT_PAYMENT',
      amount: 70000,
      unit: 401,
      paymentMethod: 'TRANSFER',
    });
    const unsaid = await pay(402, 70000);

    const rows = await book();
    expect(rows.find((row) => row.id === transfer.id)?.paymentMethod).toBe('TRANSFER');
    expect(rows.find((row) => row.id === unsaid.id)?.paymentMethod).toBeNull();

    await http()
      .put(`/api/movements/${unsaid.id}`)
      .auth(admin, { type: 'bearer' })
      .send({
        date: '2026-11-10',
        category: 'UNIT_PAYMENT',
        amount: 70000,
        unit: 402,
        description: null,
        week: null,
        paymentMethod: 'CASH',
      })
      .expect(204);
    expect((await book()).find((row) => row.id === unsaid.id)?.paymentMethod).toBe('CASH');
    const revised = await ctx.database.client.auditLog.findFirstOrThrow({
      where: { entityId: unsaid.id, action: 'CASH_MOVEMENT_REVISED' },
    });
    expect(revised.changes).toEqual([{ field: 'paymentMethod', before: null, after: 'CASH' }]);

    const refused = await http().post('/api/movements').auth(admin, { type: 'bearer' }).send({
      date: '2026-11-10',
      category: 'CLEANING',
      amount: 27000,
      unit: null,
      description: null,
      week: null,
      paymentMethod: 'CASH',
    });
    expect(refused.status).toBe(400);
    expect(problemDetailsSchema.parse(refused.body).code).toBe('VALIDATION_FAILED');
    // The database refuses it too.
    const cleaning = await add({ date: '2026-11-10', category: 'CLEANING', amount: 27000 });
    await expect(
      ctx.database.client.cashMovement.update({
        where: { id: cleaning.id },
        data: { paymentMethod: 'CASH' },
      }),
    ).rejects.toThrow(/payment_method_only_payments|check/i);
  });
});

describe('issuing and verifying a receipt (phase 32)', () => {
  /** 502 holds November: its administrator. Resolves to the response. */
  const issue = async (id: string, as = '502'): Promise<request.Response> =>
    http()
      .post(`/api/movements/${id}/receipt/issue`)
      .auth(await tokenFor(api.app, as), { type: 'bearer' });
  const verify = (folio: number, code: string) =>
    http().get('/api/receipts/verify').query({ folio, code });
  const stateOf = async (id: string) =>
    monthlyReportSchema
      .parse(
        (await http().get('/api/months/2026-11').auth(admin, { type: 'bearer' }).expect(200)).body,
      )
      .movements.find((row) => row.id === id)?.receiptIssue;

  it('is the shift administrator’s, audited, and then verifies by its QR code', async () => {
    const payment = await pay(401, 70000);
    expect(await stateOf(payment.id)).toBe('NOT_ISSUED');

    const refused = await issue(payment.id, 'admin');
    expect(refused.status).toBe(403);
    expect(problemDetailsSchema.parse(refused.body).code).toBe('SHIFT_ADMIN_ONLY');
    expect((await issue(payment.id)).status).toBe(204);
    const again = await issue(payment.id);
    expect(again.status).toBe(409);
    expect(problemDetailsSchema.parse(again.body).code).toBe('RECEIPT_ALREADY_ISSUED');

    expect(await stateOf(payment.id)).toBe('ISSUED');
    const stored = await ctx.database.client.receiptIssue.findFirstOrThrow({
      where: { movementId: payment.id },
    });
    expect(stored).toMatchObject({ folio: payment.receiptNumber, issuedByUnit: 502 });
    const entry = await ctx.database.client.auditLog.findFirstOrThrow({
      where: { entityId: payment.id, action: 'RECEIPT_ISSUED' },
    });
    expect(entry.changes).toContainEqual({
      field: 'fingerprint',
      before: null,
      after: stored.fingerprint,
    });

    const valid = await verify(payment.receiptNumber!, stored.fingerprint).expect(200);
    expect(receiptVerificationSchema.parse(valid.body)).toEqual({
      status: 'VALID',
      folio: payment.receiptNumber,
      date: '2026-11-10',
      amount: 70000,
      issuedAt: '2026-11-17T18:00:00.000Z',
    });
    // Nothing about the depto or who paid.
    expect(JSON.stringify(valid.body)).not.toMatch(/401|502|unit/);
  }, 20_000);

  it('answers a folio that does not exist as an altered fingerprint', async () => {
    const payment = await pay(401, 70000);
    expect((await issue(payment.id)).status).toBe(204);
    const { fingerprint } = await ctx.database.client.receiptIssue.findFirstOrThrow({
      where: { movementId: payment.id },
    });
    const altered = (fingerprint.startsWith('A') ? 'B' : 'A') + fingerprint.slice(1);

    const answers = await Promise.all([
      verify(payment.receiptNumber!, altered),
      verify(payment.receiptNumber! + 1000, fingerprint),
    ]);

    expect(answers.map((answer): unknown[] => [answer.status, answer.body])).toEqual([
      [200, { status: 'NOT_VALID' }],
      [200, { status: 'NOT_VALID' }],
    ]);
    expect((await verify(1, 'not-a-fingerprint')).status).toBe(400);
  });

  it('limits the verifications an IP makes', async () => {
    const code = 'A'.repeat(43);
    for (let i = 0; i < 10; i++) await verify(1, code).expect(200);

    const limited = await verify(1, code);

    expect(limited.status).toBe(429);
    expect(problemDetailsSchema.parse(limited.body).code).toBe('TOO_MANY_REQUESTS');
  });

  it('keeps the issues as they were: the database refuses changing or deleting one', async () => {
    const payment = await pay(401, 70000);
    expect((await issue(payment.id)).status).toBe(204);
    const { id } = await ctx.database.client.receiptIssue.findFirstOrThrow({
      where: { movementId: payment.id },
    });

    await expect(
      ctx.database.client.receiptIssue.update({
        where: { id },
        data: { fingerprint: 'x'.repeat(43) },
      }),
    ).rejects.toThrow(/append-only/);
    await expect(ctx.database.client.receiptIssue.delete({ where: { id } })).rejects.toThrow(
      /append-only/,
    );
    // Nor takes an issue under another payment's folio.
    await expect(
      ctx.database.client.receiptIssue.create({
        data: {
          id: randomUUID(),
          movementId: payment.id,
          folio: payment.receiptNumber! + 1,
          fingerprint: 'y'.repeat(43),
          issuedAt: new Date(),
          issuedById: (await ctx.database.client.user.findFirstOrThrow()).id,
          issuedByUnit: 502,
        },
      }),
    ).rejects.toThrow(/receipt_issue_folio_matches|folio/);
  });
});
