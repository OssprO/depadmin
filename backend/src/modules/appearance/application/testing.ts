// In-memory wiring for the appearance use case specs. Excluded from the build.
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import type { LocalDate } from '../../../shared-kernel/index.js';
import { type PaletteSchedule, type PaletteScheduleRepository } from '../domain/index.js';
import {
  GetCurrentPalette,
  ListPaletteSchedules,
  RemovePaletteSchedule,
  SchedulePalette,
} from './palettes.js';

export class InMemoryPaletteScheduleRepository implements PaletteScheduleRepository {
  readonly rows = new Map<string, PaletteSchedule>();

  add(schedule: PaletteSchedule): Promise<void> {
    this.rows.set(schedule.id, schedule);
    return Promise.resolve();
  }

  findById(id: string): Promise<PaletteSchedule | null> {
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  remove(id: string): Promise<void> {
    this.rows.delete(id);
    return Promise.resolve();
  }

  findOverlapping(from: LocalDate, to: LocalDate): Promise<PaletteSchedule[]> {
    return Promise.resolve(
      [...this.rows.values()].filter((row) => !row.to.isBefore(from) && !row.from.isAfter(to)),
    );
  }

  findEndingOnOrAfter(day: LocalDate): Promise<PaletteSchedule[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => !row.to.isBefore(day))
        .sort((a, b) => a.from.compareTo(b.from)),
    );
  }
}

/** The appearance use cases on the given day, over in-memory storage. */
export function appearanceFixture(today: string) {
  const clock = FixedClock.on(today);
  const unitOfWork = new FakeUnitOfWork();
  const audit = new RecordingAuditTrail(unitOfWork);
  const schedules = new InMemoryPaletteScheduleRepository();
  return {
    clock,
    audit,
    schedules,
    schedule: new SchedulePalette(schedules, unitOfWork, audit, clock),
    remove: new RemovePaletteSchedule(schedules, unitOfWork, audit),
    list: new ListPaletteSchedules(schedules, clock),
    current: new GetCurrentPalette(schedules, clock),
  };
}
