import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { Actor } from '../../shared-kernel/index.js';

// Every route requires a valid access token unless it opts out with @Public(). The guard
// that enforces it lives in the identity module; these markers are shared by all modules.

export const IS_PUBLIC = 'depadmin:isPublic';
export const BEFORE_TERMS = 'depadmin:beforeTerms';

/** The route works without signing in (health, login, refresh, logout). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * The route works with a session whose account has yet to accept the terms of use or the
 * privacy notice (ADR-0042): who it is, changing a temporary password, and reading and
 * accepting them. Every other route answers it 403 `TERMS_NOT_ACCEPTED`.
 */
export const BeforeTerms = () => SetMetadata(BEFORE_TERMS, true);

export type AuthenticatedRequest = Request & { actor?: Actor; sessionId?: string };

/** The signed-in user, as set by the access-token guard. */
export const CurrentActor = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { actor } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!actor) throw new Error('@CurrentActor() used on a route without authentication');
  return actor;
});

/** The session the signed-in user calls from (phase 33), as set by the access-token guard. */
export const CurrentSessionId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const { sessionId } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!sessionId) throw new Error('@CurrentSessionId() used on a route without authentication');
    return sessionId;
  },
);
