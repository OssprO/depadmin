import { z } from 'zod';
import { localDateSchema, unitNumberSchema, yearMonthSchema } from './units.js';

/** `GET /api/activity-calendar?month=2026-12`. */
export const activityCalendarQuerySchema = z.object({ month: yearMonthSchema });
export type ActivityCalendarQuery = z.infer<typeof activityCalendarQuerySchema>;

/** What happens in the building on a day (phase 29). Computed, never stored. */
export const activityEventSchema = z.discriminatedUnion('kind', [
  /** The first day of a shift period, and who administers it (empty: nobody covers it). */
  z.object({
    kind: z.literal('SHIFT_START'),
    period: z.object({ start: yearMonthSchema, end: yearMonthSchema }),
    scheduledUnit: unitNumberSchema,
    administrators: z.array(unitNumberSchema),
  }),
  /** A day of the handover: the outgoing deptos still act on their months until `lastDay`. */
  z.object({
    kind: z.literal('HANDOVER'),
    units: z.array(unitNumberSchema),
    lastDay: localDateSchema,
  }),
  /** The last day the months' administrators can close them, and whether they already did. */
  z.object({
    kind: z.literal('CLOSE_DEADLINE'),
    months: z.array(z.object({ month: yearMonthSchema, closed: z.boolean() })),
    units: z.array(unitNumberSchema),
  }),
  /** A garbage payday (Saturday): its week (by its Monday) is paid, pending or upcoming. */
  z.object({
    kind: z.literal('GARBAGE'),
    week: localDateSchema,
    status: z.enum(['PAID', 'PENDING', 'UPCOMING']),
  }),
  /** Cleaning visits recorded in the book that day. */
  z.object({
    kind: z.literal('CLEANING'),
    visits: z.number().int().positive(),
  }),
]);
export type ActivityEvent = z.infer<typeof activityEventSchema>;
export type ActivityEventKind = ActivityEvent['kind'];

export const activityCalendarSchema = z.object({
  month: yearMonthSchema,
  /** Today in the building. */
  today: localDateSchema,
  /** Every day of the month, in order, with its events (often none). */
  days: z.array(z.object({ date: localDateSchema, events: z.array(activityEventSchema) })),
});
export type ActivityCalendar = z.infer<typeof activityCalendarSchema>;
