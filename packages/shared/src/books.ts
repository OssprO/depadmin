import { z } from 'zod';
import { localDateSchema, unitNumberSchema, yearMonthSchema } from './units.js';

/** Money travels as integer centavos, never as floats. */
export const centavosSchema = z.number().int();

export const MOVEMENT_CATEGORIES = [
  'UNIT_PAYMENT',
  'OTHER_INCOME',
  'GARBAGE',
  'CLEANING',
  'OTHER_EXPENSE',
] as const;
export const movementCategorySchema = z.enum(MOVEMENT_CATEGORIES);
export type MovementCategory = z.infer<typeof movementCategorySchema>;

/**
 * What each category requires, for the forms. The backend's domain enforces the same table
 * (`CATEGORY_RULES` in the cashbook module) and has the last word.
 */
export const CATEGORY_RULES: Readonly<
  Record<
    MovementCategory,
    {
      direction: 'IN' | 'OUT';
      unit: boolean;
      description: boolean;
      week: boolean;
      /** Whether it may say how it was paid (phase 31). */
      paymentMethod: boolean;
    }
  >
> = {
  UNIT_PAYMENT: {
    direction: 'IN',
    unit: true,
    description: false,
    week: false,
    paymentMethod: true,
  },
  OTHER_INCOME: {
    direction: 'IN',
    unit: false,
    description: true,
    week: false,
    paymentMethod: false,
  },
  GARBAGE: { direction: 'OUT', unit: false, description: false, week: true, paymentMethod: false },
  CLEANING: {
    direction: 'OUT',
    unit: false,
    description: false,
    week: false,
    paymentMethod: false,
  },
  OTHER_EXPENSE: {
    direction: 'OUT',
    unit: false,
    description: true,
    week: false,
    paymentMethod: false,
  },
};

/** How a depto paid (phase 31): optional, and «sin indicar» for the payments before it. */
export const PAYMENT_METHODS = ['CASH', 'TRANSFER', 'DEPOSIT'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

/** ISO day of week of a `YYYY-MM-DD` date (1 = Monday … 7 = Sunday), in any time zone. */
export function isoDayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
}

/** Long enough for a payment's observations, which the report prints for its depto. */
export const DESCRIPTION_MAX_LENGTH = 500;

/** `POST /api/movements` and `PUT /api/movements/:id` (the whole row). */
export const movementRequestSchema = z
  .object({
    date: localDateSchema,
    category: movementCategorySchema,
    amount: centavosSchema.positive('El importe debe ser mayor que cero'),
    unit: unitNumberSchema.nullable(),
    description: z
      .string()
      .trim()
      .max(DESCRIPTION_MAX_LENGTH, `Usa como máximo ${DESCRIPTION_MAX_LENGTH} caracteres`)
      .nullable(),
    /** Garbage only: the Monday of the week the row pays for. */
    week: localDateSchema.nullable(),
    /** Depto payments only, and optional: null (or left out) is «sin indicar». */
    paymentMethod: paymentMethodSchema.nullable().default(null),
  })
  .superRefine((row, context) => {
    const rule = CATEGORY_RULES[row.category];
    if (rule.week && row.week === null) {
      context.addIssue({ code: 'custom', path: ['week'], message: 'Elige la semana que se paga' });
    }
    if (!rule.week && row.week !== null) {
      context.addIssue({ code: 'custom', path: ['week'], message: 'Este tipo no lleva semana' });
    }
    if (row.week !== null && isoDayOfWeek(row.week) !== 1) {
      context.addIssue({ code: 'custom', path: ['week'], message: 'La semana empieza en lunes' });
    }
    if (rule.unit && row.unit === null) {
      context.addIssue({ code: 'custom', path: ['unit'], message: 'Elige el depto que pagó' });
    }
    if (!rule.unit && row.unit !== null) {
      context.addIssue({ code: 'custom', path: ['unit'], message: 'Este tipo no lleva depto' });
    }
    if (!rule.paymentMethod && row.paymentMethod !== null) {
      context.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'Este tipo no lleva forma de pago',
      });
    }
    if (rule.description && !row.description) {
      context.addIssue({
        code: 'custom',
        path: ['description'],
        message: 'Describe el movimiento',
      });
    }
  });
