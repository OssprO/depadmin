import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scheduledJobSchema } from '@depadmin/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type Actor,
  type LocalDate,
  Money,
  UnitNumber,
  YearMonth,
} from '../../../shared-kernel/index.js';
import { expense, garbage, otherIncome, payment, pesos } from '../../cashbook/domain/testing.js';
import { ListExpiringAccounts } from '../../identity/application/index.js';
import { InMemoryUserRepository } from '../../identity/application/testing.js';
import { User } from '../../identity/domain/index.js';
import { GetOutboxStatus } from '../../mail/application/index.js';
import { OutboxMessage } from '../../mail/domain/index.js';
import { FakeEmailSender, InMemoryOutboxRepository } from '../../mail/application/testing.js';
import { booksFixture } from '../../reports/application/testing.js';
import { admin, owner } from '../../shifts/application/testing.js';
import { GetDashboard, type Widget } from './get-dashboard.js';
import {
  type BackupFacts,
  type JobRunFact,
  SCHEDULED_JOBS,
  type SystemFacts,
} from './system-facts.js';

const MODULES = join(dirname(fileURLToPath(import.meta.url)), '../..');

const m = (text: string) => YearMonth.parse(text);
const u = (n: number) => UnitNumber.of(n);
const reader = (unit: number | null): Actor => ({
  role: 'READER',
  userId: 'u-reader',
  unit: unit === null ? null : u(unit),
});

/** The figures of a widget that loaded; fails the spec otherwise. */
function data<T>(widget: Widget<T> | null): T {
  if (!widget?.ok) throw new Error(`The widget did not load: ${JSON.stringify(widget)}`);
  return widget.data;
}

class FakeSystemFacts implements SystemFacts {
  runs: JobRunFact[] = [];
  backupFacts: BackupFacts = { lastNightly: null, lastLocal: null };
  version = () => 'v1.12.0';
  jobRuns = () => Promise.resolve(this.runs);
  backups = () => Promise.resolve(this.backupFacts);
}

/**
 * The books from August 2026 with $5,000, as the summary's spec has them, on 3 October:
 * August and September closed, October open. 401 pays August and September in August; 402
 * pays in September, which goes to its August fee; 501 pays both months on 1 October.
 */
async function threeMonths(started = true) {
  const fx = booksFixture('2026-10-03');
  if (started) {
    await fx.setStart.execute(admin, { month: m('2026-08'), openingBalance: pesos(5000) });
    await fx.open.execute(admin, m('2026-10'));
    for (const row of [
      payment('2026-08-05', 401, 1400),
      garbage('2026-08-08', '2026-08-03'),
      expense('2026-08-10', 'CLEANING', 270),
      expense('2026-08-20', 'OTHER_EXPENSE', 120, 'Focos'),
      payment('2026-09-30', 402, 700),
      otherIncome('2026-09-12', 500, 'Cooperación'),
      expense('2026-09-20', 'OTHER_EXPENSE', 2500, 'Bomba de agua'),
      expense('2026-09-21', 'OTHER_EXPENSE', 120, 'Escoba'),
      payment('2026-10-01', 501, 1400),
      expense('2026-10-02', 'OTHER_EXPENSE', 300, 'Pintura'),
    ]) {
      await fx.add.execute(admin, row);
    }
    await fx.close.execute(admin, m('2026-08'));
    await fx.close.execute(admin, m('2026-09'));
  }
  const users = new InMemoryUserRepository();
  const outbox = new InMemoryOutboxRepository();
  const facts = new FakeSystemFacts();
  const dashboard = new GetDashboard(
    fx.getStart,
    fx.summary,
    fx.accounts,
    fx.activity,
    fx.cashbook,
    fx.calendars,
    fx.rates,
    new GetOutboxStatus(outbox, new FakeEmailSender(), fx.clock),
    new ListExpiringAccounts(users, fx.clock),
    facts,
    fx.clock,
  );
  return { fx, dashboard, users, outbox, facts };
}

const money = (amount: Money) => String(amount);

