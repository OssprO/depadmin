import type { Instant } from '../../../shared-kernel/index.js';
import type { ReminderKey } from './reminder.js';

/**
 * Port: the reminders already sent. Claiming one inside the unit of work that enqueues its
 * emails makes it go out once, even if the job runs twice at the same time.
 */
export interface ReminderLog {
  /** True if it had not been sent: it is recorded now, as sent at `at`. */
  claim(key: ReminderKey, at: Instant): Promise<boolean>;
}

export const REMINDER_LOG = Symbol('ReminderLog');
