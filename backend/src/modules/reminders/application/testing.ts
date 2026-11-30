// In-memory adapters for the reminders use case specs. Excluded from the build.
import type { Instant } from '../../../shared-kernel/index.js';
import type { ReminderKey, ReminderLog } from '../domain/index.js';

/** The reminders sent, by `kind month recipient`. */
export class InMemoryReminderLog implements ReminderLog {
  readonly sent = new Map<string, Instant>();

  claim(key: ReminderKey, at: Instant): Promise<boolean> {
    const id = `${key.kind} ${String(key.month)} ${key.recipient}`;
    if (this.sent.has(id)) return Promise.resolve(false);
    this.sent.set(id, at);
    return Promise.resolve(true);
  }
}
