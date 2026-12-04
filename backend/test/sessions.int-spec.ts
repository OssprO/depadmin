import { accountSessionsSchema, sessionResponseSchema } from '@depadmin/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { PurgeExpiredSessions } from '../src/modules/identity/application/index.js';
import { givenAccounts, PASSWORD } from './support/accounts.js';
import { useTestApp } from './support/app.js';
import { useTestDatabase } from './support/database.js';

// Phase 33: each user sees and closes their own open sessions, in _Mi cuenta_.

const PHONE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const LAPTOP = 'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';

const ctx = useTestDatabase();
const api = useTestApp();
const http = () => request(api.app.getHttpServer());

/** Signs in from a device: its access token and its refresh cookie. */
async function signIn(username: string, userAgent: string) {
  const response = await http()
    .post('/api/auth/login')
    .set('User-Agent', userAgent)
    .send({ username, password: PASSWORD })
    .expect(200);
  const cookie = response.get('Set-Cookie')!.find((c) => c.startsWith('depadmin_refresh'))!;
  return {
    token: sessionResponseSchema.parse(response.body).accessToken,
    cookie: cookie.split(';')[0]!,
  };
}

const sessionsOf = async (token: string) =>
  accountSessionsSchema.parse(
    (await http().get('/api/account/sessions').auth(token, { type: 'bearer' }).expect(200)).body,
  );

beforeEach(() => givenAccounts(ctx.database, [501, 502]));

describe('open sessions (phase 33)', () => {
  it('lists the caller’s sessions with their device, never an address', async () => {
    await signIn('501', PHONE);
    const laptop = await signIn('501', LAPTOP);
    await signIn('502', PHONE);

    const sessions = await sessionsOf(laptop.token);

    expect(sessions.map(({ browser, system, current }) => ({ browser, system, current }))).toEqual([
      { browser: 'Firefox', system: 'Linux', current: true },
      { browser: 'Chrome', system: 'Android', current: false },
    ]);
    expect(JSON.stringify(sessions)).not.toMatch(/127\.0\.0\.1|::1|Mozilla/);
    const row = await ctx.database.client.userSession.findFirstOrThrow({
      where: { id: sessions[0]!.id },
    });
    expect(row).toMatchObject({ browser: 'Firefox', system: 'Linux' });
  });

  it('closes a session at once: its access token and its refresh are refused, audited', async () => {
    const phone = await signIn('501', PHONE);
    const laptop = await signIn('501', LAPTOP);
    const [, other] = await sessionsOf(laptop.token);

    await http()
      .delete(`/api/account/sessions/${other!.id}`)
      .auth(laptop.token, { type: 'bearer' })
      .expect(204);

    await http().get('/api/auth/me').auth(phone.token, { type: 'bearer' }).expect(401);
    await http().post('/api/auth/refresh').set('Cookie', phone.cookie).expect(401);
    await http().get('/api/auth/me').auth(laptop.token, { type: 'bearer' }).expect(200);
    const entries = await ctx.database.client.auditLog.findMany({
      where: { entityId: other!.id },
    });
    expect(entries.map((e) => [e.action, e.entityLabel])).toEqual([
      ['SESSION_CLOSED', 'Chrome en Android'],
    ]);
  });

  it('closes every other session, and nobody else’s, not even for the superadmin', async () => {
    const phone = await signIn('501', PHONE);
    const laptop = await signIn('501', LAPTOP);
    const neighbor = await signIn('502', PHONE);
    const admin = await signIn('admin', LAPTOP);
    const [theirs] = await sessionsOf(neighbor.token);

    await http()
      .delete(`/api/account/sessions/${theirs!.id}`)
      .auth(admin.token, { type: 'bearer' })
      .expect(404);
    const response = await http()
      .post('/api/account/sessions/close-others')
      .auth(laptop.token, { type: 'bearer' })
      .expect(200);

    expect(response.body).toEqual({ closed: 1 });
    await http().get('/api/auth/me').auth(phone.token, { type: 'bearer' }).expect(401);
    for (const open of [laptop, neighbor, admin]) {
      await http().get('/api/auth/me').auth(open.token, { type: 'bearer' }).expect(200);
    }
    expect((await sessionsOf(laptop.token)).map((s) => s.current)).toEqual([true]);
  });

  it('shuts out a signed-out session at once, and purges the sessions whose tokens are gone', async () => {
    const phone = await signIn('501', PHONE);
    await http().post('/api/auth/logout').set('Cookie', phone.cookie).expect(204);
    await http().get('/api/auth/me').auth(phone.token, { type: 'bearer' }).expect(401);

    await ctx.database.client.refreshToken.deleteMany({});
    const purged = await api.app.get(PurgeExpiredSessions).execute();
    expect(purged.sessions).toBe(1);
    expect(await ctx.database.client.userSession.count()).toBe(0);
  });
});
