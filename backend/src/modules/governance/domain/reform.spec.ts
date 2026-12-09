import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import {
  type Actor,
  Instant,
  LocalDate,
  UnitNumber,
  YearMonth,
} from '../../../shared-kernel/index.js';
import { GoverningDocument } from './governing-document.js';
import {
  DEFAULT_VOTING_RULES,
  outcomeOf,
  type ParameterChange,
  Reform,
  tallyOf,
} from './reform.js';

const today = LocalDate.parse('2026-12-02');
const now = Instant.ofEpochMillis(Date.parse('2026-12-02T18:00:00Z'));
const owner = (unit: number): Actor => ({
  role: 'OWNER',
  userId: `u-${unit}`,
  unit: UnitNumber.of(unit),
});
const admin: Actor = { role: 'SUPERADMIN', userId: 'u-admin' };
const reader: Actor = { role: 'READER', userId: 'u-reader', unit: UnitNumber.of(401) };
const all = UnitNumber.all();
const content = {
  title: 'Ruido el fin de semana',
  reason: 'Los sábados se pidió terminar a la 1:00.',
  text: '## Ruido\n- Sábado y domingo, hasta la 1:00.',
};

/** 401 proposes a reform of version 1 of the house rules, and publishes it. */
function published(): Reform {
  const reform = Reform.propose(
    'r-1',
    'HOUSE_RULES',
    1,
    content,
    { userId: 'u-401', unit: UnitNumber.of(401) },
    now,
  );
  reform.publish(owner(401), DEFAULT_VOTING_RULES, today, now);
  return reform;
}

const votes = (reform: Reform, units: number[], inFavor: boolean, active = all) =>
  units.map((unit) => reform.vote(owner(unit), inFavor, active, today, now).outcome);

describe('the outcome of a vote', () => {
  it('is approved at exactly the majority, and out of reach once too few can still vote', () => {
    const tally = (inFavor: number, against: number, inactive = 0) => ({
      inFavor,
      against,
      pending: 10 - inactive - inFavor - against,
      inactive,
    });
    expect(outcomeOf(tally(5, 0), 6)).toBeNull();
    expect(outcomeOf(tally(6, 4), 6)).toBe('APPROVED');
    expect(outcomeOf(tally(5, 4), 6)).toBeNull();
    // Five against: the five left can no longer make six.
    expect(outcomeOf(tally(0, 5), 6)).toBe('REJECTED');
    expect(outcomeOf(tally(1, 4), 6)).toBeNull();
    // Two deptos inactive count as not approving: three against is enough.
    expect(outcomeOf(tally(0, 3, 2), 6)).toBe('REJECTED');
    expect(outcomeOf(tally(0, 2, 2), 6)).toBeNull();
  });

  it('counts the votes, the deptos still to vote and those that cannot', () => {
    const reform = published();
    const active = all.filter((unit) => unit.value !== 102);
    votes(reform, [401, 402], true, active);
    votes(reform, [501], false, active);

    expect(tallyOf(reform.votes, active)).toEqual({
      inFavor: 2,
      against: 1,
      pending: 6,
      inactive: 1,
    });
  });
});

