import { z } from 'zod';
import { centavosSchema, movementCategorySchema, movementsExportQuerySchema } from './books.js';
import { localDateSchema, unitNumberSchema, yearMonthSchema } from './units.js';

// The summary of a year, or of any period of up to 24 months (phase 28).

export const MAX_SUMMARY_MONTHS = 24;

/** `GET /api/summary?from=2026-01&to=2026-12`, and its PDF. */
export const summaryQuerySchema = movementsExportQuerySchema;
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;

const byCategorySchema = z.record(movementCategorySchema, centavosSchema);

export const summaryMonthSchema = z.object({
  month: yearMonthSchema,
  status: z.enum(['OPEN', 'CLOSED']),
  /** Of the building's history, before the accounts start. */
  historical: z.boolean(),
  openingBalance: centavosSchema,
  income: centavosSchema,
  expense: centavosSchema,
  closingBalance: centavosSchema,
  byCategory: byCategorySchema,
});
export type SummaryMonth = z.infer<typeof summaryMonthSchema>;

/** `GET /api/summary`: only the opened months of the period count. */
export const summarySchema = z.object({
  from: yearMonthSchema,
  to: yearMonthSchema,
  months: z.array(summaryMonthSchema),
  openingBalance: centavosSchema,
  income: centavosSchema,
  expense: centavosSchema,
  closingBalance: centavosSchema,
  byCategory: byCategorySchema,
  /** The period's biggest other expenses, the biggest first. */
  biggestExpenses: z.array(
    z.object({ date: localDateSchema, description: z.string().nullable(), amount: centavosSchema }),
  ),
  /** The first month with accounts: fees and arrears are only from it. */
  cutover: yearMonthSchema,
  /** How each month's fees were paid: on time (or ahead), late, or not yet. */
  fees: z.array(
    z.object({
      month: yearMonthSchema,
      charged: centavosSchema,
      onTime: centavosSchema,
      late: centavosSchema,
      owed: centavosSchema,
    }),
  ),
  /** Each depto's debt as each month ended: months of fee owed, and what it owed in all. */
  arrears: z.array(
    z.object({
      unit: unitNumberSchema,
      months: z.array(
        z.object({ month: yearMonthSchema, monthsOwed: z.number().int(), owed: centavosSchema }),
      ),
    }),
  ),
});
export type Summary = z.infer<typeof summarySchema>;
