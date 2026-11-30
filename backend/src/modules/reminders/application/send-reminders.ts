import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  MONTH_LEDGER,
  type MonthLedger,
  type MonthStatus,
  OUTBOX,
  type Outbox,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import { EmailRecipients } from '../../identity/application/index.js';
import { GetAccounts } from '../../reports/application/index.js';
import { LoadShiftCalendar } from '../../shifts/application/index.js';
import {
  type Due,
  keyOf,
  REMINDER_LOG,
  type ReminderFacts,
  type ReminderLog,
  remindersDue,
} from '../domain/index.js';
import { audienceOf, reminderEmail, topicOf } from './reminder-emails.js';

export interface ReminderRun {
  /** Why nothing was looked at: no provider to send them, or no books yet. */
  readonly skipped: 'NO_EMAIL_PROVIDER' | 'BOOKS_NOT_STARTED' | null;
  /** Reminders sent in this run, and the emails they took. */
  readonly sent: number;
  readonly emails: number;
}

/** What the job logs and tells healthchecks.io. */
export function describeRun(run: ReminderRun): string | null {
  if (run.skipped === 'NO_EMAIL_PROVIDER') return 'No reminders: emails are not set up';
  if (run.skipped === 'BOOKS_NOT_STARTED') return 'No reminders: the books have not started';
  return run.sent > 0 ? `Sent ${run.sent} reminders in ${run.emails} emails` : null;
}

/**
 * The daily reminders (ADR-0035): works out from the books which are due today and sends
 * the ones not sent yet, each in its own unit of work with the record that it went out, so
 * two runs at once never send one twice. Without an email provider it does nothing: a
 * reminder is worked out again every day, so once the provider is set up the ones still of
 * use go out, instead of having waited to expire in the outbox. Sending changes nothing in
 * the books, so it is not audited; `reminder_sent` is its record.
 */
@Injectable()
export class SendReminders {
  constructor(
    @Inject(MONTH_LEDGER) private readonly ledger: MonthLedger,
    private readonly calendars: LoadShiftCalendar,
    private readonly accounts: GetAccounts,
    private readonly recipients: EmailRecipients,
    @Inject(OUTBOX) private readonly outbox: Outbox,
    @Inject(REMINDER_LOG) private readonly log: ReminderLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<ReminderRun> {
    if (!this.outbox.delivers) return { skipped: 'NO_EMAIL_PROVIDER', sent: 0, emails: 0 };
    const facts = await this.facts();
    if (!facts) return { skipped: 'BOOKS_NOT_STARTED', sent: 0, emails: 0 };

    const now = this.clock.now();
    let sent = 0;
    let emails = 0;
    for (const reminder of remindersDue(facts)) {
      const recipients = await this.recipients.among(topicOf(reminder), audienceOf(reminder));
      // Nobody to tell yet: if someone confirms an address meanwhile, it goes out then.
      if (recipients.length === 0) continue;
      const claimed = await this.unitOfWork.run(async () => {
        if (!(await this.log.claim(keyOf(reminder), now))) return false;
        for (const recipient of recipients) {
          await this.outbox.enqueue(reminderEmail(reminder, recipient, facts.today, now));
        }
        return true;
      });
      if (!claimed) continue;
      sent += 1;
      emails += recipients.length;
    }
    return { skipped: null, sent, emails };
  }

  private async facts(): Promise<ReminderFacts | null> {
    const today = this.clock.today();
    const cutover = await this.ledger.cutover();
    if (!cutover) return null;
    const months = cutover.isAfter(today.yearMonth) ? [] : cutover.through(today.yearMonth);
    const [statuses, calendar, statements] = await Promise.all([
      Promise.all(months.map((month) => this.ledger.statusOf(month))),
      this.calendars.execute(cutover, today.yearMonth.next()),
      this.accounts.all(),
    ]);
    const status = new Map<string, MonthStatus>(
      months.map((month, i) => [String(month), statuses[i]!]),
    );
    const dues = new Map<number, Due[]>(
      statements.map((statement) => [
        statement.unit.value,
        statement.lines
          .filter((line) => line.outstanding.isPositive())
          .map(({ charge, outstanding }) => ({
            month: charge.month,
            type: charge.type,
            outstanding,
          })),
      ]),
    );
    return {
      today,
      cutover,
      statusOf: (month) => status.get(String(month)) ?? 'NOT_OPENED',
      responsibility: calendar,
      holdersOf: (month) => {
        const { scheduledUnit, delegation, responsibleUnits } = calendar.assignmentFor(month);
        const delegate = delegation?.delegateUnit;
        return {
          scheduled: scheduledUnit,
          administrators:
            delegate && responsibleUnits.includes(delegate) ? [delegate] : responsibleUnits,
        };
      },
      duesOf: (unit) => dues.get(unit.value) ?? [],
    };
  }
}
