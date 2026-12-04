import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditSubject,
  type AuditTrail,
  CLOCK,
  type Clock,
  NotFoundError,
  removalOf,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import {
  ACCESS_TOKEN_SERVICE,
  type AccessTokenService,
  type OpenSession,
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
  UNKNOWN_DEVICE,
  USER_SESSION_REPOSITORY,
  type UserSessionRepository,
  type VerifiedAccess,
} from '../domain/index.js';

export const SessionAuditAction = { CLOSED: 'SESSION_CLOSED' } as const;

/** «Chrome en Android», or as much of it as the user agent said. */
export function deviceLabel({ browser, system }: OpenSession['device']): string {
  if (browser && system) return `${browser} en ${system}`;
  return browser ?? system ?? 'Dispositivo desconocido';
}

/**
 * A session in the audit log: its device and when it started, never an address. The author
 * of the entry is whoever closed it, always its own user (phase 33).
 */
export const SESSION_AUDIT: AuditSubject<OpenSession> = {
  entity: 'session',
  id: (session) => session.id,
  label: (session) => deviceLabel(session.device),
  snapshot: (session) => ({
    browser: session.device.browser,
    system: session.device.system,
    startedAt: session.startedAt && String(session.startedAt),
  }),
};

/** The user's open sessions, the most recently active first, each with its device. */
async function openSessionsOf(
  userId: string,
  tokens: RefreshTokenRepository,
  sessions: UserSessionRepository,
  clock: Clock,
): Promise<OpenSession[]> {
  const heads = await tokens.openHeadsOf(userId, clock.now());
  const known = await sessions.findByIds(heads.map((head) => head.sessionId));
  return heads
    .map((head) => {
      const session = known.find((s) => s.id === head.sessionId);
      return {
        id: head.sessionId,
        startedAt: session?.startedAt ?? null,
        lastActiveAt: head.issuedAt,
        device: session?.device ?? UNKNOWN_DEVICE,
      };
    })
    .sort((a, b) => b.lastActiveAt.epochMillis - a.lastActiveAt.epochMillis);
}

/**
 * Who calls and from which session, if its access token is valid and its session is still
 * open: closing a session (here, by signing out, by a password change or by deactivating the
 * user) shuts it out at once, not when its access token expires (ADR-0047).
 */
@Injectable()
export class VerifyAccess {
  constructor(
    @Inject(ACCESS_TOKEN_SERVICE) private readonly accessTokens: AccessTokenService,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly tokens: RefreshTokenRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(token: string): Promise<VerifiedAccess | null> {
    const access = await this.accessTokens.verify(token);
    if (!access) return null;
    return (await this.tokens.isSessionOpen(access.sessionId, this.clock.now())) ? access : null;
  }
}

/** An open session, as its owner sees it, marked when it is the one asking. */
export interface SessionEntry extends OpenSession {
  readonly current: boolean;
}

/**
 * The caller's own open sessions (phase 33), like WhatsApp's linked devices: each with its
 * browser and system, when it started and its last activity, the caller's own marked. Never
 * anyone else's: not even the superadmin sees other users' sessions.
 */
@Injectable()
export class ListSessions {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly tokens: RefreshTokenRepository,
    @Inject(USER_SESSION_REPOSITORY) private readonly sessions: UserSessionRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, currentSessionId: string): Promise<SessionEntry[]> {
    const open = await openSessionsOf(actor.userId, this.tokens, this.sessions, this.clock);
    return open.map((session) => ({ ...session, current: session.id === currentSessionId }));
  }
}

/**
 * Closes sessions of the caller's: revokes each one's chain of refresh tokens, which also
 * stops its access token at once, and writes each closing to the audit log. A session that
 * is not the caller's, or no longer open, is not found: nobody learns of anyone else's.
 */
@Injectable()
export class CloseSessions {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly tokens: RefreshTokenRepository,
    @Inject(USER_SESSION_REPOSITORY) private readonly sessions: UserSessionRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** One session, maybe the current one (then it is signing out here). */
  async one(actor: Actor, sessionId: string): Promise<void> {
    const open = await openSessionsOf(actor.userId, this.tokens, this.sessions, this.clock);
    const session = open.find((s) => s.id === sessionId);
    if (!session) throw new NotFoundError('SESSION_NOT_FOUND', `No open session ${sessionId}`);
    await this.close(actor, [session]);
  }

  /** Every session of the caller's but the one asking; returns how many it closed. */
  async others(actor: Actor, currentSessionId: string): Promise<number> {
    const open = await openSessionsOf(actor.userId, this.tokens, this.sessions, this.clock);
    const others = open.filter((s) => s.id !== currentSessionId);
    await this.close(actor, others);
    return others.length;
  }

  private async close(actor: Actor, sessions: readonly OpenSession[]): Promise<void> {
    if (sessions.length === 0) return;
    const now = this.clock.now();
    await this.unitOfWork.run(async () => {
      for (const session of sessions) {
        await this.tokens.revokeSession(session.id, now);
        await this.audit.record(
          actor,
          removalOf(SESSION_AUDIT, SessionAuditAction.CLOSED, session),
        );
      }
    });
  }
}
