import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { YearMonth, YearMonthRange } from '../../../shared-kernel/index.js';
import { admin, owner, shiftsFixture, u } from './testing.js';

const m = (text: string) => YearMonth.parse(text);

// The base calendar: 501 holds Aug–Sep 2026, 502 Oct–Nov, 401 Dec–Jan.

describe('GetShiftCalendar', () => {
  const summary = (
    months: Awaited<ReturnType<ReturnType<typeof shiftsFixture>['calendar']['execute']>>,
  ) =>
    months.map((a) => `${a.month} ${a.scheduledUnit.value} ${a.canDelegate ? 'delegable' : '-'}`);

  it('offers the outgoing owner the handover of the next period only', async () => {
    const fx = shiftsFixture('2026-09-15');

    expect(summary(await fx.calendar.execute(owner(501), m('2026-09'), m('2026-12')))).toEqual([
      '2026-09 501 -',
      '2026-10 502 delegable',
      '2026-11 502 -',
      '2026-12 401 -',
    ]);
    expect(summary(await fx.calendar.execute(owner(401), m('2026-10'), m('2026-10')))).toEqual([
      '2026-10 502 -',
    ]);
  });

  it('closes the handover after the grace days', async () => {
    const onTime = shiftsFixture('2026-10-05');
    const late = shiftsFixture('2026-10-06');

    const october = async (fx: ReturnType<typeof shiftsFixture>) =>
      (await fx.calendar.execute(owner(501), m('2026-10'), m('2026-10')))[0]?.canDelegate;
    expect(await october(onTime)).toBe(true);
    expect(await october(late)).toBe(false);
  });

  it('lets the superadmin delegate any month not delegated yet', async () => {
    const fx = shiftsFixture('2026-09-15');
    await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(501),
      reason: 'SKIPPED_SHIFT',
    });

    const months = await fx.calendar.execute(admin, m('2026-09'), m('2026-12'));
    expect(months.map((a) => a.canDelegate)).toEqual([true, false, false, true]);
    expect(months[1]?.responsibleUnits.map((unit) => unit.value)).toEqual([502, 501]);
  });

  it('does not offer the closed months, which DelegateShift refuses', async () => {
    const fx = shiftsFixture('2026-11-12');
    fx.months.set('2026-10', 'CLOSED').set('2026-11', 'OPEN');

    const months = await fx.calendar.execute(admin, m('2026-10'), m('2026-12'));
    expect(summary(months)).toEqual([
      '2026-10 502 -',
      '2026-11 502 delegable',
      '2026-12 401 delegable',
    ]);
    await expect(
      fx.delegate.execute(admin, {
        from: m('2026-10'),
        to: m('2026-11'),
        delegateUnit: u(101),
        reason: 'OTHER',
      }),
    ).rejects.toThrow(withCode('DELEGATION_MONTH_CLOSED'));
  });

  it('offers the superadmin to cancel a delegation until one of its months closes', async () => {
    const fx = shiftsFixture('2026-11-12');
    fx.months.set('2026-10', 'OPEN').set('2026-11', 'OPEN');
    const { id } = await fx.delegate.execute(admin, {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(101),
      reason: 'OTHER',
    });
    const cancellable = async (actor: typeof admin) =>
      (await fx.calendar.execute(actor, m('2026-11'), m('2026-12'))).map((a) => a.canCancel);

    expect(await cancellable(admin)).toEqual([true, false]);
    // Not a handover (OTHER, from the middle of nobody's window): only the superadmin.
    expect(await cancellable(owner(502))).toEqual([false, false]);

    // October is outside the range asked for, and it still freezes the delegation.
    fx.months.set('2026-10', 'CLOSED');
    expect(await cancellable(admin)).toEqual([false, false]);
    expect((await fx.calendar.current(admin)).current.canCancel).toBe(false);
    await expect(fx.cancel.execute(admin, id)).rejects.toThrow(withCode('DELEGATION_MONTH_CLOSED'));
  });

  it('offers the outgoing owner to cancel their own handover while they can record it', async () => {
    const fx = shiftsFixture('2026-10-02');
    await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(401),
      reason: 'SKIPPED_SHIFT',
    });
    const cancellable = async (actor: typeof admin) =>
      (await fx.calendar.execute(actor, m('2026-10'), m('2026-11'))).map((a) => a.canCancel);

    expect(await cancellable(owner(501))).toEqual([true, true]);
    expect(await cancellable(owner(401))).toEqual([false, false]);
    fx.clock.advanceDays(4); // 6 October
    expect(await cancellable(owner(501))).toEqual([false, false]);
    expect(await cancellable(admin)).toEqual([true, true]);
  });

  it('offers the outgoing owner the handover of an inactive depto too', async () => {
    const fx = shiftsFixture('2026-09-15', { 502: YearMonthRange.startingAt(m('2026-10')) });

    expect(summary(await fx.calendar.execute(owner(501), m('2026-10'), m('2026-11')))).toEqual([
      '2026-10 502 delegable',
      '2026-11 502 -',
    ]);
  });

  it('rejects reversed or very long ranges', async () => {
    const fx = shiftsFixture('2026-09-15');

    await expect(fx.calendar.execute(admin, m('2026-10'), m('2026-09'))).rejects.toThrow(
      withCode('CALENDAR_RANGE_INVALID'),
    );
    await expect(fx.calendar.execute(admin, m('2026-01'), m('2029-01'))).rejects.toThrow(
      withCode('CALENDAR_RANGE_INVALID'),
    );
    await expect(fx.calendar.execute(admin, m('2026-01'), m('2028-12'))).resolves.toHaveLength(36);
  });

  it('describes the current shift, the next one and who is inactive', async () => {
    const fx = shiftsFixture('2026-10-03', { 302: YearMonthRange.startingAt(m('2026-10')) });

    const current = await fx.calendar.current(owner(501));

    expect(String(current.today)).toBe('2026-10-03');
    expect([current.current.month, current.current.scheduledUnit].map(String)).toEqual([
      '2026-10',
      '502',
    ]);
    expect(current.current.canDelegate).toBe(true);
    expect([current.next.month, current.next.scheduledUnit].map(String)).toEqual([
      '2026-12',
      '401',
    ]);
    expect(current.inactiveUnits.map(String)).toEqual(['302']);
  });
});

