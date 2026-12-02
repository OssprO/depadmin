import { ConflictError, type LocalDate, ValidationError } from '../../../shared-kernel/index.js';

export interface PaletteScheduleProps {
  readonly id: string;
  /** An id of the app's catalog (`PALETTES` in the shared package). */
  readonly palette: string;
  /** First and last day, both included, in the building's calendar. */
  readonly from: LocalDate;
  readonly to: LocalDate;
}

/**
 * A palette of accents shown from one day to another (phase 30b): Navidad in December, say.
 * Two never overlap, so each day has at most one. It only changes how the app looks.
 */
export class PaletteSchedule {
  private constructor(
    readonly id: string,
    readonly palette: string,
    readonly from: LocalDate,
    readonly to: LocalDate,
  ) {}

  /** A new schedule: in order, and not over already. */
  static schedule(props: PaletteScheduleProps, today: LocalDate): PaletteSchedule {
    const schedule = PaletteSchedule.restore(props);
    if (schedule.to.isBefore(today)) {
      throw new ValidationError(
        'PALETTE_PERIOD_OVER',
        `${schedule.from}..${schedule.to} ended before ${today}`,
      );
    }
    return schedule;
  }

  static restore({ id, palette, from, to }: PaletteScheduleProps): PaletteSchedule {
    if (to.isBefore(from)) {
      throw new ValidationError('PALETTE_PERIOD_INVALID', `${from}..${to} is reversed`);
    }
    return new PaletteSchedule(id, palette, from, to);
  }

  covers(day: LocalDate): boolean {
    return !day.isBefore(this.from) && !day.isAfter(this.to);
  }

  overlaps(other: PaletteSchedule): boolean {
    return !other.to.isBefore(this.from) && !other.from.isAfter(this.to);
  }
}

/** One palette a day: the candidate may not share a day with another schedule. */
export function assertNoOverlap(
  candidate: PaletteSchedule,
  existing: readonly PaletteSchedule[],
): void {
  const clash = existing.find((other) => other.id !== candidate.id && other.overlaps(candidate));
  if (clash) {
    throw new ConflictError(
      'PALETTES_OVERLAP',
      `${candidate.from}..${candidate.to} overlaps ${clash.from}..${clash.to}`,
    );
  }
}

/** The schedule that covers `today`, if any. */
export function paletteOn(
  schedules: readonly PaletteSchedule[],
  today: LocalDate,
): PaletteSchedule | null {
  return schedules.find((schedule) => schedule.covers(today)) ?? null;
}
