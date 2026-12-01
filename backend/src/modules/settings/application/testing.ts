// In-memory adapter for specs that need the rates. Excluded from the build.
import { LocalDate } from '../../../shared-kernel/index.js';
import {
  RateSettings,
  type RateSettingsRepository,
  type VotingRuleChange,
  type VotingRuleName,
  VotingRules,
  type VotingRulesRepository,
} from '../domain/index.js';
import { GetRates } from './get-rates.js';

export class InMemoryRateSettingsRepository implements RateSettingsRepository {
  constructor(private settings: RateSettings | null = null) {}

  load(): Promise<RateSettings | null> {
    return Promise.resolve(this.settings);
  }

  save(settings: RateSettings): Promise<void> {
    this.settings = settings;
    return Promise.resolve();
  }

  /** How many times a use case took the lock. */
  locks = 0;

  lock(): Promise<void> {
    this.locks++;
    return Promise.resolve();
  }
}

/** The initial rates, in force since August 2026. */
export const initialRateSettings = () =>
  new InMemoryRateSettingsRepository(RateSettings.startingOn(LocalDate.of(2026, 8, 1)));

/** The rates query over the initial rates, in force since August 2026. */
export function initialRates(): GetRates {
  return new GetRates(initialRateSettings());
}

/** The rules of the votes, kept in memory; empty means 6 of 10 deptos and 15 days. */
export class InMemoryVotingRulesRepository implements VotingRulesRepository {
  readonly changes: VotingRuleChange[] = [];

  load(): Promise<VotingRules> {
    return Promise.resolve(VotingRules.restore(this.changes));
  }

  add(change: VotingRuleChange): Promise<void> {
    this.changes.push(change);
    return Promise.resolve();
  }

  remove(rule: VotingRuleName, effectiveFrom: LocalDate): Promise<void> {
    const at = this.changes.findIndex(
      (c) => c.rule === rule && c.effectiveFrom.equals(effectiveFrom),
    );
    if (at >= 0) this.changes.splice(at, 1);
    return Promise.resolve();
  }
}
