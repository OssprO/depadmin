import { describe, expect, it } from 'vitest';
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { FakeMonthLedger } from '../../../../test/support/month-ledger.js';
import { FakeShiftRoster } from '../../../../test/support/shift-roster.js';
import {
  type Actor,
  LocalDate,
  Money,
  UnitNumber,
  YearMonth,
} from '../../../shared-kernel/index.js';
import { rateAgreement } from '../domain/index.js';
import { WithdrawRateChange } from './change-rates.js';
import { GetRates } from './get-rates.js';
import { GetRateSchedule } from './rate-schedule.js';
import { initialRateSettings, InMemoryVotingRulesRepository } from './testing.js';
import {
  ApplyVotedChange,
  GetVotingRules,
  type VotedChange,
  WithdrawVotedChange,
} from './voted-changes.js';

const m = (text: string) => YearMonth.parse(text);
const owner = (unit: number): Actor => ({
  role: 'OWNER',
  userId: `u${unit}`,
  unit: UnitNumber.of(unit),
});
const superadmin: Actor = { role: 'SUPERADMIN', userId: 'admin' };
const tenant: Actor = { role: 'READER', userId: 'r', unit: UnitNumber.of(502) };
const REFORM = '6b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';

/** On 17 November 2026: 502 holds October and November, 401 December and January. */
function ratesFixture(today = '2026-11-17') {
  const settings = initialRateSettings();
  const rules = new InMemoryVotingRulesRepository();
  const unitOfWork = new FakeUnitOfWork();
  const audit = new RecordingAuditTrail(unitOfWork);
  const clock = FixedClock.on(today);
  const months = new FakeMonthLedger().set('2026-10', 'CLOSED').set('2026-11', 'OPEN');
  const roster = new FakeShiftRoster({
    '2026-10': [502],
    '2026-11': [502],
    '2026-12': [401],
    '2027-01': [401],
  });
  return {
    settings,
    rules,
    audit,
    clock,
    months,
    rates: new GetRates(settings),
    votingRules: new GetVotingRules(rules, clock),
    apply: new ApplyVotedChange(settings, rules, unitOfWork, audit, clock, months),
    unapply: new WithdrawVotedChange(settings, rules, unitOfWork, audit, clock, months),
    withdraw: new WithdrawRateChange(settings, unitOfWork, audit, clock, months, roster),
    schedule: new GetRateSchedule(settings, clock, months, roster),
    /** A change agreed in an assembly before votes in the app. */
    async assembly(from: string, pesos: number) {
      const current = (await settings.load())!;
      await settings.save(
        current.change('maintenanceFee', {
          effectiveFrom: LocalDate.firstOf(m(from)),
          amount: Money.ofPesos(pesos),
          agreement: rateAgreement(LocalDate.parse('2026-11-10'), 'Asamblea del 10 de noviembre'),
        }),
      );
    },
  };
}

const feeFromJanuary: VotedChange = {
  parameter: 'maintenanceFee',
  from: m('2027-01'),
  value: 80_000,
  agreedOn: LocalDate.parse('2026-11-16'),
  agreement: 'Votación «Cuota a $800»: 7 de los 10 deptos a favor',
  reformId: REFORM,
};

describe('ApplyVotedChange', () => {
  it('records a rate approved by vote, with the vote as its agreement, audited', async () => {
    const fx = ratesFixture();

    await fx.apply.execute(owner(502), feeFromJanuary);

    expect(String((await fx.rates.forMonth(m('2026-12'))).maintenanceFee)).toBe('700.00');
    expect(String((await fx.rates.forMonth(m('2027-01'))).maintenanceFee)).toBe('800.00');
    expect(fx.settings.locks).toBe(1);
    const change = (await fx.settings.load())?.historyOf('maintenanceFee').at(-1);
    expect(change).toMatchObject({
      reformId: REFORM,
      agreement: { summary: feeFromJanuary.agreement },
    });
    expect(fx.audit.entries[0]?.change).toMatchObject({
      action: 'RATE_CHANGE_SCHEDULED',
      entityId: 'maintenanceFee:2027-01-01',
    });
  });

  it('applies a rate from a month not opened, after its latest change, and above zero', async () => {
    const fx = ratesFixture();
    const from = (month: string, change: Partial<VotedChange> = {}) =>
      fx.apply.execute(owner(502), { ...feeFromJanuary, from: m(month), ...change });

    await expect(from('2026-11')).rejects.toThrow(withCode('RATE_CHANGE_TOO_EARLY'));
    await from('2027-01');
    await expect(from('2026-12')).rejects.toThrow(withCode('RATE_CHANGE_NOT_LATEST'));
    await expect(from('2027-02', { value: 0 })).rejects.toThrow(withCode('RATE_INVALID'));
    expect(fx.audit.actions).toEqual(['RATE_CHANGE_SCHEDULED']);

    // If the job has not opened the month yet, it is still in time.
    const early = ratesFixture('2026-12-01');
    early.months.set('2026-11', 'OPEN');
    await early.apply.execute(owner(401), { ...feeFromJanuary, from: m('2026-12') });
    expect(String((await early.rates.forMonth(m('2026-12'))).maintenanceFee)).toBe('800.00');
  });

  it('changes a rule of the votes from this month on, within its range', async () => {
    const fx = ratesFixture();
    const majority = (from: string, value: number) =>
      fx.apply.execute(owner(502), {
        ...feeFromJanuary,
        parameter: 'votingMajority',
        from: m(from),
        value,
      });

    expect(await fx.votingRules.on(LocalDate.parse('2026-11-17'))).toEqual({
      majority: 6,
      days: 15,
    });
    await expect(majority('2026-10', 7)).rejects.toThrow(withCode('RATE_CHANGE_TOO_EARLY'));
    await expect(majority('2026-12', 11)).rejects.toThrow(withCode('VOTING_RULE_INVALID'));
    await majority('2026-12', 7);
    await expect(majority('2026-12', 8)).rejects.toThrow(withCode('RATE_CHANGE_NOT_LATEST'));

    expect(await fx.votingRules.on(LocalDate.parse('2026-11-30'))).toEqual({
      majority: 6,
      days: 15,
    });
    expect(await fx.votingRules.on(LocalDate.parse('2026-12-01'))).toEqual({
      majority: 7,
      days: 15,
    });
    const [majorityRule] = await fx.votingRules.schedule();
    expect(majorityRule).toMatchObject({ rule: 'votingMajority', current: 6 });
    expect(majorityRule?.history.map((c) => [c.value, c.upcoming, c.reformId])).toEqual([
      [7, true, REFORM],
    ]);
    expect(fx.audit.actions).toEqual(['VOTING_RULE_SCHEDULED']);
  });
});

