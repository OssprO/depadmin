import { Injectable } from '@nestjs/common';
import { fromDbInstant, toDbInstant } from '../../../platform/prisma/db-values.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import type { UserSession, UserSessionRepository } from '../domain/index.js';

/**
 * `user_session`: a session's start and device. Its tokens point to it by `session_id`
 * without a foreign key, so an older release rolled back to (ADR-0029) still signs people in
 * without writing it; such a session lists as an unknown device.
 */
@Injectable()
export class PrismaUserSessionRepository implements UserSessionRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async add(session: UserSession): Promise<void> {
    await this.database.db.userSession.create({
      data: {
        id: session.id,
        userId: session.userId,
        startedAt: toDbInstant(session.startedAt),
        browser: session.device.browser,
        system: session.device.system,
      },
    });
  }

  async findByIds(ids: readonly string[]): Promise<UserSession[]> {
    const rows = await this.database.db.userSession.findMany({ where: { id: { in: [...ids] } } });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      startedAt: fromDbInstant(row.startedAt),
      device: { browser: row.browser, system: row.system },
    }));
  }

  deleteWithoutTokens(): Promise<number> {
    return this.database.db.$executeRaw`
      DELETE FROM user_session s
      WHERE NOT EXISTS (SELECT 1 FROM refresh_token t WHERE t.session_id = s.id)`;
  }
}
