import { z } from 'zod';
import { centavosSchema } from './books.js';
import { localDateSchema, yearMonthSchema } from './units.js';

// The building's rates (ADR-0031). The owners approve a change by vote (ADR-0038), and the
// shift administrator applies it, from a month that has not opened yet.

export const rateNameSchema = z.enum([
  'maintenanceFee',
  'cleaningPerVisit',
  'garbageWeekly',
  'shiftSkipPenalty',
]);
export type RateNameValue = z.infer<typeof rateNameSchema>;

export const RATE_AGREEMENT_MAX_LENGTH = 300;

/** `DELETE /api/rates/changes/:rate/:from`. */
export const rateChangeParamsSchema = z.object({ rate: rateNameSchema, from: yearMonthSchema });
export type RateChangeParams = z.infer<typeof rateChangeParamsSchema>;

export const rateChangeSchema = z.object({
  effectiveFrom: localDateSchema,
  amount: centavosSchema,
  /** Null for the initial values and the building's history. */
  agreement: z.object({ on: localDateSchema, summary: z.string() }).nullable(),
  /** The vote that approved it (phase 27b); null for one agreed in an assembly before. */
  reformId: z.uuid().nullable(),
});
export type RateChangeValue = z.infer<typeof rateChangeSchema>;

/** `GET /api/rates`: every rate with its history. Everyone may read it. */
export const ratesResponseSchema = z.object({
  /** Whether the caller can propose a change now: the shift administrator. */
  canChange: z.boolean(),
  rates: z.array(
    z.object({
      rate: rateNameSchema,
      /** In force today. */
      current: centavosSchema.nullable(),
      /** Oldest first, including the changes scheduled ahead. */
      history: z.array(
        rateChangeSchema.extend({
          /** Not in force yet. */
          upcoming: z.boolean(),
          /** Whether the caller can take it back now. */
          withdrawable: z.boolean(),
        }),
      ),
      /** The first month a new change can apply from. */
      earliestMonth: yearMonthSchema,
    }),
  ),
});
export type RatesResponse = z.infer<typeof ratesResponseSchema>;
