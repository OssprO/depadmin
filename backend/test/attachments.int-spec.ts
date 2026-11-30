import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { attachmentSchema, monthlyReportSchema, problemDetailsSchema } from '@depadmin/shared';
import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { User } from '../src/modules/identity/domain/index.js';
import { Argon2PasswordHasher } from '../src/modules/identity/infrastructure/argon2-password-hasher.js';
import { PrismaUserRepository } from '../src/modules/identity/infrastructure/prisma-user.repository.js';
import { RateSettings } from '../src/modules/settings/domain/index.js';
import { PrismaRateSettingsRepository } from '../src/modules/settings/infrastructure/prisma-rate-settings.repository.js';
import { LocalDate } from '../src/shared-kernel/index.js';
import { givenAccounts, PASSWORD, tokenFor } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { FixedClock } from './support/clock.js';
import { useTestDatabase } from './support/database.js';

// 3 October 2026: the books start in August; 502 holds October and November.
const ctx = useTestDatabase();
const api = useTestApp({ clock: FixedClock.on('2026-10-03') });
const http = () => request(api.app.getHttpServer());

let admin: string;
let owner502: string;
let accountant: string;

/** A photo as a phone takes it: big, and with where it was taken. */
const phonePhoto = async () =>
  sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#4a7' } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '19/1 25/1 0/1' } })
    .toBuffer();

beforeEach(async () => {
  await new PrismaRateSettingsRepository(ctx.database).save(
    RateSettings.startingOn(LocalDate.of(2026, 8, 1)),
  );
  await givenAccounts(ctx.database, [502]);
  // The accountant reads everything and writes nothing.
  const hash = await new Argon2PasswordHasher().hash(PASSWORD);
  const reader = User.createReader(randomUUID(), 'contador', { unit: null, expiresOn: null }, hash);
  reader.changePassword(hash);
  await new PrismaUserRepository(ctx.database).save(reader);
  [admin, owner502, accountant] = await Promise.all([
    tokenFor(api.app, 'admin'),
    tokenFor(api.app, '502'),
    tokenFor(api.app, 'contador'),
  ]);
  await http()
    .put('/api/reporting-start')
    .auth(admin, { type: 'bearer' })
    .send({ month: '2026-08', openingBalance: 500000 })
    .expect(204);
  await http().post('/api/months/2026-10/open').auth(admin, { type: 'bearer' }).expect(200);
});

const expectProblem = (response: request.Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  expect(problemDetailsSchema.parse(response.body).code).toBe(code);
};

async function expenseOn(date: string, token = owner502): Promise<string> {
  const response = await http()
    .post('/api/movements')
    .auth(token, { type: 'bearer' })
    .send({
      date,
      category: 'OTHER_EXPENSE',
      amount: 8500,
      unit: null,
      description: 'Foco del pasillo',
      week: null,
    })
    .expect(201);
  return z.object({ id: z.uuid() }).parse(response.body).id;
}

const upload = (movementId: string, bytes: Buffer, filename: string, token = owner502) =>
  http()
    .post(`/api/movements/${movementId}/attachments`)
    .auth(token, { type: 'bearer' })
    .attach('file', bytes, { filename, contentType: 'image/jpeg' });

/** The body as bytes (supertest only buffers text and JSON on its own). */
const binary = (res: request.Response, done: (error: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

describe('the files of a row (ADR-0036)', () => {
  it('keeps a photo without its metadata, and serves it to whoever is signed in', async () => {
    const row = await expenseOn('2026-10-02');

    const added = await upload(row, await phonePhoto(), 'Ticket señal.jpeg').expect(201);
    const attachment = attachmentSchema.parse(added.body);
    expect(attachment).toMatchObject({ name: 'Ticket señal.jpg', mediaType: 'image/jpeg' });
    // Kept on disk under its id, outside the database.
    expect(existsSync(join(api.filesDir, attachment.id))).toBe(true);

    const october = monthlyReportSchema.parse(
      (await http().get('/api/months/2026-10').auth(owner502, { type: 'bearer' }).expect(200)).body,
    );
    expect(october.movements.find(({ id }) => id === row)?.attachments).toEqual([attachment]);

    const path = `/api/movements/${row}/attachments/${attachment.id}`;
    await http().get(path).expect(401);
    const download = await http()
      .get(path)
      .auth(accountant, { type: 'bearer' })
      .buffer(true)
      .parse(binary)
      .expect(200);
    expect(download.headers).toMatchObject({
      'content-type': 'image/jpeg',
      'content-length': String(attachment.size),
      'x-content-type-options': 'nosniff',
      'content-security-policy': 'sandbox',
      'cache-control': 'private, max-age=3600',
      'content-disposition': `inline; filename="Ticket senal.jpg"; filename*=UTF-8''Ticket%20se%C3%B1al.jpg`,
    });
    const served = await sharp(download.body as Buffer).metadata();
    expect([served.width, served.height, served.exif]).toEqual([2000, 1000, undefined]);
  });

  it('refuses what is not a photo or a PDF, a file over 10 MB, and a reader', async () => {
    const row = await expenseOn('2026-10-02');

    expectProblem(
      await upload(row, Buffer.from('<html><script>alert(1)</script></html>'), 'foto.jpg'),
      422,
      'FILE_TYPE_UNSUPPORTED',
    );
    const large = Buffer.alloc(10 * 1024 * 1024 + 1);
    large.set([0xff, 0xd8, 0xff]);
    expectProblem(await upload(row, large, 'enorme.jpg'), 413, 'PAYLOAD_TOO_LARGE');
    expectProblem(await upload(row, await phonePhoto(), 'a.jpg', accountant), 403, 'READ_ONLY');
    expectProblem(
      await http()
        .post(`/api/movements/${row}/attachments`)
        .auth(owner502, { type: 'bearer' })
        .field('note', 'sin archivo'),
      400,
      'BAD_REQUEST',
    );
  });

  it('is taken off while the month is open, and frozen once it closes', async () => {
    const august = await expenseOn('2026-08-20', admin);
    const added = attachmentSchema.parse(
      (await upload(august, await phonePhoto(), 'a.jpg', admin).expect(201)).body,
    );
    await http().post('/api/months/2026-08/close').auth(admin, { type: 'bearer' }).expect(204);

    expectProblem(await upload(august, await phonePhoto(), 'b.jpg', admin), 409, 'MONTH_CLOSED');
    expectProblem(
      await http()
        .delete(`/api/movements/${august}/attachments/${added.id}`)
        .auth(admin, { type: 'bearer' }),
      409,
      'MONTH_CLOSED',
    );

    const october = await expenseOn('2026-10-02');
    const ticket = attachmentSchema.parse(
      (await upload(october, await phonePhoto(), 'c.jpg').expect(201)).body,
    );
    const path = `/api/movements/${october}/attachments/${ticket.id}`;
    await http().delete(path).auth(owner502, { type: 'bearer' }).expect(204);
    expectProblem(
      await http().get(path).auth(owner502, { type: 'bearer' }),
      404,
      'ATTACHMENT_NOT_FOUND',
    );
    const logged = await ctx.database.client.auditLog.findMany({
      where: { entityId: ticket.id },
      orderBy: { id: 'asc' },
    });
    expect(logged.map(({ action }) => action)).toEqual(['ATTACHMENT_ADDED', 'ATTACHMENT_REMOVED']);
  });
});
