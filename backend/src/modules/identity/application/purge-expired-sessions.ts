import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../shared-kernel/index.js';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
  USER_SESSION_REPOSITORY,
  USER_TOKEN_REPOSITORY,
  type UserSessionRepository,
  type UserTokenRepository,
} from '../domain/index.js';

/**
 * Deletes the refresh tokens and the email links that have expired. An expired one is
 * refused anyway, so keeping it only grows the table; the live and recently rotated refresh
 * tokens stay, since reuse detection needs them, and so do the used links that have not
 * expired, so following a confirmation twice still answers that it is confirmed. A session
 * whose tokens are all gone goes too, with its start and device (phase 33).
 */
@Injectable()
export class PurgeExpiredSessions {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly tokens: RefreshTokenRepository,
    @Inject(USER_TOKEN_REPOSITORY) private readonly links: UserTokenRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(USER_SESSION_REPOSITORY) private readonly sessions: UserSessionRepository,
  ) {}

  async execute(): Promise<{ refreshTokens: number; links: number; sessions: number }> {
    const now = this.clock.now();
    const refreshTokens = await this.tokens.deleteExpired(now);
    return {
      refreshTokens,
      links: await this.links.deleteExpired(now),
      sessions: await this.sessions.deleteWithoutTokens(),
    };
  }
}