describe('Reform', () => {
  it('is a draft of its proposer until published with the rules of that day', () => {
    const reform = Reform.propose(
      'r-1',
      'HOUSE_RULES',
      1,
      content,
      { userId: 'u-401', unit: UnitNumber.of(401) },
      now,
    );
    expect(reform.visibleTo(owner(401))).toBe(true);
    expect(reform.visibleTo(owner(501))).toBe(false);
    expect(reform.visibleTo(admin)).toBe(false);
    expect(() => reform.edit(owner(501), content)).toThrow(withCode('REFORM_NOT_YOURS'));
    reform.edit(owner(401), { ...content, title: '  Ruido en sábado  ' });
    expect(reform.title).toBe('Ruido en sábado');

    reform.publish(owner(401), DEFAULT_VOTING_RULES, today, now);

    expect(reform.visibleTo(reader)).toBe(true);
    expect(reform).toMatchObject({ status: 'VOTING', majority: 6 });
    expect(String(reform.closesOn)).toBe('2026-12-17');
    expect(() => reform.edit(owner(401), content)).toThrow(withCode('REFORM_NOT_OPEN'));
  });

  it('is approved by the sixth vote in favor', () => {
    const reform = published();

    expect(votes(reform, [101, 102, 201, 202, 301], true)).toEqual([null, null, null, null, null]);
    expect(votes(reform, [302], false)).toEqual([null]);
    expect(votes(reform, [401], true)).toEqual(['APPROVED']);
  });

  it('is rejected once it can no longer reach the majority', () => {
    const reform = published();
    expect(votes(reform, [101, 102, 201, 202], false)).toEqual([null, null, null, null]);
    expect(votes(reform, [301], false)).toEqual(['REJECTED']);
  });

  it('takes one vote per depto, from its owner, while open and while the depto is active', () => {
    const reform = published();
    reform.vote(owner(401), true, all, today, now);

    expect(() => reform.vote(owner(401), false, all, today, now)).toThrow(
      withCode('ALREADY_VOTED'),
    );
    expect(() => reform.vote(reader, true, all, today, now)).toThrow(withCode('READ_ONLY'));
    expect(() => reform.vote(admin, true, all, today, now)).toThrow(withCode('OWNERS_VOTE'));
    const without102 = all.filter((unit) => unit.value !== 102);
    expect(() => reform.vote(owner(102), true, without102, today, now)).toThrow(
      withCode('VOTE_UNIT_INACTIVE'),
    );
    // The last day still counts; the next one does not.
    const lastDay = LocalDate.parse('2026-12-17');
    reform.vote(owner(501), true, all, lastDay, now);
    expect(reform.hasClosed(lastDay)).toBe(false);
    expect(() => reform.vote(owner(502), true, all, lastDay.plusDays(1), now)).toThrow(
      withCode('REFORM_NOT_OPEN'),
    );
    expect(reform.hasClosed(lastDay.plusDays(1))).toBe(true);
  });

  it('is outdated when another reform is approved, and starts its vote again once updated', () => {
    const reform = published();
    votes(reform, [101, 102], true);
    reform.outdate();
    expect(reform.status).toBe('OUTDATED');
    expect(() => reform.update(owner(501), 2)).toThrow(withCode('REFORM_NOT_YOURS'));

    reform.update(owner(401), 2);

    expect(reform).toMatchObject({
      status: 'DRAFT',
      baseVersion: 2,
      publishedAt: null,
      closesOn: null,
      votes: [],
    });
    expect(reform.visibleTo(owner(501))).toBe(false);
  });

  it('is withdrawn by its proposer alone, while not decided', () => {
    const reform = published();
    expect(() => reform.withdraw(owner(501), today, now)).toThrow(withCode('REFORM_NOT_YOURS'));
    reform.withdraw(owner(401), today, now);
    expect(reform).toMatchObject({ status: 'WITHDRAWN', decidedOn: today });
    expect(() => reform.withdraw(owner(401), today, now)).toThrow(withCode('REFORM_NOT_OPEN'));
  });

  it('becomes the next version of its document, only from the version in force', () => {
    const reform = published();
    const first = GoverningDocument.of('HOUSE_RULES', [
      {
        kind: 'HOUSE_RULES',
        number: 1,
        origin: 'INITIAL',
        text: '## Ruido\n- Sábado y domingo, hasta las 2:00.',
        effectiveFrom: LocalDate.parse('2023-01-14'),
        reason: 'Minuta',
        recordedAt: now,
        recordedBy: 'u-admin',
        reformId: null,
      },
    ]);

    const adopted = {
      ...reform.documentPart(),
      id: reform.id,
      title: reform.title,
      proposedBy: reform.proposedBy,
    };
    const second = first.adopt(adopted, today, now);

    expect(second).toEqual({
      kind: 'HOUSE_RULES',
      number: 2,
      origin: 'REFORM',
      text: content.text,
      effectiveFrom: today,
      reason: 'Reforma «Ruido el fin de semana», aprobada por votación',
      recordedAt: now,
      recordedBy: 'u-401',
      reformId: 'r-1',
    });
    const later = GoverningDocument.of('HOUSE_RULES', [...first.versions, second]);
    expect(() => later.adopt(adopted, today, now)).toThrow(withCode('REFORM_OUTDATED'));
  });

  it('refuses an empty or too long title, an empty reason and an unknown parameter', () => {
    const propose = (change: Partial<typeof content>) =>
      Reform.propose(
        'r',
        'AGREEMENTS',
        1,
        { ...content, ...change },
        { userId: 'u', unit: UnitNumber.of(401) },
        now,
      );
    expect(() => propose({ title: ' ' })).toThrow(withCode('REFORM_TITLE_INVALID'));
    expect(() => propose({ title: 'x'.repeat(101) })).toThrow(withCode('REFORM_TITLE_INVALID'));
    expect(() => propose({ reason: '' })).toThrow(withCode('DOCUMENT_REASON_INVALID'));
    expect(() => propose({ text: '{{agua}}' })).toThrow(withCode('DOCUMENT_PARAMETER_UNKNOWN'));
  });

  it('changes a parameter from a month: approved, it waits to be applied from that month or later', () => {
    const fee: ParameterChange = {
      parameter: 'maintenanceFee',
      value: 75_000,
      appliesFrom: YearMonth.parse('2027-01'),
    };
    const propose = (change: Partial<typeof fee>) =>
      Reform.proposeChange(
        'p-1',
        { title: 'Cuota a $750', reason: 'Subió la luz.' },
        { ...fee, ...change },
        { userId: 'u-401', unit: UnitNumber.of(401) },
        today,
        now,
      );
    expect(() => propose({ value: 0 })).toThrow(withCode('PARAMETER_VALUE_INVALID'));
    expect(() => propose({ parameter: 'votingMajority', value: 11 })).toThrow(
      withCode('PARAMETER_VALUE_INVALID'),
    );
    expect(() => propose({ appliesFrom: YearMonth.parse('2026-11') })).toThrow(
      withCode('PARAMETER_MONTH_PAST'),
    );

    const reform = propose({});
    expect(reform).toMatchObject({ target: 'PARAMETER', kind: null, text: null, change: fee });
    expect(() => reform.edit(owner(401), content)).toThrow(withCode('REFORM_NOT_OPEN'));
    reform.publish(owner(401), DEFAULT_VOTING_RULES, today, now);
    expect(() => reform.apply(YearMonth.parse('2027-01'), now)).toThrow(
      withCode('REFORM_NOT_OPEN'),
    );
    reform.approve(today, now);
    expect(reform.awaitsApplying).toBe(true);

    expect(() => reform.apply(YearMonth.parse('2026-12'), now)).toThrow(
      withCode('REFORM_APPLY_TOO_EARLY'),
    );
    reform.apply(YearMonth.parse('2027-02'), now);
    expect(reform).toMatchObject({
      awaitsApplying: false,
      appliedFrom: YearMonth.parse('2027-02'),
    });
    expect(() => reform.apply(YearMonth.parse('2027-02'), now)).toThrow(
      withCode('REFORM_NOT_OPEN'),
    );
    reform.unapply();
    expect(reform.awaitsApplying).toBe(true);
  });
});

