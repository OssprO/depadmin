import { beforeEach, describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { RecordingOutbox } from '../../../../test/support/outbox.js';
import {
  type Actor,
  LocalDate,
  UnitNumber,
  WriteAccessPolicy,
  YearMonth,
  YearMonthRange,
} from '../../../shared-kernel/index.js';
import { EmailRecipients, OwnersWhoCanSignIn } from '../../identity/application/index.js';
import { givenOwner, InMemoryUserRepository } from '../../identity/application/testing.js';
import { HmacUnsubscribeLinks } from '../../identity/infrastructure/hmac-unsubscribe-links.js';
import { admin, owner, shiftsFixture, u } from './testing.js';
import {
  AnswerTemporaryDelegation,
  GetTemporaryDelegation,
  RequestTemporaryDelegation,
} from './temporary-delegations.js';

const d = (text: string) => LocalDate.parse(text);
const m = (text: string) => YearMonth.parse(text);
const policy = new WriteAccessPolicy();

/**
 * 3 December 2026: 401 holds December and January. Every depto's owner can sign in but
 * 202's, and 302 has a confirmed address, so it gets the request by email.
 */
async function december(inactive: Record<number, YearMonthRange> = {}) {
  const fx = shiftsFixture('2026-12-03', inactive);
  const users = new InMemoryUserRepository();
  for (const unit of UnitNumber.all()) {
    const user = await givenOwner(users, unit, unit.value === 202 ? null : 'p');
    if (unit.value === 302 || unit.value === 401) {
      user.confirmEmail(user.requestEmail(`d${unit.value}@ejemplo.mx`));
      await users.save(user);
    }
  }
  const outbox = new RecordingOutbox(fx.unitOfWork);
  const recipients = new EmailRecipients(
    users,
    new HmacUnsubscribeLinks('a-secret-of-at-least-thirty-two-characters'),
    fx.clock,
  );
  const owners = new OwnersWhoCanSignIn(users, fx.clock);
  const audit = fx.audit;
  return {
    ...fx,
    outbox,
    request: new RequestTemporaryDelegation(
      fx.temporary,
      fx.unitOfWork,
      audit,
      fx.clock,
      outbox,
      fx.calendars,
      owners,
      recipients,
    ),
    answer: new AnswerTemporaryDelegation(
      fx.temporary,
      fx.unitOfWork,
      audit,
      fx.clock,
      outbox,
      fx.calendars,
      recipients,
    ),
    view: new GetTemporaryDelegation(fx.temporary, fx.clock, fx.calendars, owners),
    /** Whether `actor` may write `month` today, as the books ask. */
    mayWrite: async (actor: Actor, month: string) =>
      policy.decide({
        actor,
        month: m(month),
        today: fx.clock.today(),
        responsibility: await fx.calendars.execute(m(month)),
      }).allowed,
    governs: async (actor: Actor) =>
      policy.governs({
        actor,
        today: fx.clock.today(),
        responsibility: await fx.calendars.execute(fx.clock.today().yearMonth),
      }),
  };
}

type Fixture = Awaited<ReturnType<typeof december>>;

const fiveDays = { delegateUnit: u(302), startsOn: d('2026-12-05'), endsOn: d('2026-12-09') };

describe('a temporary delegation of the administration', () => {
  let fx: Fixture;
  beforeEach(async () => {
    fx = await december();
  });

  it('lets the depto that covers write and govern on its days only, without a penalty', async () => {
    const delegation = await fx.request.execute(owner(401), fiveDays);
    expect(await fx.mayWrite(owner(302), '2026-12')).toBe(false);
    await fx.answer.accept(owner(302), delegation.id);

    // Accepted on the 3rd for the 5th to the 9th.
    expect(await fx.mayWrite(owner(302), '2026-12')).toBe(false);
    fx.clock.advanceDays(2);
    expect(await fx.mayWrite(owner(302), '2026-12')).toBe(true);
    expect(await fx.governs(owner(302))).toBe(true);
    // 401 keeps writing; the shift is still 401's.
    expect(await fx.mayWrite(owner(401), '2026-12')).toBe(true);
    const calendar = await fx.calendars.execute(m('2026-12'));
    expect(calendar.administratorsOf(m('2026-12'))).toEqual([u(401)]);
    fx.clock.advanceDays(5); // The 10th.
    expect(await fx.mayWrite(owner(302), '2026-12')).toBe(false);
    expect(fx.charges.rows.size).toBe(0);
  });

  it('records every step in the log, and emails the request and the answer', async () => {
    const asked = await fx.request.execute(owner(401), fiveDays);
    await fx.answer.withdraw(owner(401), asked.id);
    const again = await fx.request.execute(owner(401), fiveDays);
    await fx.answer.reject(owner(302), again.id);
    const third = await fx.request.execute(owner(401), fiveDays);
    await fx.answer.accept(owner(302), third.id);
    await fx.answer.end(owner(302), third.id);

    expect(fx.audit.actions).toEqual([
      'TEMPORARY_DELEGATION_REQUESTED',
      'TEMPORARY_DELEGATION_WITHDRAWN',
      'TEMPORARY_DELEGATION_REQUESTED',
      'TEMPORARY_DELEGATION_REJECTED',
      'TEMPORARY_DELEGATION_REQUESTED',
      'TEMPORARY_DELEGATION_ACCEPTED',
      'TEMPORARY_DELEGATION_ENDED',
    ]);
    expect(fx.audit.entries.at(-1)!.change.changes).toContainEqual({
      field: 'endedBy',
      before: null,
      after: 'DELEGATE',
    });
    expect(fx.outbox.emails.map((email) => [email.kind, email.to])).toEqual([
      ['TEMPORARY_DELEGATION_REQUESTED', 'd302@ejemplo.mx'],
      ['TEMPORARY_DELEGATION_REQUESTED', 'd302@ejemplo.mx'],
      ['TEMPORARY_DELEGATION_REJECTED', 'd401@ejemplo.mx'],
      ['TEMPORARY_DELEGATION_REQUESTED', 'd302@ejemplo.mx'],
      ['TEMPORARY_DELEGATION_ACCEPTED', 'd401@ejemplo.mx'],
    ]);
    expect(fx.outbox.emails[0]!.paragraphs[0]).toBe(
      'El depto 401, que lleva la administración, te pide que la cubras del 5 de diciembre de 2026 al 9 de diciembre de 2026.',
    );
  });

  it('is asked only by the administrator, of an active depto whose owner can sign in', async () => {
    const inactive = await december({ 302: YearMonthRange.startingAt(m('2026-12')) });
    const tenant: Actor = { role: 'READER', userId: 'r', unit: u(401) };

    for (const [actor, code] of [
      [admin, 'SHIFT_ADMIN_ONLY'],
      [owner(502), 'SHIFT_ADMIN_ONLY'],
      [tenant, 'READ_ONLY'],
    ] as const) {
      await expect(fx.request.execute(actor, fiveDays)).rejects.toThrow(withCode(code));
    }
    await expect(
      fx.request.execute(owner(401), { ...fiveDays, delegateUnit: u(401) }),
    ).rejects.toThrow(withCode('TEMPORARY_DELEGATION_INVALID'));
    await expect(
      fx.request.execute(owner(401), { ...fiveDays, delegateUnit: u(202) }),
    ).rejects.toThrow(withCode('TEMPORARY_DELEGATE_UNAVAILABLE'));
    await expect(inactive.request.execute(owner(401), fiveDays)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATE_UNAVAILABLE'),
    );
    // Never past the period, which ends on 31 January.
    await expect(
      fx.request.execute(owner(401), { ...fiveDays, endsOn: d('2027-02-02') }),
    ).rejects.toThrow(withCode('TEMPORARY_DELEGATION_PAST_PERIOD'));
    const view = await fx.view.execute(owner(401));
    expect(view.canRequest).toBe(true);
    expect(view.lastDay).toEqual(d('2027-01-31'));
    expect(view.candidates.map((unit) => unit.value)).not.toContain(202);
    expect(view.candidates.map((unit) => unit.value)).not.toContain(401);
  });

  it('is one at a time, until it expires after 48 hours', async () => {
    const first = await fx.request.execute(owner(401), fiveDays);
    await expect(
      fx.request.execute(owner(401), { ...fiveDays, delegateUnit: u(301) }),
    ).rejects.toThrow(withCode('TEMPORARY_DELEGATION_EXISTS'));

    fx.clock.advanceDays(2); // 48 hours later: expired.
    await expect(fx.answer.accept(owner(302), first.id)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATION_EXPIRED'),
    );
    await fx.request.execute(owner(401), {
      ...fiveDays,
      delegateUnit: u(301),
      startsOn: d('2026-12-06'),
    });
    expect(fx.temporary.rows.get(first.id)!.status).toBe('EXPIRED');
  });

  it('is answered by its delegate, withdrawn by its administrator, ended by the superadmin', async () => {
    const delegation = await fx.request.execute(owner(401), fiveDays);
    const tenant: Actor = { role: 'READER', userId: 'r', unit: u(302) };

    await expect(fx.answer.accept(admin, delegation.id)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATION_NOT_YOURS'),
    );
    await expect(fx.answer.accept(owner(401), delegation.id)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATION_NOT_YOURS'),
    );
    await expect(fx.answer.accept(tenant, delegation.id)).rejects.toThrow(withCode('READ_ONLY'));
    await expect(fx.answer.withdraw(owner(302), delegation.id)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATION_NOT_YOURS'),
    );
    expect((await fx.view.execute(owner(302))).current?.actions).toEqual({
      accept: true,
      reject: true,
      withdraw: false,
      end: false,
    });

    await fx.answer.accept(owner(302), delegation.id);
    await expect(fx.answer.end(owner(502), delegation.id)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATION_NOT_YOURS'),
    );
    expect((await fx.view.execute(admin)).current?.actions.end).toBe(true);
    await fx.answer.end(admin, delegation.id);
    expect(fx.temporary.rows.get(delegation.id)!.endedBy).toBe('SUPERADMIN');
    expect((await fx.view.execute(owner(401))).current).toBeNull();
  });

  it('stops counting the moment the administrator takes it back', async () => {
    const delegation = await fx.request.execute(owner(401), {
      ...fiveDays,
      startsOn: d('2026-12-03'),
      endsOn: null,
    });
    await fx.answer.accept(owner(302), delegation.id);
    expect(await fx.mayWrite(owner(302), '2026-12')).toBe(true);

    await fx.answer.end(owner(401), delegation.id);

    expect(await fx.mayWrite(owner(302), '2026-12')).toBe(false);
  });

  it('never lets whoever covers delegate again or record the next handover', async () => {
    fx.clock.advanceDays(30); // 2 January 2027, still 401's period.
    const delegation = await fx.request.execute(owner(401), {
      delegateUnit: u(302),
      startsOn: d('2027-01-02'),
      endsOn: null,
    });
    await fx.answer.accept(owner(302), delegation.id);

    await expect(
      fx.request.execute(owner(302), {
        ...fiveDays,
        delegateUnit: u(301),
        startsOn: d('2027-01-03'),
        endsOn: null,
      }),
    ).rejects.toThrow(withCode('SHIFT_ADMIN_ONLY'));
    // 401 may already record who takes February; 302 may not.
    await expect(
      fx.delegate.execute(owner(302), {
        from: m('2027-02'),
        to: m('2027-03'),
        delegateUnit: u(301),
        reason: 'SKIPPED_SHIFT',
      }),
    ).rejects.toThrow(withCode('NOT_RESPONSIBLE'));
    const february = async (actor: Actor) =>
      (await fx.calendar.execute(actor, m('2027-02'), m('2027-02')))[0]!.canDelegate;
    expect(await february(owner(302))).toBe(false);
    expect(await february(owner(401))).toBe(true);
  });

  it('is accepted only while whoever asked still administers', async () => {
    fx.clock.advanceDays(59); // 31 January, 401's last day.
    const delegation = await fx.request.execute(owner(401), {
      delegateUnit: u(302),
      startsOn: d('2027-01-31'),
      endsOn: null,
    });

    fx.clock.advanceDays(1); // 1 February: 402's shift.

    await expect(fx.answer.accept(owner(302), delegation.id)).rejects.toThrow(
      withCode('TEMPORARY_DELEGATION_STALE'),
    );
  });
});
