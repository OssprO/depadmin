import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  ConflictError,
  creationOf,
  ForbiddenError,
  type Instant,
  type LocalDate,
  NotFoundError,
  OUTBOX,
  type Outbox,
  trackChanges,
  UNIT_OF_WORK,
  type UnitNumber,
  type UnitOfWork,
  WriteAccessPolicy,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import { EmailRecipients, OwnersWhoCanSignIn } from '../../identity/application/index.js';
import {
  type DelegationEnder,
  TEMPORARY_DELEGATION_REPOSITORY,
  TemporaryDelegation,
  type TemporaryDelegationRepository,
  type TemporaryDelegationState,
} from '../domain/index.js';
import { TEMPORARY_DELEGATION_AUDIT, TemporaryDelegationAuditAction } from './shift-audit.js';
import { LoadShiftCalendar, type ShiftCalendar } from './shift-calendar.js';
import { answerEmail, requestEmail } from './temporary-delegation-emails.js';

// Temporary delegations (phase 35, ADR-0045): the shift administrator asks another depto's
// owner to cover some days, the owner accepts or rejects, the administrator withdraws a
// request or takes the administration back, the delegate returns it, and the superadmin
// ends one only in a special case. Every step goes to the audit log.

const policy = new WriteAccessPolicy();

type Owner = Extract<Actor, { readonly role: 'OWNER' }>;

export interface RequestTemporaryDelegationCommand {
  readonly delegateUnit: UnitNumber;
  readonly startsOn: LocalDate;
  /** Null for «hasta que la retome». */
  readonly endsOn: LocalDate | null;
}

/** The months from `from`'s to `to`'s, both included. */
const monthsBetween = (from: LocalDate, to: LocalDate): YearMonth[] =>
  from.yearMonth.through(to.yearMonth);

/**
 * The deptos that may cover the administrator from `from` to `to`: any other whose owner
 * can sign in and that is active every month of those days.
 */
function candidatesFor(
  calendar: ShiftCalendar,
  canSignIn: readonly UnitNumber[],
  administrator: UnitNumber,
  from: LocalDate,
  to: LocalDate,
): UnitNumber[] {
  const months = monthsBetween(from, to);
  return canSignIn
    .filter((unit) => !unit.equals(administrator))
    .filter((unit) => months.every((month) => calendar.units.isActive(unit, month)))
    .sort((a, b) => a.value - b.value);
}

/** Only the shift administrator, in their own right: not whoever covers them (question 8). */
function assertAdministers(actor: Actor, today: LocalDate, calendar: ShiftCalendar): Owner {
  policy.assertGoverns({ actor, today, responsibility: calendar }, { countCover: false });
  return actor as Owner;
}

@Injectable()
export class RequestTemporaryDelegation {
  constructor(
    @Inject(TEMPORARY_DELEGATION_REPOSITORY)
    private readonly delegations: TemporaryDelegationRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(OUTBOX) private readonly outbox: Outbox,
    private readonly calendars: LoadShiftCalendar,
    private readonly owners: OwnersWhoCanSignIn,
    private readonly recipients: EmailRecipients,
  ) {}

  async execute(
    actor: Actor,
    command: RequestTemporaryDelegationCommand,
  ): Promise<TemporaryDelegation> {
    const today = this.clock.today();
    const now = this.clock.now();
    const calendar = await this.calendars.execute(today.yearMonth);
    const administrator = assertAdministers(actor, today, calendar);
    const delegation = TemporaryDelegation.request(
      {
        id: randomUUID(),
        period: calendar.assignmentFor(today.yearMonth).period.start,
        administratorUnit: administrator.unit,
        delegateUnit: command.delegateUnit,
        requestedBy: administrator.userId,
        requestedAt: now,
        startsOn: command.startsOn,
        endsOn: command.endsOn,
        lastDay: calendar.lastDayAdministered(administrator.unit, today.yearMonth),
      },
      today,
    );
    const candidates = candidatesFor(
      calendar,
      await this.owners.execute(),
      administrator.unit,
      delegation.startsOn,
      delegation.lastCoveredDay,
    );
    if (!candidates.includes(delegation.delegateUnit)) {
      throw new ConflictError(
        'TEMPORARY_DELEGATE_UNAVAILABLE',
        `Depto ${delegation.delegateUnit} cannot cover: inactive, or its owner cannot sign in`,
      );
    }

    return this.unitOfWork.run(async () => {
      for (const earlier of await this.delegations.ofPeriod(delegation.period)) {
        if (earlier.isOpenAt(now, today)) {
          throw new ConflictError(
            'TEMPORARY_DELEGATION_EXISTS',
            `The period already has delegation ${earlier.id}`,
          );
        }
        // An expired request or a finished delegation frees the period once stored so.
        if (earlier.settle(now, today)) await this.delegations.save(earlier);
      }
      await this.delegations.save(delegation);
      await this.audit.record(
        actor,
        creationOf(
          TEMPORARY_DELEGATION_AUDIT,
          TemporaryDelegationAuditAction.REQUESTED,
          delegation,
        ),
      );
      const audience = { roles: ['OWNER' as const], unit: delegation.delegateUnit };
      for (const recipient of await this.recipients.among('SHIFT_REMINDERS', audience)) {
        await this.outbox.enqueue(requestEmail(delegation, recipient));
      }
      return delegation;
    });
  }
}