describe('DelegateShift', () => {
  const skip = {
    from: m('2026-10'),
    to: m('2026-11'),
    delegateUnit: u(501),
    reason: 'SKIPPED_SHIFT',
  } as const;

  it('records the outgoing owner’s handover and charges the skipped depto', async () => {
    const fx = shiftsFixture('2026-10-02');

    const delegation = await fx.delegate.execute(owner(501), skip);

    expect([delegation.originalUnit, delegation.delegateUnit].map(String)).toEqual(['502', '501']);
    expect(fx.charges.summary()).toEqual([
      '502:2026-10:SHIFT_SKIP_PENALTY 50000',
      '502:2026-11:SHIFT_SKIP_PENALTY 50000',
    ]);
    expect(fx.audit.actions).toEqual(['SHIFT_DELEGATION_CREATED', 'CHARGE_ADDED', 'CHARGE_ADDED']);
    expect(fx.audit.entries[0]?.change).toMatchObject({
      entity: 'shift_delegation',
      entityLabel: '502 → 501',
      changes: [
        { field: 'months', before: null, after: '2026-10..2026-11' },
        { field: 'originalUnit', before: null, after: 502 },
        { field: 'delegateUnit', before: null, after: 501 },
        { field: 'reason', before: null, after: 'SKIPPED_SHIFT' },
        { field: 'active', before: null, after: true },
      ],
    });
  });

  it('lets the next owner skip only one month, covered by anyone active', async () => {
    const fx = shiftsFixture('2026-09-20');

    await fx.delegate.execute(owner(501), { ...skip, to: m('2026-10'), delegateUnit: u(101) });

    expect(fx.charges.summary()).toEqual(['502:2026-10:SHIFT_SKIP_PENALTY 50000']);
  });

  it('holds owners to the handover rules', async () => {
    const fx = shiftsFixture('2026-10-02');
    const attempt = (actor: ReturnType<typeof owner>, command: Partial<typeof skip> = {}) =>
      fx.delegate.execute(actor, { ...skip, ...command });

    await expect(attempt(owner(401))).rejects.toThrow(withCode('NOT_RESPONSIBLE'));
    await expect(attempt(owner(501), { from: m('2026-11') })).rejects.toThrow(
      withCode('HANDOVER_INVALID'),
    );
    await expect(attempt(owner(501), { reason: 'OTHER' } as never)).rejects.toThrow(
      withCode('HANDOVER_INVALID'),
    );
    await expect(shiftsFixture('2026-10-06').delegate.execute(owner(501), skip)).rejects.toThrow(
      withCode('OUTSIDE_WRITE_WINDOW'),
    );
    expect(fx.audit.entries).toEqual([]);
    expect(fx.delegations.rows.size).toBe(0);
  });

  it('lets the superadmin cover an inactive depto, with no penalty', async () => {
    const fx = shiftsFixture('2026-11-10', { 401: YearMonthRange.startingAt(m('2026-12')) });

    await fx.delegate.execute(admin, {
      from: m('2026-12'),
      to: m('2027-01'),
      delegateUnit: u(402),
      reason: 'INACTIVE_UNIT',
    });

    expect(fx.charges.summary()).toEqual([]);
    expect(fx.audit.actions).toEqual(['SHIFT_DELEGATION_CREATED']);
  });

  it('lets the outgoing owner cover an inactive depto at the handover (ADR-0031)', async () => {
    const fx = shiftsFixture('2026-12-02', { 401: YearMonthRange.startingAt(m('2026-12')) });
    const cover = {
      from: m('2026-12'),
      to: m('2027-01'),
      delegateUnit: u(402),
      reason: 'INACTIVE_UNIT' as const,
    };

    await expect(fx.delegate.execute(owner(401), cover)).rejects.toThrow(
      withCode('NOT_RESPONSIBLE'),
    );
    await fx.delegate.execute(owner(502), cover);

    expect(fx.charges.summary()).toEqual([]);
    expect(fx.audit.entries.map((e) => [e.actor, e.change.action])).toEqual([
      [owner(502), 'SHIFT_DELEGATION_CREATED'],
    ]);
    // After the grace days it is the superadmin's again.
    const late = shiftsFixture('2026-12-06', { 401: YearMonthRange.startingAt(m('2026-12')) });
    await expect(late.delegate.execute(owner(502), cover)).rejects.toThrow(
      withCode('OUTSIDE_WRITE_WINDOW'),
    );
  });

  it('rejects overlaps and reversed ranges without recording anything', async () => {
    const fx = shiftsFixture('2026-10-02');
    await fx.delegate.execute(owner(501), skip);

    await expect(
      fx.delegate.execute(admin, {
        ...skip,
        from: m('2026-11'),
        delegateUnit: u(402),
        reason: 'OTHER',
      }),
    ).rejects.toThrow(withCode('DELEGATIONS_OVERLAP'));
    await expect(
      fx.delegate.execute(admin, { ...skip, from: m('2026-11'), to: m('2026-10') }),
    ).rejects.toThrow(withCode('DELEGATION_INVALID'));
    expect(fx.audit.actions).toHaveLength(3);
  });
});