describe('GetDashboard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('adds up the month’s and the year’s expenses by type, as the summary does', async () => {
    const { fx, dashboard } = await threeMonths();

    const expenses = data((await dashboard.execute(owner(401))).expenses);

    const summary = await fx.summary.execute(m('2026-01'), m('2026-12'));
    expect(money(expenses.thisYear.total)).toBe(money(summary.expense));
    expect(money(expenses.thisYear.other)).toBe(money(summary.byCategory.OTHER_EXPENSE));
    expect(expenses).toMatchObject({ year: 2026, month: m('2026-10') });
    expect(
      [expenses.thisYear.cleaning, expenses.thisYear.garbage, expenses.thisYear.other].map(money),
    ).toEqual(['270.00', '150.00', '3040.00']);
    expect(expenses.thisMonth && money(expenses.thisMonth.total)).toBe('300.00');
  });

  it('counts the deptos up to date: nothing owed from earlier months', async () => {
    const { dashboard } = await threeMonths();

    const collection = data((await dashboard.execute(owner(401))).collection);

    // 401 paid ahead and 501 caught up on the 1st; October's fee is not late yet.
    expect(collection).toMatchObject({ units: 10, upToDate: 2 });
    expect(collection.fees && Object.values(collection.fees).map(money)).toEqual([
      '7000.00',
      '0.00',
      '7000.00',
    ]);
    expect(
      collection.owing.map((row) => [row.unit.value, money(row.outstanding), money(row.overdue)]),
    ).toEqual([
      ...[101, 102, 201, 202, 301, 302, 502].map((unit) => [unit, '2100.00', '1400.00']),
      [402, '1400.00', '700.00'],
      [401, '700.00', '0.00'],
      [501, '700.00', '0.00'],
    ]);
  });

  it('follows the cash month by month, and how many months of expense it pays', async () => {
    const { fx, dashboard } = await threeMonths();

    const cash = data((await dashboard.execute(owner(401))).cash);

    const summary = await fx.summary.execute(m('2026-08'), m('2026-10'));
    expect(cash.balances.map((row) => [String(row.month), money(row.closingBalance)])).toEqual(
      summary.months.map((figures) => [String(figures.month), money(figures.closingBalance)]),
    );
    expect(money(cash.balance)).toBe('5540.00');
    // August and September are over: (540 + 2,620) / 2. October is still going.
    expect(cash.averagedMonths).toBe(2);
    expect(cash.averageExpense && money(cash.averageExpense)).toBe('1580.00');
    expect(cash.monthsCovered).toBe(3.5);
  });

  it('lists what comes this week, a handover once and without the cleaning visits', async () => {
    const { fx, dashboard } = await threeMonths();
    await fx.add.execute(admin, expense('2026-10-03', 'CLEANING', 270));

    const week = data((await dashboard.execute(owner(401))).week);

    expect([String(week.from), String(week.to)]).toEqual(['2026-10-03', '2026-10-09']);
    // 501's handover runs to the 5th, its last day to close August and September.
    expect(
      week.days.map(({ date, events }) => [String(date), events.map((event) => event.kind)]),
    ).toEqual([
      ['2026-10-03', ['HANDOVER', 'GARBAGE']],
      ['2026-10-05', ['CLOSE_DEADLINE']],
    ]);
  });

  it('crosses into next month when the week does', async () => {
    const { fx, dashboard } = await threeMonths();
    fx.clock.advanceDays(56);

    const week = data((await dashboard.execute(owner(401))).week);

    const dates = week.days.map(({ date }: { date: LocalDate }) => String(date));
    expect(String(week.to)).toBe('2026-12-04');
    // 401's shift starts on 1 December.
    expect(dates).toContain('2026-12-01');
  });

  it('names the year’s three biggest other expenses, and the rates in force', async () => {
    const { dashboard } = await threeMonths();

    const home = await dashboard.execute(owner(401));

    expect(
      data(home.biggestExpenses).rows.map((row) => [row.description, money(row.amount)]),
    ).toEqual([
      ['Bomba de agua', '2500.00'],
      ['Pintura', '300.00'],
      ['Focos', '120.00'],
    ]);
    const rates = data(home.rates);
    expect([rates.maintenanceFee, rates.cleaningPerVisit, rates.garbageWeekly].map(money)).toEqual([
      '700.00',
      '270.00',
      '150.00',
    ]);
  });

  it('tells a depto what it owes, its next shift and how it paid each month', async () => {
    const { dashboard } = await threeMonths();

    const mine = data((await dashboard.execute(owner(402))).myUnit);

    expect([mine.outstanding, mine.thisMonth, mine.earlier].map(money)).toEqual([
      '1400.00',
      '700.00',
      '700.00',
    ]);
    // 501, 502, 401 and then 402, two months each from August.
    expect(mine.nextShift).toEqual({ start: m('2027-02'), end: m('2027-03'), current: false });
    expect(mine.payments.map(({ month, fee }) => [String(month), fee])).toEqual([
      ['2026-08', 'LATE'],
      ['2026-09', 'OWED'],
      ['2026-10', 'OWED'],
    ]);
    const holder = data((await dashboard.execute(owner(502))).myUnit);
    expect(holder.nextShift).toEqual({ start: m('2026-10'), end: m('2026-11'), current: true });
  });

  it('orders the home by who it is for', async () => {
    const { dashboard } = await threeMonths();

    const audience = async (actor: Actor) => (await dashboard.execute(actor)).audience;

    expect(await audience(admin)).toBe('SUPERADMIN');
    // 502 holds October; 501 is only closing its months.
    expect(await audience(owner(502))).toBe('ADMINISTRATOR');
    expect(await audience(owner(501))).toBe('OWNER');
    expect(await audience(reader(302))).toBe('READER');
  });

  it('gives a depto’s widget only to its accounts, and the system only to the superadmin', async () => {
    const { dashboard } = await threeMonths();

    const ofReader = await dashboard.execute(reader(302));
    expect(data(ofReader.myUnit).unit).toEqual(u(302));
    expect(ofReader.system).toBeNull();
    const ofAccountant = await dashboard.execute(reader(null));
    expect(ofAccountant.myUnit).toBeNull();
    const ofSuperadmin = await dashboard.execute(admin);
    expect(ofSuperadmin.myUnit).toBeNull();
    expect(ofSuperadmin.system?.ok).toBe(true);
  });

  it('shows nothing of the books before they start, and the rest still', async () => {
    const { dashboard } = await threeMonths(false);

    const home = await dashboard.execute(owner(402));

    expect([home.expenses, home.collection, home.cash, home.biggestExpenses]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(home.week?.ok).toBe(true);
    expect(home.rates?.ok).toBe(true);
    const mine = data(home.myUnit);
    expect(money(mine.outstanding)).toBe('0.00');
    expect(mine.payments).toEqual([]);
    expect(mine.nextShift?.start).toEqual(m('2027-02'));
  });

  it('keeps every other widget when one fails', async () => {
    const { fx, dashboard } = await threeMonths();
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(fx.activity, 'execute').mockRejectedValue(new Error('boom'));
    vi.spyOn(fx.rates, 'forMonth').mockRejectedValue(new Error('boom'));

    const home = await dashboard.execute(owner(401));

    expect(home.week).toEqual({ ok: false });
    expect(home.rates).toEqual({ ok: false });
    for (const widget of [home.expenses, home.collection, home.cash, home.myUnit]) {
      expect(widget?.ok).toBe(true);
    }
    expect(logged).toHaveBeenCalledWith('The home could not load week', expect.any(Error));

    // Without the shift calendar, an owner's home is an owner's, and its depto fails alone.
    vi.spyOn(fx.calendars, 'execute').mockRejectedValue(new Error('boom'));
    const withoutShifts = await dashboard.execute(owner(502));
    expect(withoutShifts.audience).toBe('OWNER');
    expect(withoutShifts.myUnit).toEqual({ ok: false });
    expect(withoutShifts.cash?.ok).toBe(true);
  });

  it('tells the superadmin the version, the backups, the jobs, the emails and who expires', async () => {
    const { fx, dashboard, users, outbox, facts } = await threeMonths();
    const now = fx.clock.now();
    const hoursAgo = (hours: number) => now.plusSeconds(-hours * 3600);
    facts.runs = [
      { name: 'open-current-month', lastRunAt: hoursAgo(10), failed: false, lastSuccessAt: null },
      { name: 'send-reminders', lastRunAt: hoursAgo(3), failed: true, lastSuccessAt: null },
      { name: 'purge-files', lastRunAt: hoursAgo(30), failed: false, lastSuccessAt: null },
      { name: 'deliver-emails', lastRunAt: hoursAgo(0.1), failed: false, lastSuccessAt: null },
    ];
    facts.backupFacts = { lastNightly: hoursAgo(5), lastLocal: null };
    const tenant = User.createReader(
      'u-tenant',
      'inquilino.302',
      { unit: u(302), expiresOn: fx.clock.today().plusDays(10) },
      'hash',
    );
    await users.save(tenant);
    const email = (id: string) =>
      OutboxMessage.enqueue(
        id,
        {
          kind: 'NOTICE',
          to: 'a@ejemplo.mx',
          subject: 'Aviso',
          paragraphs: ['Hola.'],
          action: null,
          urgent: false,
          sendBy: now.plusDays(3),
        },
        hoursAgo(2),
      );
    await outbox.add(email('waiting'));
    await outbox.add(email('refused').failed('550', true, hoursAgo(1)));

    const system = data((await dashboard.execute(admin)).system);

    expect(system.version).toBe('v1.12.0');
    expect(system.backups).toEqual({ lastNightly: hoursAgo(5), lastLocal: null });
    expect(system.jobs.map(({ name, failed, late }) => [name, failed, late])).toEqual([
      ['open-current-month', false, false],
      ['close-reforms', false, true],
      ['purge-expired-sessions', false, true],
      ['purge-files', false, true],
      ['send-reminders', true, false],
      ['deliver-emails', false, false],
    ]);
    expect(system.emails).toMatchObject({ pending: 1, failed: 1, expired: 0, delivers: true });
    expect(system.expiring.map((user) => user.username)).toEqual(['inquilino.302']);
  });

  it('watches every scheduled job, by the names the API answers', async () => {
    const sources = await Promise.all(
      (await readdir(MODULES, { recursive: true }))
        .filter((file) => /\/jobs\/[^/]+\.job\.ts$/.test(file))
        .map((file) => readFile(join(MODULES, file), 'utf8')),
    );
    const scheduled = sources.flatMap((source) =>
      [...source.matchAll(/@Cron\([^)]*name: '([^']+)'/g)].map((match) => match[1]),
    );
    const watched = SCHEDULED_JOBS.map((job) => job.name);
    expect([...watched].sort()).toEqual([...scheduled].sort());
    expect(watched).toEqual(scheduledJobSchema.options);
  });
});
