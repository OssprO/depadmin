import type { AccountEmail, CurrentUser, SessionResponse, UserSummary } from '@depadmin/shared';
import type { LocalDate } from '../../../shared-kernel/index.js';
import type { IssuedSession } from '../application/index.js';
import type { User } from '../domain/index.js';

export function toCurrentUser(user: User, mustAcceptTerms: boolean): CurrentUser {
  return { ...toAccount(user), mustAcceptTerms };
}

function toAccount(user: User): Omit<CurrentUser, 'mustAcceptTerms'> {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    unit: user.unit?.value ?? null,
    mustChangePassword: user.mustChangePassword,
  };
}

/** As the superadmin's list shows it, on `today` (to tell who has expired). */
export function toUserSummary(user: User, today: LocalDate): UserSummary {
  return {
    ...toAccount(user),
    email: user.email,
    pendingEmail: user.pendingEmail,
    hasPassword: user.canSignIn,
    expiresOn: user.expiresOn && String(user.expiresOn),
    disabled: user.disabled,
    expired: user.hasExpiredOn(today),
  };
}

/** The refresh token is left out on purpose: it goes in the cookie. */
export function toSessionResponse(session: IssuedSession): SessionResponse {
  return {
    accessToken: session.accessToken.token,
    expiresInSeconds: session.accessToken.expiresInSeconds,
    user: toCurrentUser(session.user, session.mustAcceptTerms),
  };
}

export function toAccountEmail(user: User): AccountEmail {
  return { email: user.email, pendingEmail: user.pendingEmail, optOuts: user.emailOptOuts };
}
