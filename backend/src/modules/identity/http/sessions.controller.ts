import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  type AccountSession,
  type AccountSessionParams,
  accountSessionParamsSchema,
  type ClosedSessions,
} from '@depadmin/shared';
import { CurrentActor, CurrentSessionId } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import type { Actor } from '../../../shared-kernel/index.js';
import { CloseSessions, ListSessions } from '../application/index.js';

/**
 * The signed-in user's own open sessions, in _Mi cuenta_ (phase 33): list them, close one,
 * or close all the others. Only ever the caller's, the superadmin's included.
 */
@Controller('account/sessions')
export class SessionsController {
  constructor(
    private readonly listSessions: ListSessions,
    private readonly closeSessions: CloseSessions,
  ) {}

  @Get()
  async list(
    @CurrentActor() actor: Actor,
    @CurrentSessionId() sessionId: string,
  ): Promise<AccountSession[]> {
    const sessions = await this.listSessions.execute(actor, sessionId);
    return sessions.map((session) => ({
      id: session.id,
      browser: session.device.browser,
      system: session.device.system,
      startedAt: session.startedAt && String(session.startedAt),
      lastActiveAt: String(session.lastActiveAt),
      current: session.current,
    }));
  }

  @Delete(':id')
  @HttpCode(204)
  async close(
    @CurrentActor() actor: Actor,
    @Param(new ZodValidationPipe(accountSessionParamsSchema)) params: AccountSessionParams,
  ): Promise<void> {
    await this.closeSessions.one(actor, params.id);
  }

  @Post('close-others')
  @HttpCode(200)
  async closeOthers(
    @CurrentActor() actor: Actor,
    @CurrentSessionId() sessionId: string,
  ): Promise<ClosedSessions> {
    return { closed: await this.closeSessions.others(actor, sessionId) };
  }
}