/** What answering, withdrawing or ending one does, and who may. */
type Step =
  | { readonly kind: 'ACCEPT' }
  | { readonly kind: 'REJECT' }
  | { readonly kind: 'WITHDRAW' }
  | { readonly kind: 'END' };

const ACTIONS = {
  ACCEPT: TemporaryDelegationAuditAction.ACCEPTED,
  REJECT: TemporaryDelegationAuditAction.REJECTED,
  WITHDRAW: TemporaryDelegationAuditAction.WITHDRAWN,
  END: TemporaryDelegationAuditAction.ENDED,
} as const;

const notYours = (id: string) =>
  new ForbiddenError('TEMPORARY_DELEGATION_NOT_YOURS', `Delegation ${id} is not yours to answer`);

/** Who ends it: its administrator takes it back, its delegate returns it, or the superadmin. */
function enderOf(actor: Actor, delegation: TemporaryDelegation): Exclude<DelegationEnder, 'DATE'> {
  if (actor.role === 'SUPERADMIN') return 'SUPERADMIN';
  if (actor.role === 'OWNER' && actor.unit.equals(delegation.administratorUnit)) {
    return 'ADMINISTRATOR';
  }
  if (actor.role === 'OWNER' && actor.unit.equals(delegation.delegateUnit)) return 'DELEGATE';
  if (actor.role === 'READER') {
    throw new ForbiddenError('READ_ONLY', `User ${actor.userId} can only read`);
  }
  throw notYours(delegation.id);
}

/** Whose step it is: the delegate answers; the administrator withdraws. */
function assertMayTake(actor: Actor, step: Step['kind'], delegation: TemporaryDelegation): void {
  if (step === 'END') return void enderOf(actor, delegation);
  if (actor.role === 'READER') {
    throw new ForbiddenError('READ_ONLY', `User ${actor.userId} can only read`);
  }
  const unit = step === 'WITHDRAW' ? delegation.administratorUnit : delegation.delegateUnit;
  if (actor.role !== 'OWNER' || !actor.unit.equals(unit)) throw notYours(delegation.id);
}

/**
 * Accept, reject, withdraw or end a temporary delegation. The row is locked first, so an
 * answer and a withdrawal at the same time never both win (ADR-0021). Accepting checks
 * again that whoever asked still administers and that the delegate's depto is still
 * active; the delegation then counts from that day on, never back.
 */
@Injectable()
export class AnswerTemporaryDelegation {
  constructor(
    @Inject(TEMPORARY_DELEGATION_REPOSITORY)
    private readonly delegations: TemporaryDelegationRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(OUTBOX) private readonly outbox: Outbox,
    private readonly calendars: LoadShiftCalendar,
    private readonly recipients: EmailRecipients,
  ) {}

  accept(actor: Actor, id: string): Promise<TemporaryDelegation> {
    return this.take(actor, id, { kind: 'ACCEPT' });
  }

  reject(actor: Actor, id: string): Promise<TemporaryDelegation> {
    return this.take(actor, id, { kind: 'REJECT' });
  }

  withdraw(actor: Actor, id: string): Promise<TemporaryDelegation> {
    return this.take(actor, id, { kind: 'WITHDRAW' });
  }

  end(actor: Actor, id: string): Promise<TemporaryDelegation> {
    return this.take(actor, id, { kind: 'END' });
  }

  private async take(actor: Actor, id: string, step: Step): Promise<TemporaryDelegation> {
    const today = this.clock.today();
    const now = this.clock.now();
    const calendar = await this.calendars.execute(today.yearMonth);
    return this.unitOfWork.run(async () => {
      const delegation = await this.delegations.lockById(id);
      if (!delegation) {
        throw new NotFoundError('TEMPORARY_DELEGATION_NOT_FOUND', `No delegation ${id}`);
      }
      assertMayTake(actor, step.kind, delegation);
      const tracked = trackChanges(TEMPORARY_DELEGATION_AUDIT, delegation);
      switch (step.kind) {
        case 'ACCEPT':
          this.assertStillPossible(delegation, calendar, today);
          delegation.accept(now, today);
          break;
        case 'REJECT':
          delegation.reject(now);
          break;
        case 'WITHDRAW':
          delegation.withdraw(now);
          break;
        case 'END':
          delegation.end(enderOf(actor, delegation), now, today);
          break;
      }
      await this.delegations.save(delegation);
      await this.audit.record(actor, tracked.change(ACTIONS[step.kind], delegation));
      if (step.kind === 'ACCEPT' || step.kind === 'REJECT') {
        await this.notifyAdministrator(delegation, today, now);
      }
      return delegation;
    });
  }

