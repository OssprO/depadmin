import type { Actor } from '../../../shared-kernel/index.js';

/** Port: one-way password hashing (argon2id in production). */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export const PASSWORD_HASHER = Symbol('PasswordHasher');

/** Port: unguessable secrets, from a cryptographically secure source. */
export interface SecretGenerator {
  /** A new refresh token and the hash under which it is stored. */
  refreshToken(): { token: string; tokenHash: string };
  /** The hash of a refresh token presented by a client, to look it up. */
  hashRefreshToken(token: string): string;
  /** Easy to dictate or copy from a chat, but long enough to resist guessing. */
  temporaryPassword(): string;
  /** The secret of a link sent by email, and the hash under which it is stored. */
  linkToken(): { token: string; tokenHash: string };
  /** The hash of a link's secret presented by a client, to look it up. */
  hashLinkToken(token: string): string;
}

export const SECRET_GENERATOR = Symbol('SecretGenerator');

/** Long enough to cover a burst of requests, short enough that a stolen one soon expires. */
export const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;

export interface AccessToken {
  readonly token: string;
  readonly expiresInSeconds: number;
}

/**
 * Port: short-lived, self-contained access tokens (a signed JWT). Verifying one needs no
 * database round trip, which is why they last minutes and the refresh token weeks.
 */
/** Who a valid access token was issued to, and in which session (phase 33). */
export interface VerifiedAccess {
  readonly actor: Actor;
  readonly sessionId: string;
}

export interface AccessTokenService {
  issue(actor: Actor, sessionId: string): Promise<AccessToken>;
  /**
   * The actor and the session the token was issued to, or null if it is malformed, forged,
   * expired or from before tokens named their session.
   */
  verify(token: string): Promise<VerifiedAccess | null>;
}

export const ACCESS_TOKEN_SERVICE = Symbol('AccessTokenService');
