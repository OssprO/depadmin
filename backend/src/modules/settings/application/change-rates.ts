import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  ConflictError,
  LocalDate,
  MONTH_LEDGER,
  type MonthLedger,
  removalOf,
  SHIFT_ROSTER,
  type ShiftRoster,
  UNIT_OF_WORK,
  type UnitOfWork,
  WriteAccessPolicy,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import {
  RATE_SETTINGS_REPOSITORY,
  type RateName,
  type RateSettings,
  type RateSettingsRepository,
} from '../domain/index.js';
import { RATE_CHANGE_AUDIT, RateAuditAction } from './rate-audit.js';

/**
 * The first month a change can apply from: the current one if it has not opened yet, else
 * the next. Opening a month charges its fees with the rates in force, and the past is never
 * rewritten. Months open in order and never ahead of time, so one step is enough.
 */
export async function firstChangeableMonth(
  ledger: MonthLedger,
  today: YearMonth,
): Promise<YearMonth> {
  return (await ledger.statusOf(today)) === 'NOT_OPENED' ? today : today.next();
}

export function requireSettings(settings: RateSettings | null): RateSettings {
  if (!settings) {
    throw new ConflictError('RATES_NOT_CONFIGURED', 'The rates have not been configured');
  }
  return settings;
}

/**
 * Who changes the rates, and from when (ADR-0031). The building decides its rates by vote
 * (ADR-0038); the shift administrator applies what was approved, and the superadmin, an
 * auxiliary, does not.
 */
abstract class RateDecision {
  protected readonly policy = new WriteAccessPolicy();

  constructor(
    protected readonly settings: RateSettingsRepository,
    protected readonly unitOfWork: UnitOfWork,
    protected readonly audit: AuditTrail,
    protected readonly clock: Clock,
    protected readonly ledger: MonthLedger,
    private readonly roster: ShiftRoster,
  ) {}

  /** Checks the actor holds the shift; returns today. */
  protected async governing(actor: Actor): Promise<LocalDate> {
    const today = this.clock.today();
    const responsibility = await this.roster.responsibilityFor(today.yearMonth);
    this.policy.assertGoverns({ actor, today, responsibility });
    return today;
  }

  /** Inside the unit of work, after `lock`: the month has not opened and will not meanwhile. */
  protected async assertNotOpened(month: YearMonth, today: LocalDate): Promise<void> {
    const first = await firstChangeableMonth(this.ledger, today.yearMonth);
    if (month.isBefore(first)) {
      throw new ConflictError(
        'RATE_CHANGE_TOO_EARLY',
        `${month} has opened or is past; a change applies from ${first} on`,
      );
    }
  }
}

/**
 * Takes back a change agreed in an assembly before phase 27b whose month has not opened, e.g.
 * one captured by mistake. A change approved by vote is taken back from its reform.
 */
@Injectable()
export class WithdrawRateChange extends RateDecision {
  constructor(
    @Inject(RATE_SETTINGS_REPOSITORY) settings: RateSettingsRepository,
    @Inject(UNIT_OF_WORK) unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) audit: AuditTrail,
    @Inject(CLOCK) clock: Clock,
    @Inject(MONTH_LEDGER) ledger: MonthLedger,
    @Inject(SHIFT_ROSTER) roster: ShiftRoster,
  ) {
    super(settings, unitOfWork, audit, clock, ledger, roster);
  }

  async execute(actor: Actor, rate: RateName, from: YearMonth): Promise<void> {
    const today = await this.governing(actor);
    const effectiveFrom = LocalDate.firstOf(from);
    await this.unitOfWork.run(async () => {
      await this.settings.lock();
      const settings = requireSettings(await this.settings.load());
      const withdrawn = settings.withdraw(rate, effectiveFrom);
      await this.assertNotOpened(from, today);
      const change = settings.historyOf(rate).find((c) => c.effectiveFrom.equals(effectiveFrom))!;
      if (change.reformId) {
        throw new ConflictError(
          'RATE_CHANGE_VOTED',
          `The change of ${rate} from ${from} was approved by vote; take it back from its reform`,
        );
      }
      await this.settings.save(withdrawn);
      await this.audit.record(
        actor,
        removalOf(RATE_CHANGE_AUDIT, RateAuditAction.WITHDRAWN, { rate, ...change }),
      );
    });
  }
}