describe('a closed month', () => {
  it('freezes its delegations and their penalties until it is reopened', async () => {
    const fx = shiftsFixture('2026-12-03');
    const { id } = await fx.delegate.execute(admin, {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(501),
      reason: 'SKIPPED_SHIFT',
    });
    fx.months.set('2026-10', 'CLOSED').set('2026-11', 'OPEN');

    await expect(fx.cancel.execute(admin, id)).rejects.toThrow(withCode('DELEGATION_MONTH_CLOSED'));
    expect(fx.charges.summary()).toHaveLength(2);

    fx.months.set('2026-10', 'OPEN');
    await fx.cancel.execute(admin, id);
    expect(fx.charges.summary()).toEqual([]);
  });

  it('cannot be delegated', async () => {
    const fx = shiftsFixture('2026-12-03');
    fx.months.set('2026-12', 'CLOSED');
    await expect(
      fx.delegate.execute(admin, {
        from: m('2026-12'),
        to: m('2026-12'),
        delegateUnit: u(402),
        reason: 'OTHER',
      }),
    ).rejects.toThrow(withCode('DELEGATION_MONTH_CLOSED'));
    expect(fx.audit.actions).toEqual([]);
  });
});

describe('CancelDelegation', () => {
  it('cancels the delegation and takes the penalties back', async () => {
    const fx = shiftsFixture('2026-10-02');
    const { id } = await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(501),
      reason: 'SKIPPED_SHIFT',
    });

    const cancelled = await fx.cancel.execute(admin, id);

    expect(cancelled.isActive).toBe(false);
    expect(fx.charges.summary()).toEqual([]);
    expect(fx.audit.actions.slice(3)).toEqual([
      'SHIFT_DELEGATION_CANCELLED',
      'CHARGE_REMOVED',
      'CHARGE_REMOVED',
    ]);
    expect(fx.audit.entries[3]?.change.changes).toEqual([
      { field: 'active', before: true, after: false },
    ]);
    const months = await fx.calendar.execute(admin, m('2026-10'), m('2026-10'));
    expect(months[0]?.delegation).toBeNull();
  });

  it('lets the outgoing owner take back their handover during the grace days', async () => {
    const fx = shiftsFixture('2026-10-02');
    const { id } = await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(401),
      reason: 'SKIPPED_SHIFT',
    });

    await expect(fx.cancel.execute(owner(401), id)).rejects.toThrow(withCode('NOT_RESPONSIBLE'));
    fx.clock.advanceDays(4); // 6 October
    await expect(fx.cancel.execute(owner(501), id)).rejects.toThrow(
      withCode('OUTSIDE_WRITE_WINDOW'),
    );
    fx.clock.advanceDays(-1); // 5 October
    const cancelled = await fx.cancel.execute(owner(501), id);

    expect(cancelled.isActive).toBe(false);
    expect(fx.charges.summary()).toEqual([]);
    expect(fx.audit.entries.at(-3)?.actor).toEqual(owner(501));
  });

  it('leaves to the superadmin a delegation that is not a handover', async () => {
    const fx = shiftsFixture('2026-10-02');
    const { id } = await fx.delegate.execute(admin, {
      from: m('2026-11'),
      to: m('2026-11'),
      delegateUnit: u(402),
      reason: 'OTHER',
    });

    await expect(fx.cancel.execute(owner(501), id)).rejects.toThrow(withCode('HANDOVER_INVALID'));
    await expect(fx.cancel.execute(admin, 'nope')).rejects.toThrow(
      withCode('DELEGATION_NOT_FOUND'),
    );
    await fx.cancel.execute(admin, id);
    await expect(fx.cancel.execute(admin, id)).rejects.toThrow(
      withCode('DELEGATION_ALREADY_CANCELLED'),
    );
    expect(fx.charges.summary()).toEqual([]);
  });
});

