import { beforeEach, describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, UnitNumber } from '../../../shared-kernel/index.js';
import { RefreshToken } from '../domain/index.js';
import { CloseSessions, deviceLabel, ListSessions, VerifyAccess } from './open-sessions.js';
import { RefreshSession } from './refresh-session.js';
import type { IssuedSession } from './session-issuer.js';
import { SignIn } from './sign-in.js';
import { SignOut } from './sign-out.js';
import {
  fakeAccessTokens,
  fakeHasher,
  givenOwner,
  givenSuperadmin,
  identityFixture,
  immediateUnitOfWork,
} from './testing.js';

const PHONE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const LAPTOP = 'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** The session an access token was issued in (the fake writes it in the token). */
const sessionOf = (issued: IssuedSession) => issued.accessToken.token.split(':')[1]!;

describe('open sessions (phase 33)', () => {
  let fx: ReturnType<typeof identityFixture>;
  let signIn: SignIn;
  let refresh: RefreshSession;
  let list: ListSessions;
  let close: CloseSessions;
  let verify: VerifyAccess;
  let owner: Actor;

  const as501 = (userAgent: string) =>
    signIn.execute({ username: '501', password: 'correct horse' }, userAgent);

  beforeEach(async () => {
    fx = identityFixture();
    signIn = new SignIn(fx.users, fakeHasher, immediateUnitOfWork, fx.clock, fx.sessions);
    refresh = new RefreshSession(
      fx.refreshTokens,
      fx.users,
      fx.secrets,
      immediateUnitOfWork,
      fx.clock,
      fx.sessions,
    );
    list = new ListSessions(fx.refreshTokens, fx.userSessions, fx.clock);
    close = new CloseSessions(fx.refreshTokens, fx.userSessions, fx.unitOfWork, fx.audit, fx.clock);
    verify = new VerifyAccess(fakeAccessTokens, fx.refreshTokens, fx.clock);
    owner = (await givenOwner(fx.users, UnitNumber.of(501), 'correct horse')).actor;
    await givenOwner(fx.users, UnitNumber.of(502), 'other horse');
  });

  it('lists only the caller’s open sessions, the latest active first, its own marked', async () => {
    const phone = await as501(PHONE);
    fx.clock.advanceSeconds(3600);
    const laptop = await as501(LAPTOP);
    await signIn.execute({ username: '502', password: 'other horse' }, IPHONE);
    fx.clock.advanceSeconds(600);
    const renewed = await refresh.execute(phone.refreshToken.token);

    const sessions = await list.execute(owner, sessionOf(laptop));

    expect(sessions.map((s) => [deviceLabel(s.device), s.current])).toEqual([
      ['Chrome en Android', false],
      ['Firefox en Linux', true],
    ]);
    // The phone started first, and was last active at its refresh.
    const [first, second] = sessions;
    expect(first?.id).toBe(sessionOf(renewed));
    expect(first?.lastActiveAt).toEqual(fx.clock.now());
    expect(first?.startedAt).toEqual(fx.clock.now().plusSeconds(-4200));
    expect(second?.lastActiveAt).toEqual(fx.clock.now().plusSeconds(-600));
  });

  it('lists a session from before phase 33 as an unknown device', async () => {
    await fx.refreshTokens.add(
      RefreshToken.issue(
        { id: 'old-token', tokenHash: 'sha:old' },
        { id: 'old-session', userId: owner.userId },
        fx.clock.now(),
      ),
    );

    const [old] = await list.execute(owner, 'another');

    expect(old).toMatchObject({ id: 'old-session', startedAt: null, current: false });
    expect(deviceLabel(old!.device)).toBe('Dispositivo desconocido');
  });

  it('closes one session: it can renew no more and is shut out at once, audited', async () => {
    const phone = await as501(PHONE);
    const laptop = await as501(LAPTOP);
    expect(await verify.execute(phone.accessToken.token)).not.toBeNull();

    await close.one(owner, sessionOf(phone));

    // Its access token, still unexpired, no longer gets in.
    expect(await verify.execute(phone.accessToken.token)).toBeNull();
    await expect(refresh.execute(phone.refreshToken.token)).rejects.toThrow(
      withCode('SESSION_INVALID'),
    );
    expect(await verify.execute(laptop.accessToken.token)).not.toBeNull();
    expect(fx.audit.entries).toEqual([
      {
        actor: owner,
        change: {
          action: 'SESSION_CLOSED',
          entity: 'session',
          entityId: sessionOf(phone),
          entityLabel: 'Chrome en Android',
          changes: [
            { field: 'browser', before: 'Chrome', after: null },
            { field: 'system', before: 'Android', after: null },
            { field: 'startedAt', before: String(fx.clock.now()), after: null },
          ],
        },
      },
    ]);
  });

  it('closes every other session, leaving the one asking', async () => {
    const phone = await as501(PHONE);
    const laptop = await as501(LAPTOP);
    const tablet = await as501(IPHONE);
    const neighbor = await signIn.execute({ username: '502', password: 'other horse' });

    expect(await close.others(owner, sessionOf(laptop))).toBe(2);

    expect((await list.execute(owner, sessionOf(laptop))).map((s) => s.id)).toEqual([
      sessionOf(laptop),
    ]);
    for (const closed of [phone, tablet]) {
      expect(await verify.execute(closed.accessToken.token)).toBeNull();
    }
    expect(await verify.execute(neighbor.accessToken.token)).not.toBeNull();
    expect(fx.audit.actions).toEqual(['SESSION_CLOSED', 'SESSION_CLOSED']);
    expect(await close.others(owner, sessionOf(laptop))).toBe(0);
    expect(fx.audit.entries).toHaveLength(2);
  });

  it('never reaches anyone else’s session, not even for the superadmin', async () => {
    const neighbor = await signIn.execute({ username: '502', password: 'other horse' });
    const superadmin = (await givenSuperadmin(fx.users)).actor;

    for (const actor of [owner, superadmin]) {
      await expect(close.one(actor, sessionOf(neighbor))).rejects.toThrow(
        withCode('SESSION_NOT_FOUND'),
      );
      expect(await list.execute(actor, 'mine')).toEqual([]);
    }
    expect(await verify.execute(neighbor.accessToken.token)).not.toBeNull();
    expect(fx.audit.entries).toEqual([]);
  });

  it('shuts a session out as soon as it signs out or its password changes', async () => {
    const phone = await as501(PHONE);
    const laptop = await as501(LAPTOP);

    await new SignOut(fx.refreshTokens, fx.secrets, fx.clock).execute(phone.refreshToken.token);
    expect(await verify.execute(phone.accessToken.token)).toBeNull();

    await fx.refreshTokens.revokeAllOf(owner.userId, fx.clock.now());
    expect(await verify.execute(laptop.accessToken.token)).toBeNull();
    expect(await verify.execute('not-a-token')).toBeNull();
  });
});
