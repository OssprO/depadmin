import type { UserSession } from './user-session.js';

/** Where a session's start and device are kept (`user_session`, phase 33). */
export interface UserSessionRepository {
  add(session: UserSession): Promise<void>;
  findByIds(ids: readonly string[]): Promise<UserSession[]>;
  /** Deletes the sessions whose refresh tokens are all gone (purged); returns how many. */
  deleteWithoutTokens(): Promise<number>;
}

export const USER_SESSION_REPOSITORY = Symbol('UserSessionRepository');
