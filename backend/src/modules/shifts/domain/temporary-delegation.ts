import {
  ConflictError,
  type Instant,
  type LocalDate,
  type UnitNumber,
  ValidationError,
  type YearMonth,
} from '../../../shared-kernel/index.js';

/** How long a request waits for an answer before it expires (question 11). */
export const RESPONSE_HOURS = 48;

/**
 * Where a temporary delegation stands, as stored. A pending one past its 48 hours, and an
 * accepted one past its last day, are expired and finished by the date alone; they are
 * stored so only when something else needs the period free (`settle`).
 */
export type TemporaryDelegationStatus =
  'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED' | 'ENDED';

/** Who ended an accepted delegation: by date, or before it by one of them. */
export type DelegationEnder = 'DATE' | 'ADMINISTRATOR' | 'DELEGATE' | 'SUPERADMIN';

/**
 * Where it stands today, for the screens: waiting for an answer, accepted and still to
 * start, in force, or over one way or another.
 */
export type TemporaryDelegationState =
  'PENDING' | 'SCHEDULED' | 'ACTIVE' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED' | 'ENDED';

export interface TemporaryDelegationProps {
  readonly id: string;
  /** The first month of the shift period it belongs to: one open request per period. */
  readonly period: YearMonth;
  /** The shift administrator who asks, and the depto that covers. */
  readonly administratorUnit: UnitNumber;
  readonly delegateUnit: UnitNumber;
  readonly requestedBy: string;
  readonly requestedAt: Instant;
  readonly startsOn: LocalDate;
  /** Null for «hasta que la retome»: then it runs to `lastDay`. */
  readonly endsOn: LocalDate | null;
  /** The last day of the administrator's period: it never goes past it (question 9). */
  readonly lastDay: LocalDate;
  readonly status?: TemporaryDelegationStatus;
  readonly respondedAt?: Instant | null;
  /** The day it was accepted: it never counts before it. */
  readonly acceptedOn?: LocalDate | null;
  readonly endedAt?: Instant | null;
  readonly endedBy?: DelegationEnder | null;
}

/**
 * A temporary delegation (phase 35, ADR-0045): for an emergency, the shift administrator
 * asks another depto's owner to administer the building for some days, and the owner
 * accepts. It does not change whose shift it is, charges no penalty and never reaches back:
 * it counts from the later of its first day and the day it was accepted, to its last day
 * (or the period's), unless someone ends it first.
 */
export class TemporaryDelegation {
  private constructor(
    readonly id: string,
    readonly period: YearMonth,
    readonly administratorUnit: UnitNumber,
    readonly delegateUnit: UnitNumber,
    readonly requestedBy: string,
    readonly requestedAt: Instant,
    readonly startsOn: LocalDate,
    readonly endsOn: LocalDate | null,
    readonly lastDay: LocalDate,
    private stored: TemporaryDelegationStatus,
    private responded: Instant | null,
    private accepted: LocalDate | null,
    private ended: Instant | null,
    private ender: DelegationEnder | null,
  ) {}

  /** A new request, checked against today: from today on, within the period. */
  static request(props: TemporaryDelegationProps, today: LocalDate): TemporaryDelegation {
    const { administratorUnit, delegateUnit, startsOn, endsOn, lastDay } = props;
    if (administratorUnit.equals(delegateUnit)) {
      throw new ValidationError('TEMPORARY_DELEGATION_INVALID', 'A depto cannot cover itself');
    }
    if (startsOn.isBefore(today)) {
      throw new ValidationError(
        'TEMPORARY_DELEGATION_INVALID',
        `It starts on ${startsOn}, before today (${today})`,
      );
    }
    if (endsOn && endsOn.isBefore(startsOn)) {
      throw new ValidationError(
        'TEMPORARY_DELEGATION_INVALID',
        `It ends on ${endsOn}, before it starts (${startsOn})`,
      );
    }
    if ((endsOn ?? startsOn).isAfter(lastDay)) {
      throw new ValidationError(
        'TEMPORARY_DELEGATION_PAST_PERIOD',
        `It goes past ${lastDay}, the last day of the period`,
      );
    }
    return TemporaryDelegation.restore({ ...props, status: 'PENDING' });
  }

  static restore(props: TemporaryDelegationProps): TemporaryDelegation {
    return new TemporaryDelegation(
      props.id,
      props.period,
      props.administratorUnit,
      props.delegateUnit,
      props.requestedBy,
      props.requestedAt,
      props.startsOn,
      props.endsOn,
      props.lastDay,
      props.status ?? 'PENDING',
      props.respondedAt ?? null,
      props.acceptedOn ?? null,
      props.endedAt ?? null,
      props.endedBy ?? null,
    );
  }

  get status(): TemporaryDelegationStatus {
    return this.stored;
  }

  get respondedAt(): Instant | null {
    return this.responded;
  }

  get acceptedOn(): LocalDate | null {
    return this.accepted;
  }

