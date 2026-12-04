import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  type Instant,
  TERMS_GATE,
  type TermsGate,
} from '../../../shared-kernel/index.js';
import {
  ACCESS_TOKEN_SERVICE,
  type AccessToken,
  type AccessTokenService,
  REFRESH_TOKEN_REPOSITORY,
  RefreshToken,
  type RefreshTokenRepository,
  SECRET_GENERATOR,
  type SecretGenerator,
  type User,
  describeDevice,
  USER_SESSION_REPOSITORY,
  type UserSessionRepository,
} from '../domain/index.js';

/** What a client gets when a session starts or continues. */
export interface IssuedSession {
  readonly user: User;
  readonly accessToken: AccessToken;
  /** It has yet to accept the terms of use or the privacy notice (ADR-0042). */
  readonly mustAcceptTerms: boolean;
  /** Goes only into an httpOnly cookie; never into a response body. */
  readonly refreshToken: { readonly token: string; readonly expiresAt: Instant };
}

/** Issues the token pair for the sign-in, refresh and password-change use cases. */
@Injectable()
export class SessionIssuer {
  constructor(
    @Inject(ACCESS_TOKEN_SERVICE) private readonly accessTokens: AccessTokenService,
    @Inject(SECRET_GENERATOR) private readonly secrets: SecretGenerator,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(TERMS_GATE) private readonly terms: TermsGate,
    @Inject(USER_SESSION_REPOSITORY) private readonly userSessions: UserSessionRepository,
  ) {}

  /**
   * A new session (a new device, or the same one after a password change), with when it
   * started and the browser and system its user agent names (phase 33). Run it inside the
   * caller's unit of work.
   */
  async start(user: User, userAgent?: string): Promise<IssuedSession> {
    const { token, tokenHash } = this.secrets.refreshToken();
    const now = this.clock.now();
    const sessionId = randomUUID();
    const refreshToken = RefreshToken.issue(
      { id: randomUUID(), tokenHash },
      { id: sessionId, userId: user.id },
      now,
    );
    await this.userSessions.add({
      id: sessionId,
      userId: user.id,
      startedAt: now,
      device: describeDevice(userAgent),
    });
    await this.refreshTokens.add(refreshToken);
    return this.issue(user, token, refreshToken);
  }

  /** A fresh secret for the next link of a session's chain. */
  nextToken(): { token: string; next: { id: string; tokenHash: string } } {
    const { token, tokenHash } = this.secrets.refreshToken();
    return { token, next: { id: randomUUID(), tokenHash } };
  }

  async issue(user: User, token: string, refreshToken: RefreshToken): Promise<IssuedSession> {
    return {
      user,
      accessToken: await this.accessTokens.issue(user.actor, refreshToken.sessionId),
      mustAcceptTerms: await this.terms.mustAccept(user.actor),
      refreshToken: { token, expiresAt: refreshToken.expiresAt },
    };
  }
}
