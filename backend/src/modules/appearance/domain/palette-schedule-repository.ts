import type { LocalDate } from '../../../shared-kernel/index.js';
import type { PaletteSchedule } from './palette-schedule.js';

export interface PaletteScheduleRepository {
  /** Fails with `PALETTES_OVERLAP` when another one shares a day (a race the check missed). */
  add(schedule: PaletteSchedule): Promise<void>;
  findById(id: string): Promise<PaletteSchedule | null>;
  remove(id: string): Promise<void>;
  /** The schedules that share a day with `from`..`to`. */
  findOverlapping(from: LocalDate, to: LocalDate): Promise<PaletteSchedule[]>;
  /** The ones whose last day is `day` or later, earliest first. */
  findEndingOnOrAfter(day: LocalDate): Promise<PaletteSchedule[]>;
}

export const PALETTE_SCHEDULE_REPOSITORY = Symbol('PaletteScheduleRepository');