describe('WithdrawVotedChange', () => {
  it('takes back the change of its own vote while its month has not opened', async () => {
    const fx = ratesFixture();
    await fx.apply.execute(owner(502), feeFromJanuary);

    await expect(
      fx.unapply.execute(
        owner(502),
        'maintenanceFee',
        m('2027-01'),
        '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
      ),
    ).rejects.toThrow(withCode('RATE_CHANGE_NOT_FOUND'));
    await fx.unapply.execute(owner(502), 'maintenanceFee', m('2027-01'), REFORM);

    expect(String((await fx.rates.forMonth(m('2027-01'))).maintenanceFee)).toBe('700.00');
    expect(fx.audit.actions).toEqual(['RATE_CHANGE_SCHEDULED', 'RATE_CHANGE_WITHDRAWN']);

    await fx.apply.execute(owner(502), {
      ...feeFromJanuary,
      parameter: 'votingDays',
      from: m('2026-12'),
      value: 20,
    });
    await fx.unapply.execute(owner(502), 'votingDays', m('2026-12'), REFORM);
    expect(await fx.votingRules.on(LocalDate.parse('2026-12-01'))).toEqual({
      majority: 6,
      days: 15,
    });
  });
});

describe('WithdrawRateChange', () => {
  it('takes back a change agreed in an assembly, not one approved by vote', async () => {
    const fx = ratesFixture();
    await fx.assembly('2027-01', 800);

    await expect(fx.withdraw.execute(superadmin, 'maintenanceFee', m('2027-01'))).rejects.toThrow(
      withCode('SHIFT_ADMIN_ONLY'),
    );
    await expect(fx.withdraw.execute(owner(502), 'maintenanceFee', m('2026-08'))).rejects.toThrow(
      withCode('RATE_CHANGE_FIRST'),
    );
    await fx.withdraw.execute(owner(502), 'maintenanceFee', m('2027-01'));
    expect(String((await fx.rates.forMonth(m('2027-01'))).maintenanceFee)).toBe('700.00');
    expect(fx.audit.actions).toEqual(['RATE_CHANGE_WITHDRAWN']);

    await fx.apply.execute(owner(502), feeFromJanuary);
    await expect(fx.withdraw.execute(owner(502), 'maintenanceFee', m('2027-01'))).rejects.toThrow(
      withCode('RATE_CHANGE_VOTED'),
    );
  });
});

describe('GetRateSchedule', () => {
  it('shows everyone the rates; the shift administrator takes back only what was not voted', async () => {
    const fx = ratesFixture();
    await fx.assembly('2027-01', 800);
    await fx.apply.execute(owner(502), { ...feeFromJanuary, from: m('2027-02'), value: 85_000 });

    const asOwner = await fx.schedule.execute(owner(502));
    const asTenant = await fx.schedule.execute(tenant);

    expect(asOwner.canChange).toBe(true);
    expect(asTenant.canChange).toBe(false);
    expect((await fx.schedule.execute(superadmin)).canChange).toBe(false);
    expect(
      asOwner.rates.map((r) => [
        r.rate,
        String(r.current),
        String(r.earliestMonth),
        r.history.length,
      ]),
    ).toEqual([
      ['maintenanceFee', '700.00', '2027-03', 3],
      ['cleaningPerVisit', '270.00', '2026-12', 1],
      ['garbageWeekly', '150.00', '2026-12', 1],
      ['shiftSkipPenalty', '500.00', '2026-12', 1],
    ]);
    expect(
      asOwner.rates[0]?.history.map((c) => [c.upcoming, c.withdrawable, c.reformId ?? null]),
    ).toEqual([
      [false, false, null],
      [true, true, null],
      [true, false, REFORM],
    ]);
    expect(asTenant.rates[0]?.history[1]?.withdrawable).toBe(false);
  });

  it('offers the current month while it has not opened', async () => {
    const fx = ratesFixture('2026-12-01');
    fx.months.set('2026-11', 'OPEN');

    const { rates } = await fx.schedule.execute(owner(401));

    expect(String(rates[1]?.earliestMonth)).toBe('2026-12');
  });
});