  get endedAt(): Instant | null {
    return this.ended;
  }

  get endedBy(): DelegationEnder | null {
    return this.ender;
  }

  /** Until when an answer is awaited. */
  get expiresAt(): Instant {
    return this.requestedAt.plusSeconds(RESPONSE_HOURS * 3600);
  }

  /** Its last day: the one chosen, or the period's for «hasta que la retome». */
  get lastCoveredDay(): LocalDate {
    return this.endsOn ?? this.lastDay;
  }

  /** The first day it counts, once accepted: never before the day it was accepted. */
  get firstCoveredDay(): LocalDate | null {
    if (!this.accepted) return null;
    return this.accepted.isAfter(this.startsOn) ? this.accepted : this.startsOn;
  }

  stateAt(now: Instant, today: LocalDate): TemporaryDelegationState {
    switch (this.stored) {
      case 'PENDING':
        return now.isBefore(this.expiresAt) ? 'PENDING' : 'EXPIRED';
      case 'ACCEPTED':
        if (today.isAfter(this.lastCoveredDay)) return 'ENDED';
        return today.isBefore(this.firstCoveredDay!) ? 'SCHEDULED' : 'ACTIVE';
      default:
        return this.stored;
    }
  }

  /** Waiting for an answer, or accepted and not over: it holds the period. */
  isOpenAt(now: Instant, today: LocalDate): boolean {
    return ['PENDING', 'SCHEDULED', 'ACTIVE'].includes(this.stateAt(now, today));
  }

  /** Whether the delegate administers on `date`, as far as the delegation goes. */
  coversOn(date: LocalDate): boolean {
    if (this.stored !== 'ACCEPTED') return false;
    return !date.isBefore(this.firstCoveredDay!) && !date.isAfter(this.lastCoveredDay);
  }

  accept(now: Instant, today: LocalDate): void {
    this.assertPending(now);
    if (today.isAfter(this.lastCoveredDay)) {
      throw new ConflictError(
        'TEMPORARY_DELEGATION_OVER',
        `Delegation ${this.id} ended on ${this.lastCoveredDay}`,
      );
    }
    this.stored = 'ACCEPTED';
    this.responded = now;
    this.accepted = today;
  }

  reject(now: Instant): void {
    this.assertPending(now);
    this.stored = 'REJECTED';
    this.responded = now;
  }

  withdraw(now: Instant): void {
    this.assertPending(now);
    this.stored = 'WITHDRAWN';
    this.responded = now;
  }

  /** Taken back by the administrator, returned by the delegate, or ended by the superadmin. */
  end(by: Exclude<DelegationEnder, 'DATE'>, now: Instant, today: LocalDate): void {
    const state = this.stateAt(now, today);
    if (state !== 'ACTIVE' && state !== 'SCHEDULED') {
      throw new ConflictError(
        'TEMPORARY_DELEGATION_NOT_IN_FORCE',
        `Delegation ${this.id} is ${state.toLowerCase()}`,
      );
    }
    this.stored = 'ENDED';
    this.ended = now;
    this.ender = by;
  }

  /**
   * Stores what the date already decided (an expired request, a finished delegation), so
   * the period is free for a new one. Returns whether anything changed.
   */
  settle(now: Instant, today: LocalDate): boolean {
    const state = this.stateAt(now, today);
    if (this.stored === 'PENDING' && state === 'EXPIRED') {
      this.stored = 'EXPIRED';
      return true;
    }
    if (this.stored === 'ACCEPTED' && state === 'ENDED') {
      this.stored = 'ENDED';
      this.ender = 'DATE';
      return true;
    }
    return false;
  }

  private assertPending(now: Instant): void {
    if (this.stored !== 'PENDING') {
      throw new ConflictError(
        'TEMPORARY_DELEGATION_ANSWERED',
        `Delegation ${this.id} is ${this.stored.toLowerCase()}`,
      );
    }
    if (!now.isBefore(this.expiresAt)) {
      throw new ConflictError(
        'TEMPORARY_DELEGATION_EXPIRED',
        `Delegation ${this.id} expired at ${String(this.expiresAt)}`,
      );
    }
  }
}

export interface TemporaryDelegationRepository {
  /** Locks the row until the unit of work ends: an answer and a withdrawal never both win. */
  lockById(id: string): Promise<TemporaryDelegation | null>;
  /** The ones of a shift period, newest first. */
  ofPeriod(period: YearMonth): Promise<TemporaryDelegation[]>;
  /** The accepted ones whose days touch `from`..`to`, to answer who covers on a date. */
  acceptedBetween(from: LocalDate, to: LocalDate): Promise<TemporaryDelegation[]>;
  /**
   * Fails with `TEMPORARY_DELEGATION_EXISTS` when the period already has an open one (a
   * pending or accepted row), also between two requests at once.
   */
  save(delegation: TemporaryDelegation): Promise<void>;
}

export const TEMPORARY_DELEGATION_REPOSITORY = Symbol('TemporaryDelegationRepository');
