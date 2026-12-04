import type { Actor } from './actor.js';
import { ForbiddenError, ValidationError } from './domain-error.js';
import { LocalDate } from './local-date.js';
import type { UnitNumber } from './unit-number.js';
import type { YearMonth } from './year-month.js';

type OwnerActor = Extract<Actor, { readonly role: 'OWNER' }>;

/** Calendar days after a shift ends during which the outgoing depto can still act on it. */
export const WRITE_GRACE_DAYS = 5;

/** A responsibility streak longer than this is treated as ending there (a safety bound). */
const MAX_STREAK_MONTHS = 120;

/**
 * Port: whether a depto answers for a month (it holds the shift or receives a delegation of
 * it). The shifts module answers it (`LoadShiftResponsibility`).
 */
export interface ShiftResponsibility {
  isResponsible(unit: UnitNumber, month: YearMonth): boolean;
  /**
   * The depto whose administration `unit` covers on `date` by a temporary delegation
   * (phase 35, ADR-0045), or null. Optional: a responsibility that never says it has none.
   */
  coveredBy?(unit: UnitNumber, date: LocalDate): UnitNumber | null;
}

/**
 * Whether a check counts a temporary delegation: whoever covers may do what the shift
 * administrator does those days, except delegating again and recording the next shift's
 * handover, which may charge another depto a penalty (ADR-0045).
 */
export interface CoverOption {
  readonly countCover?: boolean;
}

/**
 * Port: who answers for the months from `month` on (holders and delegations). The shifts
 * module provides it globally, so a module below it (settings) can ask without importing
 * it. The result also answers the months that follow, to follow a write window.
 */
export interface ShiftRoster {
  responsibilityFor(month: YearMonth): Promise<ShiftResponsibility>;
}

export const SHIFT_ROSTER = Symbol('ShiftRoster');

/** Who is asking to decide for the building, and when. */
export interface GovernRequest {
  readonly actor: Actor;
  readonly today: LocalDate;
  /** Must answer for `today`'s month. */
  readonly responsibility: ShiftResponsibility;
}

export interface MonthAccessRequest {
  readonly actor: Actor;
  readonly month: YearMonth;
  readonly today: LocalDate;
  readonly responsibility: ShiftResponsibility;
}

export type AccessDenial = 'READ_ONLY' | 'NOT_RESPONSIBLE' | 'OUTSIDE_WRITE_WINDOW';

export type AccessDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: AccessDenial };

/** First and last day (both included) on which an owner can act on a month. */
export interface WriteWindow {
  readonly from: LocalDate;
  readonly to: LocalDate;
}

/**
 * Who can write, close and hand over a month:
 * - The superadmin, always, as an auxiliary for special cases (ADR-0031); reopening a
 *   closed month is theirs alone.
 * - A read-only user, never, whatever the shift.
 * - An owner whose depto is responsible for the month, from its first day until
 *   `WRITE_GRACE_DAYS` days after their responsibility ends. While 501 holds August and
 *   September it can still fix August in September; once the shift passes on 1 October it
 *   has until 5 October to square the books, close and hand over. From the 6th, only the
 *   superadmin. The next holder never gets access to earlier months.
 *
 * Whether the month is still open is a separate rule, enforced by the cashbook itself.
 */
export class WriteAccessPolicy {
  constructor(private readonly graceDays: number = WRITE_GRACE_DAYS) {
    if (!Number.isInteger(graceDays) || graceDays < 0) {
      throw new ValidationError('GRACE_DAYS_INVALID', `Invalid grace days ${graceDays}`);
    }
  }

  /** The owner's window for a month, or `null` if their depto is not responsible for it. */
  windowFor(
    unit: UnitNumber,
    month: YearMonth,
    responsibility: ShiftResponsibility,
  ): WriteWindow | null {
    if (!responsibility.isResponsible(unit, month)) return null;
    let lastMonth = month;
    for (let i = 0; i < MAX_STREAK_MONTHS; i++) {
      if (!responsibility.isResponsible(unit, lastMonth.next())) break;
      lastMonth = lastMonth.next();
    }
    return {
      from: LocalDate.firstOf(month),
      to: LocalDate.firstOf(lastMonth.next()).plusDays(this.graceDays - 1),
    };
  }

  /**
   * Whether the actor may act on the month today. An owner covering the shift administrator
   * by a temporary delegation may act on whatever the administrator may that day (ADR-0045),
   * unless `countCover` is false.
   */
  decide(request: MonthAccessRequest, { countCover = true }: CoverOption = {}): AccessDecision {
    const { actor, today } = request;
    if (actor.role === 'SUPERADMIN') return { allowed: true };
    if (actor.role === 'READER') return { allowed: false, reason: 'READ_ONLY' };

    const own = this.decideFor(actor.unit, request);
    if (own.allowed || !countCover) return own;
    const covered = request.responsibility.coveredBy?.(actor.unit, today) ?? null;
    if (covered && this.decideFor(covered, request).allowed) return { allowed: true };
    return own;
  }