  /** Whoever asked still administers, and the delegate's depto is active all its days. */
  private assertStillPossible(
    delegation: TemporaryDelegation,
    calendar: ShiftCalendar,
    today: LocalDate,
  ): void {
    if (!calendar.isResponsible(delegation.administratorUnit, today.yearMonth)) {
      throw new ConflictError(
        'TEMPORARY_DELEGATION_STALE',
        `Depto ${delegation.administratorUnit} no longer administers`,
      );
    }
    const months = monthsBetween(today, delegation.lastCoveredDay);
    if (!months.every((month) => calendar.units.isActive(delegation.delegateUnit, month))) {
      throw new ConflictError(
        'TEMPORARY_DELEGATE_UNAVAILABLE',
        `Depto ${delegation.delegateUnit} is inactive in some of its days`,
      );
    }
  }

  private async notifyAdministrator(
    delegation: TemporaryDelegation,
    today: LocalDate,
    now: Instant,
  ): Promise<void> {
    const audience = { roles: ['OWNER' as const], unit: delegation.administratorUnit };
    for (const recipient of await this.recipients.among('SHIFT_REMINDERS', audience)) {
      await this.outbox.enqueue(answerEmail(delegation, recipient, today, now));
    }
  }
}

/** What the caller can do with the period's open delegation. */
export interface TemporaryDelegationActions {
  readonly accept: boolean;
  readonly reject: boolean;
  readonly withdraw: boolean;
  readonly end: boolean;
}

export interface TemporaryDelegationView {
  readonly today: LocalDate;
  /**
   * The open one of the current period (pending, or accepted and not over), with where it
   * stands and what the caller may do; null when there is none.
   */
  readonly current: {
    readonly delegation: TemporaryDelegation;
    readonly state: TemporaryDelegationState;
    readonly actions: TemporaryDelegationActions;
  } | null;
  /** The caller administers in their own right and may ask now. */
  readonly canRequest: boolean;
  /** The last day a request may reach: the end of the caller's period. */
  readonly lastDay: LocalDate | null;
  /** Who it may be asked to, from today to `lastDay`. */
  readonly candidates: readonly UnitNumber[];
}

/** The current period's temporary delegation, for everyone, and what the caller may do. */
@Injectable()
export class GetTemporaryDelegation {
  constructor(
    @Inject(TEMPORARY_DELEGATION_REPOSITORY)
    private readonly delegations: TemporaryDelegationRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly calendars: LoadShiftCalendar,
    private readonly owners: OwnersWhoCanSignIn,
  ) {}

  async execute(actor: Actor): Promise<TemporaryDelegationView> {
    const today = this.clock.today();
    const now = this.clock.now();
    const calendar = await this.calendars.execute(today.yearMonth);
    const { period, beforeRotation } = calendar.assignmentFor(today.yearMonth);
    const open = beforeRotation
      ? undefined
      : (await this.delegations.ofPeriod(period.start)).find((d) => d.isOpenAt(now, today));
    const administers =
      actor.role === 'OWNER' &&
      policy.governs({ actor, today, responsibility: calendar }, { countCover: false });
    const lastDay = administers ? calendar.lastDayAdministered(actor.unit, today.yearMonth) : null;
    const canRequest = administers && !open;
    return {
      today,
      current: open ? this.withActions(actor, open, now, today) : null,
      canRequest,
      lastDay,
      candidates:
        canRequest && lastDay && actor.role === 'OWNER'
          ? candidatesFor(calendar, await this.owners.execute(), actor.unit, today, lastDay)
          : [],
    };
  }

  private withActions(
    actor: Actor,
    delegation: TemporaryDelegation,
    now: Instant,
    today: LocalDate,
  ): NonNullable<TemporaryDelegationView['current']> {
    const state = delegation.stateAt(now, today);
    const owns = (unit: UnitNumber) => actor.role === 'OWNER' && actor.unit.equals(unit);
    const pending = state === 'PENDING';
    const inForce = state === 'ACTIVE' || state === 'SCHEDULED';
    return {
      delegation,
      state,
      actions: {
        accept: pending && owns(delegation.delegateUnit),
        reject: pending && owns(delegation.delegateUnit),
        withdraw: pending && owns(delegation.administratorUnit),
        end:
          inForce &&
          (actor.role === 'SUPERADMIN' ||
            owns(delegation.administratorUnit) ||
            owns(delegation.delegateUnit)),
      },
    };
  }
}