export type MovementRequest = z.infer<typeof movementRequestSchema>;

export const chargeTypeSchema = z.enum(['MAINTENANCE_FEE', 'SHIFT_SKIP_PENALTY']);
export type ChargeType = z.infer<typeof chargeTypeSchema>;

/** The part of a payment that went to one charge. */
export const paymentCoverageSchema = z.object({
  month: yearMonthSchema,
  type: chargeTypeSchema,
  amount: centavosSchema,
  /** Whether this payment finished paying the charge. */
  settles: z.boolean(),
});
export type PaymentCoverage = z.infer<typeof paymentCoverageSchema>;

/** The files a row can carry (ADR-0036): photos and PDFs, told apart by their bytes. */
export const ATTACHMENT_MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
/** The largest file accepted, and the most a row can have. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_MOVEMENT = 5;

/** A file backing a row: a ticket, an invoice. `GET …/attachments/:id` gives its bytes. */
export const attachmentSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  mediaType: z.enum(ATTACHMENT_MEDIA_TYPES),
  size: z.number().int().positive(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

/**
 * Where a depto payment's receipt stands (phase 32, ADR-0044): not issued yet, issued by
 * the shift administrator as it reads now, or changed after its last issue (the payment
 * was corrected), so it must be issued again.
 */
export const RECEIPT_ISSUE_STATES = ['NOT_ISSUED', 'ISSUED', 'CHANGED'] as const;
export const receiptIssueStateSchema = z.enum(RECEIPT_ISSUE_STATES);
export type ReceiptIssueState = z.infer<typeof receiptIssueStateSchema>;

export const movementSchema = z.object({
  id: z.uuid(),
  date: localDateSchema,
  category: movementCategorySchema,
  amount: centavosSchema,
  unit: unitNumberSchema.nullable(),
  description: z.string().nullable(),
  /** For a garbage row: the Monday of the week it pays for. */
  week: localDateSchema.nullable(),
  /** For a depto payment, how it was paid; null for «sin indicar» and for any other row. */
  paymentMethod: paymentMethodSchema.nullable(),
  /** For a depto payment: the charges it covered, oldest first. */
  coverage: z.array(paymentCoverageSchema),
  /** A live depto payment's folio, for its receipt; null for any other row. */
  receiptNumber: z.number().int().positive().nullable(),
  /** Where a live depto payment's receipt stands (phase 32); null for any other row. */
  receiptIssue: receiptIssueStateSchema.nullable(),
  /** Its files, oldest first. */
  attachments: z.array(attachmentSchema),
});
export type Movement = z.infer<typeof movementSchema>;

export const accountSummarySchema = z.object({
  unit: unitNumberSchema,
  /** Adeudo. */
  outstanding: centavosSchema,
  /** Adelanto: paid ahead, not yet applied. */
  credit: centavosSchema,
});
export type AccountSummary = z.infer<typeof accountSummarySchema>;

/** `POST /api/movements/cleaning-visits`: several visits at once, one row per date. */
export const cleaningVisitsRequestSchema = z.object({
  dates: z
    .array(localDateSchema)
    .min(1, 'Marca al menos un día')
    .max(31)
    .refine((dates) => new Set(dates).size === dates.length, 'Cada día va una sola vez'),
  /** Per visit. */
  amount: centavosSchema.positive('El importe debe ser mayor que cero'),
});
export type CleaningVisitsRequest = z.infer<typeof cleaningVisitsRequestSchema>;

export const garbageWeekStatusSchema = z.enum(['PAID', 'PENDING', 'UPCOMING']);
export type GarbageWeekStatus = z.infer<typeof garbageWeekStatusSchema>;

/** A week of garbage in the month: paid by a row, or a pending suggestion (counts nowhere). */
export const garbageWeekSchema = z.object({
  /** Monday. */
  week: localDateSchema,
  /** Saturday, the suggested payday; it decides which month lists the week. */
  payday: localDateSchema,
  /** Pending from the Sunday after its payday, in the building's day; upcoming before. */
  status: garbageWeekStatusSchema,
  /** The row that pays for it, which may be dated in another month. */
  paidBy: z.object({ id: z.uuid(), date: localDateSchema }).nullable(),
  /** The date a new row proposes: the payday, or today before it. Pending weeks: the payday. */
  suggestedDate: localDateSchema,
});
export type GarbageWeek = z.infer<typeof garbageWeekSchema>;

/** What to pay the cleaning person for one Monday-to-Sunday week. */
export const cleaningPayoutSchema = z.object({
  weekStart: localDateSchema,
  /** Visits of the week, including those in the neighbouring month when it crosses one. */
  dates: z.array(localDateSchema),
  total: centavosSchema,
});
export type CleaningPayout = z.infer<typeof cleaningPayoutSchema>;

export const monthStatusSchema = z.enum(['NOT_OPENED', 'OPEN', 'CLOSED']);
export type MonthStatus = z.infer<typeof monthStatusSchema>;

/** `GET /api/months/:month`: the month's live report, the turn admin's main screen. */
export const monthlyReportSchema = z.object({
  month: yearMonthSchema,
  status: monthStatusSchema,
  /** False until the superadmin sets where the books start. */
  reportingStarted: z.boolean(),
  /**
   * A month of the building's history, before the cut-over: transcribed from its paper, with
   * no fees, accounts or shift on the platform. Only the superadmin writes it.
   */
  historical: z.boolean(),
  /**
   * The depto whose shift it is and those that answer for it (two with a delegation; none
   * while an inactive depto has no cover). Null for the history and before the rotation.
   */
  administration: z
    .object({ scheduledUnit: unitNumberSchema, responsibleUnits: z.array(unitNumberSchema) })
    .nullable(),
  /** Null until the month is opened. */
  balances: z.object({ opening: centavosSchema, closing: centavosSchema }).nullable(),
  totals: z.object({
    income: centavosSchema,
    expense: centavosSchema,
    byCategory: z.record(movementCategorySchema, centavosSchema),
  }),
  /** Live rows by date. */
  movements: z.array(movementSchema),
  canWrite: z.boolean(),
  canOpen: z.boolean(),
  /**
   * The caller is the shift administrator of the month (or its delegate) within the write
   * window, so they may issue its payments' receipts. Never the superadmin.
   */
  canIssueReceipts: z.boolean(),
  /** The month is over and open, the one before it is closed, and the caller may close it. */
  canClose: z.boolean(),
  /** Closed, and the caller is the superadmin. */
  canReopen: z.boolean(),
  /** Amounts to prefill, from the rates in force that month. */
  suggestions: z
    .object({
      maintenanceFee: centavosSchema,
      cleaningPerVisit: centavosSchema,
      garbageWeekly: centavosSchema,
    })
    .nullable(),
  accounts: z.array(accountSummarySchema),
  /** The month's garbage weeks: the ones whose Saturday falls in it. */
  garbageWeeks: z.array(garbageWeekSchema),
  /** Weekly cleaning payouts for the weeks that touch the month. */
  cleaningPayouts: z.array(cleaningPayoutSchema),
});
export type MonthlyReport = z.infer<typeof monthlyReportSchema>;

export const openMonthResponseSchema = z.object({ opened: z.array(yearMonthSchema) });

/** One opened month in the history: its report in four figures. */
export const monthHistoryEntrySchema = z.object({
  month: yearMonthSchema,
  status: monthStatusSchema.exclude(['NOT_OPENED']),
  openingBalance: centavosSchema,
  income: centavosSchema,
  expense: centavosSchema,
  /** Frozen once closed; live while open. The newest month's is the cash on hand. */
  closingBalance: centavosSchema,
  /** Of the building's history, before the cut-over. */
  historical: z.boolean(),
  canClose: z.boolean(),
  canReopen: z.boolean(),
});
export type MonthHistoryEntry = z.infer<typeof monthHistoryEntrySchema>;

/** `GET /api/months`: every opened month, newest first. */
export const monthHistorySchema = z.object({
  reportingStarted: z.boolean(),
  months: z.array(monthHistoryEntrySchema),
});
export type MonthHistory = z.infer<typeof monthHistorySchema>;

/** Where the books start: the first month and the cash on hand at its beginning. */
export const reportingStartSchema = z.object({
  month: yearMonthSchema,
  openingBalance: centavosSchema.nonnegative('El saldo no puede ser negativo'),
});
export type ReportingStart = z.infer<typeof reportingStartSchema>;

export const reportingStartResponseSchema = z.object({
  start: reportingStartSchema
    .extend({
      /**
       * The first month kept live (fees, accounts, shifts, audit). Later than `month` when
       * the books start with the building's history, whose months come before it.
       */
      cutover: yearMonthSchema,
    })
    .nullable(),
});
export type ReportingStartResponse = z.infer<typeof reportingStartResponseSchema>;

export const chargeStatusSchema = z.enum(['PAID', 'PARTIAL', 'UNPAID']);

export const accountStatementSchema = accountSummarySchema.extend({
  /** Its live payments, oldest first, each with its receipt's folio. */
  payments: z.array(
    z.object({
      id: z.uuid(),
      date: localDateSchema,
      amount: centavosSchema,
      receiptNumber: z.number().int().positive().nullable(),
    }),
  ),
  lines: z.array(
    z.object({
      month: yearMonthSchema,
      type: chargeTypeSchema,
      amount: centavosSchema,
      paid: centavosSchema,
      outstanding: centavosSchema,
      status: chargeStatusSchema,
    }),
  ),
});
export type AccountStatement = z.infer<typeof accountStatementSchema>;

export const accountListResponseSchema = z.array(accountSummarySchema);

/** One debt carried into the books: a month (or what was left of it) or a penalty. */
export const openingDebtSchema = z.object({
  month: yearMonthSchema,
  type: chargeTypeSchema,
  amount: centavosSchema.positive('El importe debe ser mayor que cero'),
});
export type OpeningDebt = z.infer<typeof openingDebtSchema>;

/** `PUT /api/opening-balances/:unit`: a depto's whole opening balance (initial load). */
export const openingBalanceRequestSchema = z.object({
  debts: z.array(openingDebtSchema).max(120),
  credit: centavosSchema.nonnegative('El adelanto no puede ser negativo'),
});
export type OpeningBalanceRequest = z.infer<typeof openingBalanceRequestSchema>;

export const openingBalanceSchema = openingBalanceRequestSchema.extend({
  unit: unitNumberSchema,
});
export type OpeningBalance = z.infer<typeof openingBalanceSchema>;

/** `GET /api/opening-balances`: what every depto carried into the books. */
export const openingBalancesSchema = z.object({
  /** The first month of the books; every debt is from before it. */
  start: yearMonthSchema,
  /** Fixed once the first month is closed. */
  locked: z.boolean(),
  balances: z.array(openingBalanceSchema),
});
export type OpeningBalances = z.infer<typeof openingBalancesSchema>;

/** `GET /api/accounts/:unit/statement.pdf`: today, or as it stood when a closed month ended. */
export const statementQuerySchema = z.object({ through: yearMonthSchema.optional() });
export type StatementQuery = z.infer<typeof statementQuerySchema>;

/** `GET /api/movements.csv?from=2026-08&to=2026-10`: the rows of those months. */
export const movementsExportQuerySchema = z
  .object({ from: yearMonthSchema, to: yearMonthSchema })
  .refine(({ from, to }) => from <= to, {
    message: 'El mes final no puede ser anterior al inicial',
    path: ['to'],
  });
export type MovementsExportQuery = z.infer<typeof movementsExportQuerySchema>;

/** The most months one balance PDF holds: a whole administration, or a year. */
export const MAX_REPORT_RANGE_MONTHS = 12;

/**
 * `GET /api/report.pdf?from=2026-08&to=2026-11`: those months' reports in one PDF, one after
 * the other, as the consolidated balances shared on paper.
 */
export const reportRangeQuerySchema = movementsExportQuerySchema;
export type ReportRangeQuery = MovementsExportQuery;