// Phase 43c: what each status allows, and the edges of the checks, which the mutation tests
// found unguarded.
describe('a reform, step by step (phase 43)', () => {
  const draft = () =>
    Reform.propose(
      'r-2',
      'HOUSE_RULES',
      1,
      content,
      { userId: 'u-401', unit: UnitNumber.of(401) },
      now,
    );
  const parameter = (
    value = 80_000,
    parameterName: ParameterChange['parameter'] = 'maintenanceFee',
  ) =>
    Reform.proposeChange(
      'r-3',
      { title: 'Cuota', reason: 'Subió la luz.' },
      { parameter: parameterName, value, appliesFrom: YearMonth.of(2027, 1) },
      { userId: 'u-401', unit: UnitNumber.of(401) },
      today,
      now,
    );
  const notOpen = withCode('REFORM_NOT_OPEN');

  it('keeps what it was proposed with', () => {
    const reform = draft();
    expect(reform.reason).toBe(content.reason);
    expect(reform.createdAt).toBe(now);
    expect(reform.decidedAt).toBeNull();
    expect(reform.documentPart()).toEqual({
      kind: 'HOUSE_RULES',
      baseVersion: 1,
      text: content.text,
    });
    expect(() => parameter().documentPart()).toThrow(notOpen);
  });

  it('takes a title of exactly the longest length', () => {
    const title = 'x'.repeat(100);
    expect(
      Reform.propose(
        'r',
        'HOUSE_RULES',
        1,
        { ...content, title },
        { userId: 'u', unit: UnitNumber.of(401) },
        now,
      ).title,
    ).toBe(title);
  });

  it.each([
    ['votingMajority', 1],
    ['votingMajority', 10],
    ['votingDays', 60],
  ] as const)('takes %s = %s, at the edge of its range', (name, value) => {
    expect(parameter(value, name).change?.value).toBe(value);
  });

  it.each([
    ['votingMajority', 0],
    ['votingMajority', 11],
  ] as const)('refuses %s = %s', (name, value) => {
    expect(() => parameter(value, name)).toThrow(withCode('PARAMETER_VALUE_INVALID'));
  });

  it('is edited and published only by its proposer, and only as a draft', () => {
    expect(() => draft().publish(owner(501), DEFAULT_VOTING_RULES, today, now)).toThrow(
      withCode('REFORM_NOT_YOURS'),
    );
    const voting = published();
    expect(() => voting.publish(owner(401), DEFAULT_VOTING_RULES, today, now)).toThrow(notOpen);
    expect(() => voting.edit(owner(401), content)).toThrow(notOpen);
  });

  it('is voted, approved and rejected only while its vote is open', () => {
    const reform = draft();
    expect(() => reform.vote(owner(501), true, all, today, now)).toThrow(notOpen);
    expect(() => reform.approve(today, now)).toThrow(notOpen);
    expect(() => reform.reject(today, now)).toThrow(notOpen);
    expect(reform.outcome(all)).toBeNull();

    const decided = published();
    decided.approve(today, now);
    expect(decided.decidedAt).toBe(now);
    expect(decided.outcome(all)).toBeNull();
    expect(() => decided.reject(today, now)).toThrow(notOpen);
    expect(() => decided.withdraw(owner(401), today, now)).toThrow(notOpen);
    expect(() => decided.outdate()).toThrow(notOpen);
  });

  it('has closed only when voting and past its last day', () => {
    const late = today.plusDays(40);
    expect(draft().hasClosed(late)).toBe(false);
    const voting = published();
    expect(voting.hasClosed(voting.closesOn!)).toBe(false);
    expect(voting.hasClosed(voting.closesOn!.plusDays(1))).toBe(true);
  });

  it('is updated only once outdated, and a parameter is never outdated', () => {
    expect(() => published().update(owner(401), 2)).toThrow(notOpen);
    expect(() => parameter().outdate()).toThrow(notOpen);
  });

  it('awaits applying only when it is an approved parameter not yet applied', () => {
    const document = published();
    document.approve(today, now);
    expect(document.awaitsApplying).toBe(false);

    const change = parameter();
    expect(() => change.unapply()).toThrow(notOpen);
    change.publish(owner(401), DEFAULT_VOTING_RULES, today, now);
    change.approve(today, now);
    expect(change.awaitsApplying).toBe(true);
    change.apply(YearMonth.of(2027, 1), now);
    expect(change.awaitsApplying).toBe(false);
  });
});
