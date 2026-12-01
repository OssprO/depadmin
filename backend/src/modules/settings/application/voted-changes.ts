import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  ConflictError,
  creationOf,
  LocalDate,
  Money,
  MONTH_LEDGER,
  type MonthLedger,
  NotFoundError,
  removalOf,
  UNIT_OF_WORK,
  type UnitOfWork,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import {
  isVotingRule,
  RATE_NAMES,
  RATE_SETTINGS_REPOSITORY,
  rateAgreement,
  type RateName,
  type RateSettingsRepository,
  type VotingRuleChange,
  type VotingRuleName,
  VOTING_RULES_REPOSITORY,
  type VotingRulesRepository,
} from '../domain/index.js';
import { firstChangeableMonth, requireSettings } from './change-rates.js';
import {
  RATE_CHANGE_AUDIT,
  RateAuditAction,
  VOTING_RULE_AUDIT,
  VotingRuleAuditAction,
} from './rate-audit.js';

/** A rate or a rule of the votes. */
export type ParameterName = RateName | VotingRuleName;

/** A change the owners approved by vote, as the shift administrator applies it. */
export interface VotedChange {
  readonly parameter: ParameterName;
  /** The first month it applies to. */
  readonly from: YearMonth;
  /** Centavos for a rate; deptos or days for a rule of the votes. */
  readonly value: number;
  /** The day the vote approved it, and what it says. */
  readonly agreedOn: LocalDate;
  readonly agreement: string;
  readonly reformId: string;
}

const isRate = (name: ParameterName): name is RateName =>
  (RATE_NAMES as readonly string[]).includes(name);

/**
 * Records a parameter change approved by vote (ADR-0038). The caller, governance, has checked
 * that the actor holds the shift and that the vote approved it; this checks the month. A rate
 * changes from a month not opened yet (opening a month charges its fees), a rule of the votes
 * from this month on. Joins the caller's unit of work.
 */
@Injectable()
export class ApplyVotedChange {
  constructor(
    @Inject(RATE_SETTINGS_REPOSITORY) private readonly rates: RateSettingsRepository,
    @Inject(VOTING_RULES_REPOSITORY) private readonly rules: VotingRulesRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(MONTH_LEDGER) private readonly ledger: MonthLedger,
  ) {}

  async execute(actor: Actor, change: VotedChange): Promise<void> {
    const today = this.clock.today();
    const agreement = rateAgreement(change.agreedOn, change.agreement);
    const effectiveFrom = LocalDate.firstOf(change.from);
    await this.unitOfWork.run(async () => {
      if (isRate(change.parameter)) {
        await this.rates.lock();
        await assertFrom(change.from, await firstChangeableMonth(this.ledger, today.yearMonth));
        const entry = {
          rate: change.parameter,
          effectiveFrom,
          amount: Money.ofCentavos(change.value),
          agreement,
          reformId: change.reformId,
        };
        const settings = requireSettings(await this.rates.load());
        await this.rates.save(settings.change(entry.rate, entry));
        await this.audit.record(
          actor,
          creationOf(RATE_CHANGE_AUDIT, RateAuditAction.SCHEDULED, entry),
        );
        return;
      }
      await assertFrom(change.from, today.yearMonth);
      const entry: VotingRuleChange = {
        rule: change.parameter,
        effectiveFrom,
        value: change.value,
        agreement,
        reformId: change.reformId,
      };
      (await this.rules.load()).with(entry);
      await this.rules.add(entry);
      await this.audit.record(
        actor,
        creationOf(VOTING_RULE_AUDIT, VotingRuleAuditAction.SCHEDULED, entry),
      );
    });
  }
}

/**
 * Takes back a change approved by vote while its month has not started to count: the shift
 * administrator applied it from the wrong month, say. Its reform is approved, to apply again.
 */
@Injectable()
export class WithdrawVotedChange {
  constructor(
    @Inject(RATE_SETTINGS_REPOSITORY) private readonly rates: RateSettingsRepository,
    @Inject(VOTING_RULES_REPOSITORY) private readonly rules: VotingRulesRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(MONTH_LEDGER) private readonly ledger: MonthLedger,
  ) {}

  async execute(
    actor: Actor,
    parameter: ParameterName,
    from: YearMonth,
    reformId: string,
  ): Promise<void> {
    const today = this.clock.today();
    const effectiveFrom = LocalDate.firstOf(from);
    await this.unitOfWork.run(async () => {
      if (isRate(parameter)) {
        await this.rates.lock();
        await assertFrom(from, await firstChangeableMonth(this.ledger, today.yearMonth));
        const settings = requireSettings(await this.rates.load());
        const change = settings
          .historyOf(parameter)
          .find((c) => c.effectiveFrom.equals(effectiveFrom));
        if (change?.reformId !== reformId) throw notFound(parameter, from);
        await this.rates.save(settings.withdraw(parameter, effectiveFrom));
        await this.audit.record(
          actor,
          removalOf(RATE_CHANGE_AUDIT, RateAuditAction.WITHDRAWN, { rate: parameter, ...change }),
        );
        return;
      }
      if (!isVotingRule(parameter)) throw notFound(parameter, from);
      await assertFrom(from, today.yearMonth);
      const rules = await this.rules.load();
      const change = rules.historyOf(parameter).find((c) => c.effectiveFrom.equals(effectiveFrom));
      if (change?.reformId !== reformId) throw notFound(parameter, from);
      rules.without(parameter, effectiveFrom);
      await this.rules.remove(parameter, effectiveFrom);
      await this.audit.record(
        actor,
        removalOf(VOTING_RULE_AUDIT, VotingRuleAuditAction.WITHDRAWN, change),
      );
    });
  }
}

const notFound = (parameter: string, from: YearMonth) =>
  new NotFoundError('RATE_CHANGE_NOT_FOUND', `No change of ${parameter} from ${from} by this vote`);

function assertFrom(month: YearMonth, first: YearMonth): Promise<void> {
  if (month.isBefore(first)) {
    return Promise.reject(
      new ConflictError(
        'RATE_CHANGE_TOO_EARLY',
        `${month} has opened or is past; a change applies from ${first} on`,
      ),
    );
  }
  return Promise.resolve();
}

/** The rules of the votes on a day, and their history: everyone may read them. */
@Injectable()
export class GetVotingRules {
  constructor(
    @Inject(VOTING_RULES_REPOSITORY) private readonly rules: VotingRulesRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** What a reform published on `day` keeps. */
  async on(day: LocalDate): Promise<{ readonly majority: number; readonly days: number }> {
    const rules = await this.rules.load();
    return {
      majority: rules.valueOn('votingMajority', day),
      days: rules.valueOn('votingDays', day),
    };
  }

  async schedule() {
    const today = this.clock.today();
    const rules = await this.rules.load();
    return (['votingMajority', 'votingDays'] as const).map((rule) => ({
      rule,
      current: rules.valueOn(rule, today),
      history: rules.historyOf(rule).map((change) => ({
        ...change,
        upcoming: change.effectiveFrom.isAfter(today),
      })),
    }));
  }
}
