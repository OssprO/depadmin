import { z } from 'zod';
import { localDateSchema, unitNumberSchema, yearMonthSchema } from './units.js';

/**
 * - `SKIPPED_SHIFT`: the scheduled depto did not take its shift; it pays the penalty.
 * - `INACTIVE_UNIT`: the scheduled depto is inactive; the superadmin assigns a cover.
 * - `OTHER`: any other agreed change.
 */
export const delegationReasonSchema = z.enum(['SKIPPED_SHIFT', 'INACTIVE_UNIT', 'OTHER']);
export type DelegationReason = z.infer<typeof delegationReasonSchema>;

export const shiftDelegationSchema = z.object({
  id: z.uuid(),
  from: yearMonthSchema,
  to: yearMonthSchema,
  originalUnit: unitNumberSchema,
  delegateUnit: unitNumberSchema,
  reason: delegationReasonSchema,
});
export type ShiftDelegation = z.infer<typeof shiftDelegationSchema>;

/** Who answers for one month. */
export const shiftMonthSchema = z.object({
  month: yearMonthSchema,
  /** The scheduled period (two months) the month belongs to. */
  period: z.object({ start: yearMonthSchema, end: yearMonthSchema }),
  scheduledUnit: unitNumberSchema,
  scheduledUnitActive: z.boolean(),
  /** The active delegation covering the month, if any. */
  delegation: shiftDelegationSchema.nullable(),
  /** Deptos whose owners can write the month; empty while an inactive depto has no cover. */
  responsibleUnits: z.array(unitNumberSchema),
  /** Whether the caller can delegate this month now. */
  canDelegate: z.boolean(),
  /** Whether the caller can cancel the month's delegation now. */
  canCancel: z.boolean(),
  /** Centavos the scheduled depto was charged for skipping the month, if it did. */
  skipPenalty: z.number().int().positive().nullable(),
});
export type ShiftMonth = z.infer<typeof shiftMonthSchema>;

export const MAX_CALENDAR_MONTHS = 36;

/** `GET /api/shifts/calendar?from=2026-08&to=2027-07`, and the PDF `GET /api/shifts.pdf`. */
export const shiftCalendarQuerySchema = z.object({ from: yearMonthSchema, to: yearMonthSchema });
export type ShiftCalendarQuery = z.infer<typeof shiftCalendarQuerySchema>;

export const shiftCalendarResponseSchema = z.array(shiftMonthSchema);

/** `GET /api/shifts/current`: for the dashboard. */
export const currentShiftResponseSchema = z.object({
  /** Today in the building. */
  today: localDateSchema,
  current: shiftMonthSchema,
  /** The first month of the next period. */
  next: shiftMonthSchema,
  /** Deptos inactive this month. */
  inactiveUnits: z.array(unitNumberSchema),
  /** The first month of the rotation: nobody holds a shift before it. */
  rotationStart: yearMonthSchema,
});
export type CurrentShiftResponse = z.infer<typeof currentShiftResponseSchema>;

/** `POST /api/shifts/delegations`. The depto it is taken from is the scheduled one. */
export const createDelegationRequestSchema = z
  .object({
    from: yearMonthSchema,
    to: yearMonthSchema,
    delegateUnit: unitNumberSchema,
    reason: delegationReasonSchema,
  })
  .refine((body) => body.from <= body.to, {
    path: ['to'],
    message: 'El último mes no puede ser anterior al primero',
  });
export type CreateDelegationRequest = z.infer<typeof createDelegationRequestSchema>;

/**
 * `POST /api/shifts/temporary-delegations` (phase 35, ADR-0045): the shift administrator
 * asks another depto to cover some days. `endsOn` null is «hasta que la retome».
 */
export const temporaryDelegationRequestSchema = z
  .object({
    delegateUnit: unitNumberSchema,
    startsOn: localDateSchema,
    endsOn: localDateSchema.nullable(),
  })
  .refine((body) => body.endsOn === null || body.startsOn <= body.endsOn, {
    path: ['endsOn'],
    message: 'El último día no puede ser anterior al primero',
  });
export type TemporaryDelegationRequest = z.infer<typeof temporaryDelegationRequestSchema>;

/**
 * Where an open temporary delegation stands today: waiting for an answer, accepted and
 * still to start, or in force.
 */
export const temporaryDelegationStateSchema = z.enum(['PENDING', 'SCHEDULED', 'ACTIVE']);
export type TemporaryDelegationState = z.infer<typeof temporaryDelegationStateSchema>;

export const temporaryDelegationSchema = z.object({
  id: z.uuid(),
  administratorUnit: unitNumberSchema,
  delegateUnit: unitNumberSchema,
  startsOn: localDateSchema,
  /** Null for «hasta que la retome». */
  endsOn: localDateSchema.nullable(),
  /** The last day it may run: the end of the administrator's period. */
  lastDay: localDateSchema,
  /** Once accepted, the first day it counts: the later of `startsOn` and the day accepted. */
  coversFrom: localDateSchema.nullable(),
  state: temporaryDelegationStateSchema,
  /** Until when an answer is awaited (48 hours after the request). */
  expiresAt: z.iso.datetime(),
  /** What the caller may do with it now. */
  actions: z.object({
    accept: z.boolean(),
    reject: z.boolean(),
    withdraw: z.boolean(),
    end: z.boolean(),
  }),
});
export type TemporaryDelegation = z.infer<typeof temporaryDelegationSchema>;

/** `GET /api/shifts/temporary-delegation`: the current period's, for everyone. */
export const temporaryDelegationResponseSchema = z.object({
  today: localDateSchema,
  /** The open one of the current period, if any. */
  current: temporaryDelegationSchema.nullable(),
  /** The caller administers in their own right and may ask now. */
  canRequest: z.boolean(),
  /** The last day a request may reach, for the caller. */
  lastDay: localDateSchema.nullable(),
  /** The deptos it may be asked to: active, with an owner who can sign in. */
  candidates: z.array(unitNumberSchema),
});
export type TemporaryDelegationResponse = z.infer<typeof temporaryDelegationResponseSchema>;
