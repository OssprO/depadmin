import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  CLOCK,
  type Clock,
  type Instant,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';
import {
  EMAIL_SENDER,
  type EmailSender,
  OUTBOX_REPOSITORY,
  type OutboxHealth,
  type OutboxRepository,
} from '../domain/index.js';

/** How far back the failed and expired emails count. */
export const OUTBOX_HEALTH_DAYS = 7;

export interface OutboxStatus extends OutboxHealth {
  /** Whether an email provider is set up; without one, every email waits. */
  readonly delivers: boolean;
  /** From when the failed and expired ones count. */
  readonly since: Instant;
}

/**
 * How the email queue is doing, for the superadmin's home (phase 41): what waits and since
 * when, and what failed or expired in the last week. Counts only: no address or subject.
 */
@Injectable()
export class GetOutboxStatus {
  private readonly policy = new WriteAccessPolicy();

  constructor(
    @Inject(OUTBOX_REPOSITORY) private readonly outbox: OutboxRepository,
    @Inject(EMAIL_SENDER) private readonly sender: EmailSender,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor): Promise<OutboxStatus> {
    this.policy.assertCanAdminister(actor);
    const since = this.clock.now().plusDays(-OUTBOX_HEALTH_DAYS);
    return { ...(await this.outbox.healthSince(since)), delivers: this.sender.configured, since };
  }
}
