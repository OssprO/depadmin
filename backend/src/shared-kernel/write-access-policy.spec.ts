import { describe, expect, it } from 'vitest';
import { withCode } from '../../test/support/domain-error.js';
import { type Actor, LocalDate, UnitNumber, YearMonth } from './index.js';
import { type ShiftResponsibility, WriteAccessPolicy } from './write-access-policy.js';

const policy = new WriteAccessPolicy();
const m = (text: string) => YearMonth.parse(text);
const owner = (unit: number): Actor => ({
  role: 'OWNER',
  userId: `u${unit}`,
  unit: UnitNumber.of(unit),
});
const superadmin: Actor = { role: 'SUPERADMIN', userId: 'admin' };

/** Who answers for each month; months not listed have nobody. */
function shifts(table: Record<string, number[]>): ShiftResponsibility {
  return {
    isResponsible: (unit, month) => table[String(month)]?.includes(unit.value) ?? false,
  };
}

// 501 holds August and September, 502 October and November.
const normal = shifts({
  '2026-08': [501],
  '2026-09': [501],
  '2026-10': [502],
  '2026-11': [502],
});

const decide = (actor: Actor, month: string, today: string, responsibility = normal) =>
  policy.decide({ actor, month: m(month), today: LocalDate.parse(today), responsibility });

const denied = (reason: string) => ({ allowed: false, reason });
const allowed = { allowed: true };