const day = (date: { toString(): string } | null) => (date ? String(date) : null);

describe('Shift deadlines and handovers (phase 29)', () => {
  it('gives both months of a shift the same last day to close them', async () => {
    const fx = shiftsFixture('2026-10-02');
    const calendar = await fx.calendars.execute(m('2026-08'), m('2027-01'));

    expect(day(calendar.closeBy(m('2026-10')))).toBe('2026-12-05');
    expect(day(calendar.closeBy(m('2026-11')))).toBe('2026-12-05');
    expect(day(calendar.closeBy(m('2026-12')))).toBe('2027-02-05');
  });

  it('follows a skipped shift: the covering depto closes all its months by the same day', async () => {
    const fx = shiftsFixture('2026-09-15');
    await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(501),
      reason: 'SKIPPED_SHIFT',
    });
    const calendar = await fx.calendars.execute(m('2026-08'), m('2026-12'));

    expect(day(calendar.closeBy(m('2026-08')))).toBe('2026-12-05');
    expect(calendar.administratorsOf(m('2026-10')).map((unit) => unit.value)).toEqual([501]);
    // 501 goes on into October, so nobody hands over then; both leave in December.
    expect(calendar.handoverInto(m('2026-10'))).toBeNull();
    const december = calendar.handoverInto(m('2026-12'));
    expect(december?.units.map((unit) => unit.value)).toEqual([502, 501]);
    expect(day(december?.lastDay ?? null)).toBe('2026-12-05');
  });

  it('leaves the months of an inactive depto nobody covers without a deadline', async () => {
    const fx = shiftsFixture('2027-01-10', {
      402: YearMonthRange.between(m('2027-02'), m('2027-03')),
    });
    const calendar = await fx.calendars.execute(m('2027-01'), m('2027-04'));

    expect(calendar.closeBy(m('2027-02'))).toBeNull();
    expect(calendar.administratorsOf(m('2027-02'))).toEqual([]);
    expect(calendar.handoverInto(m('2027-02'))?.units.map((unit) => unit.value)).toEqual([401]);
    expect(calendar.handoverInto(m('2027-04'))).toBeNull();
    // Before the rotation nobody answers, so nobody hands over into its first month.
    expect(calendar.handoverInto(m('2026-08'))).toBeNull();
  });
});