  /** Whether the owner of `unit` may act on the month today, by their own responsibility. */
  private decideFor(unit: UnitNumber, request: MonthAccessRequest): AccessDecision {
    const window = this.windowFor(unit, request.month, request.responsibility);
    if (!window) return { allowed: false, reason: 'NOT_RESPONSIBLE' };
    if (request.today.isBefore(window.from) || request.today.isAfter(window.to)) {
      return { allowed: false, reason: 'OUTSIDE_WRITE_WINDOW' };
    }
    return { allowed: true };
  }

  /** Adding, revising or removing rows of the month. */
  assertCanWrite(request: MonthAccessRequest): void {
    this.assertAccess(request, 'write');
  }

  /** The outgoing administrator closes their own months; the superadmin can close any. */
  assertCanClose(request: MonthAccessRequest): void {
    this.assertAccess(request, 'close');
  }

  /**
   * Deciding who takes the shift that starts in `firstMonth` (the next depto, the outgoing
   * one again, or someone else). It belongs to whoever can still act on the month before.
   */
  assertCanHandOver(request: Omit<MonthAccessRequest, 'month'> & { firstMonth: YearMonth }): void {
    const { firstMonth, ...rest } = request;
    // Whoever covers by a temporary delegation does not decide it (ADR-0045).
    this.assertAccess({ ...rest, month: firstMonth.previous() }, 'hand over after', {
      countCover: false,
    });
  }

  /**
   * Issuing the receipt of a payment of the month (phase 32): its shift administrator or
   * their delegate, within their window, as for writing it, but never the superadmin. The
   * issue vouches that the month's administration received the money, so an auxiliary who
   * did not administer it cannot give it.
   */
  mayIssueReceipt(request: MonthAccessRequest): boolean {
    return request.actor.role === 'OWNER' && this.decide(request).allowed;
  }

  assertCanIssueReceipt(
    request: MonthAccessRequest,
  ): asserts request is MonthAccessRequest & { readonly actor: OwnerActor } {
    if (request.actor.role === 'SUPERADMIN') {
      throw new ForbiddenError(
        'SHIFT_ADMIN_ONLY',
        `The superadmin does not issue receipts of ${request.month}`,
      );
    }
    this.assertAccess(request, 'issue the receipts of');
  }

  /**
   * Whether the actor is the shift administrator: the owner of a depto that answers for the
   * current month, by its shift or a delegation (ADR-0031). The building's decisions
   * (rates, and the proposals that go to a vote) are theirs; the superadmin is an auxiliary
   * and does not take them.
   */
  governs(
    { actor, today, responsibility }: GovernRequest,
    { countCover = true }: CoverOption = {},
  ): boolean {
    if (actor.role !== 'OWNER') return false;
    if (responsibility.isResponsible(actor.unit, today.yearMonth)) return true;
    if (!countCover) return false;
    // Covering the administrator for the day governs too (ADR-0045).
    const covered = responsibility.coveredBy?.(actor.unit, today) ?? null;
    return covered !== null && responsibility.isResponsible(covered, today.yearMonth);
  }

  assertGoverns(request: GovernRequest, options: CoverOption = {}): void {
    if (request.actor.role === 'READER') {
      throw new ForbiddenError('READ_ONLY', `User ${request.actor.userId} can only read`);
    }
    if (!this.governs(request, options)) {
      throw new ForbiddenError(
        'SHIFT_ADMIN_ONLY',
        `User ${request.actor.userId} does not hold the shift of ${request.today.yearMonth}`,
      );
    }
  }

  /**
   * The auxiliary's tasks: reopening months, accounts, unit status, setting up the books.
   * Superadmin only.
   */
  assertCanAdminister(actor: Actor): void {
    if (actor.role !== 'SUPERADMIN') {
      throw new ForbiddenError('SUPERADMIN_ONLY', `User ${actor.userId} is not the superadmin`);
    }
  }

  private assertAccess(
    request: MonthAccessRequest,
    action: string,
    options: CoverOption = {},
  ): void {
    const decision = this.decide(request, options);
    if (!decision.allowed) {
      throw new ForbiddenError(
        decision.reason,
        `User ${request.actor.userId} cannot ${action} ${request.month} on ${request.today}`,
      );
    }
  }
}