describe('WriteAccessPolicy', () => {
  it('lets the holder write their months during the shift', () => {
    expect(decide(owner(501), '2026-08', '2026-08-01')).toEqual(allowed);
    expect(decide(owner(501), '2026-09', '2026-09-30')).toEqual(allowed);
  });

  it('keeps earlier months of the same shift writable while it lasts', () => {
    expect(decide(owner(501), '2026-08', '2026-09-20')).toEqual(allowed);
    expect(decide(owner(501), '2026-08', '2026-10-05')).toEqual(allowed);
  });

  it('gives five days after the shift ends to square the books', () => {
    expect(decide(owner(501), '2026-09', '2026-10-01')).toEqual(allowed);
    expect(decide(owner(501), '2026-09', '2026-10-05')).toEqual(allowed);
    expect(decide(owner(501), '2026-09', '2026-10-06')).toEqual(denied('OUTSIDE_WRITE_WINDOW'));
    expect(decide(owner(501), '2026-08', '2026-10-06')).toEqual(denied('OUTSIDE_WRITE_WINDOW'));
  });

  it('does not open a month before it starts', () => {
    expect(decide(owner(501), '2026-09', '2026-08-31')).toEqual(denied('OUTSIDE_WRITE_WINDOW'));
  });

  it('gives the next holder no access to the previous shift', () => {
    expect(decide(owner(502), '2026-09', '2026-10-03')).toEqual(denied('NOT_RESPONSIBLE'));
  });

  it('extends the window when the holder keeps the next shift by delegation', () => {
    // 502 skipped; 501 stays on for October and November with 502.
    const kept = shifts({
      '2026-08': [501],
      '2026-09': [501],
      '2026-10': [502, 501],
      '2026-11': [502, 501],
    });
    expect(decide(owner(501), '2026-08', '2026-11-20', kept)).toEqual(allowed);
    expect(decide(owner(501), '2026-09', '2026-12-05', kept)).toEqual(allowed);
    expect(decide(owner(501), '2026-09', '2026-12-06', kept)).toEqual(
      denied('OUTSIDE_WRITE_WINDOW'),
    );
    expect(decide(owner(502), '2026-10', '2026-12-05', kept)).toEqual(allowed);
  });

  it('never lets a read-only user write, even the tenant of the depto in turn', () => {
    const tenant: Actor = { role: 'READER', userId: 't501', unit: UnitNumber.of(501) };
    const accountant: Actor = { role: 'READER', userId: 'acc', unit: null };
    expect(decide(tenant, '2026-08', '2026-08-10')).toEqual(denied('READ_ONLY'));
    expect(decide(accountant, '2026-08', '2026-08-10')).toEqual(denied('READ_ONLY'));
    expect(() =>
      policy.assertCanWrite({
        actor: tenant,
        month: m('2026-08'),
        today: LocalDate.parse('2026-08-10'),
        responsibility: normal,
      }),
    ).toThrow(withCode('READ_ONLY'));
    expect(() => policy.assertCanAdminister(tenant)).toThrow(withCode('SUPERADMIN_ONLY'));
  });

  it('lets only the superadmin write a month nobody is responsible for', () => {
    expect(decide(owner(501), '2026-12', '2026-12-10')).toEqual(denied('NOT_RESPONSIBLE'));
    expect(decide(superadmin, '2026-12', '2026-12-10')).toEqual(allowed);
    expect(decide(superadmin, '2026-01', '2030-01-01')).toEqual(allowed);
  });

  it('exposes the window for the UI', () => {
    const window = policy.windowFor(UnitNumber.of(501), m('2026-08'), normal);
    expect([String(window?.from), String(window?.to)]).toEqual(['2026-08-01', '2026-10-05']);
    expect(policy.windowFor(UnitNumber.of(502), m('2026-08'), normal)).toBeNull();

    const noGrace = new WriteAccessPolicy(0).windowFor(
      UnitNumber.of(101),
      m('2028-02'),
      shifts({ '2028-02': [101] }),
    );
    expect(String(noGrace?.to)).toBe('2028-02-29');
  });

  it('bounds an endless responsibility streak', () => {
    const forever: ShiftResponsibility = { isResponsible: () => true };
    const window = policy.windowFor(UnitNumber.of(101), m('2026-01'), forever);
    expect(String(window?.to)).toBe('2036-02-05');
  });

  it('rejects a negative or fractional grace period', () => {
    expect(() => new WriteAccessPolicy(-1)).toThrow(withCode('GRACE_DAYS_INVALID'));
    expect(() => new WriteAccessPolicy(1.5)).toThrow(withCode('GRACE_DAYS_INVALID'));
  });

  describe('assertions', () => {
    const request = (actor: Actor, month: string, today: string) => ({
      actor,
      month: m(month),
      today: LocalDate.parse(today),
      responsibility: normal,
    });

    it('writes and closes under the same rule', () => {
      expect(() =>
        policy.assertCanWrite(request(owner(501), '2026-09', '2026-10-03')),
      ).not.toThrow();
      expect(() =>
        policy.assertCanClose(request(owner(501), '2026-09', '2026-10-03')),
      ).not.toThrow();
      expect(() => policy.assertCanWrite(request(owner(502), '2026-09', '2026-10-03'))).toThrow(
        withCode('NOT_RESPONSIBLE'),
      );
      expect(() => policy.assertCanClose(request(owner(501), '2026-09', '2026-10-06'))).toThrow(
        withCode('OUTSIDE_WRITE_WINDOW'),
      );
    });

    it('lets the outgoing holder decide the next handover during their window', () => {
      const handOver = (actor: Actor, today: string) => () =>
        policy.assertCanHandOver({
          actor,
          firstMonth: m('2026-10'),
          today: LocalDate.parse(today),
          responsibility: normal,
        });
      expect(handOver(owner(501), '2026-09-25')).not.toThrow();
      expect(handOver(owner(501), '2026-10-05')).not.toThrow();
      expect(handOver(owner(501), '2026-10-06')).toThrow(withCode('OUTSIDE_WRITE_WINDOW'));
      expect(handOver(owner(502), '2026-10-02')).toThrow(withCode('NOT_RESPONSIBLE'));
      expect(handOver(superadmin, '2027-01-01')).not.toThrow();
    });

    it('leaves the decisions of the building to the owner holding the current month', () => {
      const governs = (actor: Actor, today: string) =>
        policy.governs({ actor, today: LocalDate.parse(today), responsibility: normal });
      const assertGoverns = (actor: Actor, today: string) => () =>
        policy.assertGoverns({ actor, today: LocalDate.parse(today), responsibility: normal });
      expect(governs(owner(501), '2026-09-30')).toBe(true);
      // In the handover days the outgoing depto closes its months, but no longer governs.
      expect(governs(owner(501), '2026-10-02')).toBe(false);
      expect(governs(owner(502), '2026-10-02')).toBe(true);
      expect(assertGoverns(owner(502), '2026-10-02')).not.toThrow();
      expect(assertGoverns(owner(501), '2026-10-02')).toThrow(withCode('SHIFT_ADMIN_ONLY'));
      expect(assertGoverns(superadmin, '2026-10-02')).toThrow(withCode('SHIFT_ADMIN_ONLY'));
      const tenant: Actor = { role: 'READER', userId: 'r', unit: UnitNumber.of(502) };
      expect(assertGoverns(tenant, '2026-10-02')).toThrow(withCode('READ_ONLY'));
    });

    it('leaves issuing a month’s receipts to its administrator, within their window', () => {
      const issue = (actor: Actor, month: string, today: string) => () =>
        policy.assertCanIssueReceipt(request(actor, month, today));
      expect(issue(owner(501), '2026-09', '2026-10-05')).not.toThrow();
      expect(policy.mayIssueReceipt(request(owner(501), '2026-08', '2026-09-12'))).toBe(true);
      expect(issue(owner(501), '2026-09', '2026-10-06')).toThrow(withCode('OUTSIDE_WRITE_WINDOW'));
      expect(issue(owner(502), '2026-09', '2026-10-02')).toThrow(withCode('NOT_RESPONSIBLE'));
      // The superadmin writes any month, but did not administer it.
      expect(issue(superadmin, '2026-09', '2026-09-10')).toThrow(withCode('SHIFT_ADMIN_ONLY'));
      expect(policy.mayIssueReceipt(request(superadmin, '2026-09', '2026-09-10'))).toBe(false);
      const tenant: Actor = { role: 'READER', userId: 'r', unit: UnitNumber.of(501) };
      expect(issue(tenant, '2026-09', '2026-09-10')).toThrow(withCode('READ_ONLY'));
    });

    it('lets whoever covers by a temporary delegation act as the administrator those days', () => {
      // 302 covers 501 from 10 to 12 September (ADR-0045).
      const covered: ShiftResponsibility = {
        ...normal,
        coveredBy: (unit, date) =>
          unit.value === 302 &&
          !date.isBefore(LocalDate.parse('2026-09-10')) &&
          !date.isAfter(LocalDate.parse('2026-09-12'))
            ? UnitNumber.of(501)
            : null,
      };
      const on = (actor: Actor, month: string, today: string) =>
        policy.decide({
          actor,
          month: m(month),
          today: LocalDate.parse(today),
          responsibility: covered,
        });
      const governs = (actor: Actor, today: string, countCover = true) =>
        policy.governs(
          { actor, today: LocalDate.parse(today), responsibility: covered },
          { countCover },
        );

      // Both months 501 may write that day, and not the next.
      expect(on(owner(302), '2026-09', '2026-09-10')).toEqual(allowed);
      expect(on(owner(302), '2026-08', '2026-09-12')).toEqual(allowed);
      expect(on(owner(302), '2026-09', '2026-09-13')).toEqual(denied('NOT_RESPONSIBLE'));
      expect(on(owner(302), '2026-10', '2026-09-11')).toEqual(denied('NOT_RESPONSIBLE'));
      // 501 keeps writing, and governs; so does 302 while it covers.
      expect(on(owner(501), '2026-09', '2026-09-11')).toEqual(allowed);
      expect(governs(owner(302), '2026-09-11')).toBe(true);
      expect(governs(owner(302), '2026-09-13')).toBe(false);
      // Not in its own right: it does not delegate again or record the next handover.
      expect(governs(owner(302), '2026-09-11', false)).toBe(false);
      expect(() =>
        policy.assertCanHandOver({
          actor: owner(302),
          firstMonth: m('2026-10'),
          today: LocalDate.parse('2026-09-11'),
          responsibility: covered,
        }),
      ).toThrow(withCode('NOT_RESPONSIBLE'));
      // A tenant of the covering depto still only reads.
      const tenant: Actor = { role: 'READER', userId: 'r', unit: UnitNumber.of(302) };
      expect(on(tenant, '2026-09', '2026-09-11')).toEqual(denied('READ_ONLY'));
    });

    it('reserves administration to the superadmin', () => {
      expect(() => policy.assertCanAdminister(owner(501))).toThrow(withCode('SUPERADMIN_ONLY'));
      expect(() => policy.assertCanAdminister(superadmin)).not.toThrow();
    });
  });
});