describe('GetShiftCalendar: penalties and the rotation (phase 29)', () => {
  it('marks the penalty of each skipped month, and tells where the rotation starts', async () => {
    const fx = shiftsFixture('2026-09-15');
    await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(501),
      reason: 'SKIPPED_SHIFT',
    });

    const months = await fx.calendar.execute(owner(401), m('2026-09'), m('2026-12'));
    expect(months.map((month) => month.skipPenalty?.centavos ?? null)).toEqual([
      null,
      50_000,
      50_000,
      null,
    ]);
    expect(String((await fx.calendar.current(owner(401))).rotationStart)).toBe('2026-08');
  });
});

describe('GetShiftSchedule', () => {
  it('lists a range by period, with a delegation, its penalty and an inactive depto', async () => {
    const fx = shiftsFixture('2026-09-15', {
      402: YearMonthRange.between(m('2027-02'), m('2027-03')),
    });
    await fx.delegate.execute(owner(501), {
      from: m('2026-10'),
      to: m('2026-11'),
      delegateUnit: u(501),
      reason: 'SKIPPED_SHIFT',
    });

    const schedule = await fx.schedule.execute(m('2026-07'), m('2027-03'));
    expect(
      schedule.periods.map(({ months, scheduledUnit }) =>
        [
          `${months[0]?.month}..${months.at(-1)?.month}`,
          scheduledUnit.value,
          months.map((month) => month.administrators.map((unit) => unit.value).join('+') || '-'),
          months.map((month) => day(month.closeBy) ?? '-'),
          months.map((month) => month.skipPenalty?.centavos ?? 0),
        ].join(' | '),
      ),
    ).toEqual([
      // July 2026 is before the rotation: its period is cut to the range, and nobody holds it.
      '2026-07..2026-07 | 102 | - | - | 0',
      '2026-08..2026-09 | 501 | 501,501 | 2026-12-05,2026-12-05 | 0,0',
      '2026-10..2026-11 | 502 | 501,501 | 2026-12-05,2026-12-05 | 50000,50000',
      '2026-12..2027-01 | 401 | 401,401 | 2027-02-05,2027-02-05 | 0,0',
      '2027-02..2027-03 | 402 | -,- | -,- | 0,0',
    ]);
  });

  it('asks for 1 to 36 months', async () => {
    const fx = shiftsFixture('2026-09-15');
    await expect(fx.schedule.execute(m('2026-10'), m('2026-09'))).rejects.toThrow(
      withCode('CALENDAR_RANGE_INVALID'),
    );
    await expect(fx.schedule.execute(m('2026-01'), m('2029-01'))).rejects.toThrow(
      withCode('CALENDAR_RANGE_INVALID'),
    );
  });
});
