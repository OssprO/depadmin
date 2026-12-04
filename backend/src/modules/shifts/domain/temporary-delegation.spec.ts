import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { Instant, LocalDate, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import { TemporaryDelegation, type TemporaryDelegationProps } from './temporary-delegation.js';

const d = (text: string) => LocalDate.parse(text);
const at = (text: string) => Instant.ofEpochMillis(Date.parse(text));

/** 401 holds December and January; on 3 December it asks 302 to cover. */
const props = (overrides: Partial<TemporaryDelegationProps> = {}): TemporaryDelegationProps => ({
  id: 'td-1',
  period: YearMonth.parse('2026-12'),
  administratorUnit: UnitNumber.of(401),
  delegateUnit: UnitNumber.of(302),
  requestedBy: 'u-401',
  requestedAt: at('2026-12-03T18:00:00Z'),
  startsOn: d('2026-12-05'),
  endsOn: d('2026-12-10'),
  lastDay: d('2027-01-31'),
  ...overrides,
});
const ask = (overrides: Partial<TemporaryDelegationProps> = {}, today = '2026-12-03') =>
  TemporaryDelegation.request(props(overrides), d(today));

describe('a temporary delegation', () => {
  it('is asked of another depto, from today on, within the period', () => {
    expect(() => ask({ delegateUnit: UnitNumber.of(401) })).toThrow(
      withCode('TEMPORARY_DELEGATION_INVALID'),
    );
    expect(() => ask({ startsOn: d('2026-12-02') })).toThrow(
      withCode('TEMPORARY_DELEGATION_INVALID'),
    );
    expect(() => ask({ endsOn: d('2026-12-04') })).toThrow(
      withCode('TEMPORARY_DELEGATION_INVALID'),
    );
    expect(() => ask({ endsOn: d('2027-02-01') })).toThrow(
      withCode('TEMPORARY_DELEGATION_PAST_PERIOD'),
    );
    expect(ask({ startsOn: d('2026-12-03'), endsOn: null }).lastCoveredDay).toEqual(
      d('2027-01-31'),
    );
  });

  it('counts only once accepted, from the later of its first day and the day accepted', () => {
    const early = ask();
    expect(early.coversOn(d('2026-12-05'))).toBe(false);
    early.accept(at('2026-12-04T15:00:00Z'), d('2026-12-04'));
    expect(early.stateAt(at('2026-12-04T15:00:00Z'), d('2026-12-04'))).toBe('SCHEDULED');
    expect(early.coversOn(d('2026-12-04'))).toBe(false);
    expect(early.coversOn(d('2026-12-05'))).toBe(true);
    expect(early.coversOn(d('2026-12-10'))).toBe(true);
    expect(early.coversOn(d('2026-12-11'))).toBe(false);

    // Accepted after its first day: never back.
    const late = ask({ startsOn: d('2026-12-03') });
    late.accept(at('2026-12-04T15:00:00Z'), d('2026-12-04'));
    expect(late.firstCoveredDay).toEqual(d('2026-12-04'));
    expect(late.coversOn(d('2026-12-03'))).toBe(false);
    expect(late.stateAt(at('2026-12-04T15:00:00Z'), d('2026-12-04'))).toBe('ACTIVE');
  });

  it('expires 48 hours after the request, and is then free to settle', () => {
    const delegation = ask();
    const later = at('2026-12-05T18:00:00Z');

    expect(delegation.stateAt(at('2026-12-05T17:59:59Z'), d('2026-12-05'))).toBe('PENDING');
    expect(delegation.stateAt(later, d('2026-12-05'))).toBe('EXPIRED');
    expect(delegation.isOpenAt(later, d('2026-12-05'))).toBe(false);
    expect(() => delegation.accept(later, d('2026-12-05'))).toThrow(
      withCode('TEMPORARY_DELEGATION_EXPIRED'),
    );
    expect(delegation.settle(later, d('2026-12-05'))).toBe(true);
    expect(delegation.status).toBe('EXPIRED');
  });

  it('is answered once: rejected or withdrawn, it cannot be accepted', () => {
    const now = at('2026-12-03T19:00:00Z');
    const rejected = ask();
    rejected.reject(now);
    const withdrawn = ask();
    withdrawn.withdraw(now);

    for (const delegation of [rejected, withdrawn]) {
      expect(() => delegation.accept(now, d('2026-12-03'))).toThrow(
        withCode('TEMPORARY_DELEGATION_ANSWERED'),
      );
    }
  });

  it('stops counting the moment it is ended, and once past its last day', () => {
    const now = at('2026-12-06T15:00:00Z');
    const ended = ask();
    ended.accept(at('2026-12-03T19:00:00Z'), d('2026-12-03'));
    expect(ended.coversOn(d('2026-12-06'))).toBe(true);

    ended.end('ADMINISTRATOR', now, d('2026-12-06'));

    expect(ended.coversOn(d('2026-12-06'))).toBe(false);
    expect([ended.status, ended.endedBy]).toEqual(['ENDED', 'ADMINISTRATOR']);
    expect(() => ended.end('DELEGATE', now, d('2026-12-06'))).toThrow(
      withCode('TEMPORARY_DELEGATION_NOT_IN_FORCE'),
    );

    const finished = ask();
    finished.accept(at('2026-12-03T19:00:00Z'), d('2026-12-03'));
    expect(finished.stateAt(now, d('2026-12-11'))).toBe('ENDED');
    expect(finished.settle(now, d('2026-12-11'))).toBe(true);
    expect(finished.endedBy).toBe('DATE');
  });

  it('cannot be accepted once its days are over', () => {
    const oneDay = ask({ startsOn: d('2026-12-03'), endsOn: d('2026-12-03') });

    expect(() => oneDay.accept(at('2026-12-04T15:00:00Z'), d('2026-12-04'))).toThrow(
      withCode('TEMPORARY_DELEGATION_OVER'),
    );
  });
});
