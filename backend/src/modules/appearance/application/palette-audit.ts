import { PALETTES, type PaletteId } from '@depadmin/shared';
import type { AuditSubject } from '../../../shared-kernel/index.js';
import type { PaletteSchedule } from '../domain/index.js';

export const PaletteAuditAction = {
  SCHEDULED: 'PALETTE_SCHEDULED',
  REMOVED: 'PALETTE_SCHEDULE_REMOVED',
} as const;

/** A palette's schedule in the audit log, named as the catalog names it. */
export const PALETTE_AUDIT: AuditSubject<PaletteSchedule> = {
  entity: 'palette_schedule',
  id: (schedule) => schedule.id,
  label: (schedule) => PALETTES[schedule.palette as PaletteId]?.name ?? schedule.palette,
  snapshot: (schedule) => ({
    palette: schedule.palette,
    from: String(schedule.from),
    to: String(schedule.to),
  }),
};
