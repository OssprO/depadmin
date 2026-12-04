import { z } from 'zod';
import { activityEventSchema } from './activity.js';
import { roleSchema } from './auth.js';
import { centavosSchema } from './books.js';
import { localDateSchema, unitNumberSchema, yearMonthSchema } from './units.js';

// The home's widgets (phase 41), all in one `GET /api/dashboard`.

/** A widget's figures, or that they could not be read; `null`, it is not for this account. */
const widget = <T extends z.ZodType>(data: T) =>
  z
    .discriminatedUnion('ok', [
      z.object({ ok: z.literal(true), data }),
      z.object({ ok: z.literal(false) }),
    ])
    .nullable();

/** Whose home it is, which decides the order of its widgets. */
export const dashboardAudienceSchema = z.enum(['SUPERADMIN', 'ADMINISTRATOR', 'OWNER', 'READER']);
export type DashboardAudience = z.infer<typeof dashboardAudienceSchema>;

const expenseTotalsSchema = z.object({
  cleaning: centavosSchema,
  garbage: centavosSchema,
  other: centavosSchema,
  total: centavosSchema,
});
export type ExpenseTotals = z.infer<typeof expenseTotalsSchema>;

/**
 * How a depto paid a month's fee: in full by the month's end (or ahead), after it, not in
 * full yet, or it had none (inactive).
 */
export const feeStatusSchema = z.enum(['ON_TIME', 'LATE', 'OWED', 'NONE']);
export type FeeStatus = z.infer<typeof feeStatusSchema>;

/** The jobs the API runs on a schedule, by the name it reports them. */
export const scheduledJobSchema = z.enum([
  'open-current-month',
  'close-reforms',
  'purge-expired-sessions',
  'purge-files',
  'send-reminders',
  'deliver-emails',
]);
export type ScheduledJob = z.infer<typeof scheduledJobSchema>;

export const dashboardSchema = z.object({
  today: localDateSchema,
  month: yearMonthSchema,
  audience: dashboardAudienceSchema,
  /** The month's and the year's expenses by type, as the summary adds them up. */
  expenses: widget(
    z.object({
      month: yearMonthSchema,
      /** Null while the month has not opened. */
      thisMonth: expenseTotalsSchema.nullable(),
      year: z.number().int(),
      thisYear: expenseTotalsSchema,
    }),
  ),
  /** This month's collection: deptos up to date (nothing owed from earlier months). */
  collection: widget(
    z.object({
      month: yearMonthSchema,
      fees: z
        .object({ charged: centavosSchema, paid: centavosSchema, owed: centavosSchema })
        .nullable(),
      units: z.number().int(),
      upToDate: z.number().int(),
      owing: z.array(
        z.object({ unit: unitNumberSchema, outstanding: centavosSchema, overdue: centavosSchema }),
      ),
    }),
  ),
  /** The cash at each month's end over the last year, and how many months of expense it pays. */
  cash: widget(
    z.object({
      balances: z.array(z.object({ month: yearMonthSchema, closingBalance: centavosSchema })),
      balance: centavosSchema,
      averageExpense: centavosSchema.nullable(),
      averagedMonths: z.number().int(),
      monthsCovered: z.number().nullable(),
    }),
  ),
  /** The activity calendar's next seven days that have something. */
  week: widget(
    z.object({
      from: localDateSchema,
      to: localDateSchema,
      days: z.array(z.object({ date: localDateSchema, events: z.array(activityEventSchema) })),
    }),
  ),
  biggestExpenses: widget(
    z.object({
      year: z.number().int(),
      rows: z.array(
        z.object({
          date: localDateSchema,
          description: z.string().nullable(),
          amount: centavosSchema,
        }),
      ),
    }),
  ),
  rates: widget(
    z.object({
      maintenanceFee: centavosSchema,
      cleaningPerVisit: centavosSchema,
      garbageWeekly: centavosSchema,
    }),
  ),
  myUnit: widget(
    z.object({
      unit: unitNumberSchema,
      outstanding: centavosSchema,
      thisMonth: centavosSchema,
      earlier: centavosSchema,
      nextShift: z
        .object({ start: yearMonthSchema, end: yearMonthSchema, current: z.boolean() })
        .nullable(),
      payments: z.array(z.object({ month: yearMonthSchema, fee: feeStatusSchema })),
    }),
  ),
  /** The superadmin's: the version, the backups, the jobs, the email queue, accounts to expire. */
  system: widget(
    z.object({
      version: z.string(),
      backups: z.object({
        lastNightly: z.iso.datetime().nullable(),
        lastLocal: z.iso.datetime().nullable(),
      }),
      jobs: z.array(
        z.object({
          name: scheduledJobSchema,
          lastRunAt: z.iso.datetime().nullable(),
          failed: z.boolean(),
          late: z.boolean(),
        }),
      ),
      emails: z.object({
        delivers: z.boolean(),
        pending: z.number().int(),
        oldestPendingAt: z.iso.datetime().nullable(),
        failed: z.number().int(),
        expired: z.number().int(),
        since: z.iso.datetime(),
      }),
      expiring: z.array(
        z.object({
          username: z.string(),
          role: roleSchema,
          unit: unitNumberSchema.nullable(),
          expiresOn: localDateSchema,
        }),
      ),
    }),
  ),
});
export type Dashboard = z.infer<typeof dashboardSchema>;
