import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { type Palette, PALETTES, paletteProblems } from '@depadmin/shared';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  creationOf,
  type LocalDate,
  NotFoundError,
  removalOf,
  UNIT_OF_WORK,
  type UnitOfWork,
  ValidationError,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';
import {
  assertNoOverlap,
  PALETTE_SCHEDULE_REPOSITORY,
  PaletteSchedule,
  type PaletteScheduleRepository,
  paletteOn,
} from '../domain/index.js';
import { PALETTE_AUDIT, PaletteAuditAction } from './palette-audit.js';

/**
 * A palette must be in the catalog and pass WCAG AA in both themes: the catalog's pass by
 * their tests, and this keeps one that someday does not from reaching anyone's screen.
 */
export function assertUsablePalette(id: string, palette: Palette | undefined): void {
  if (!palette) throw new ValidationError('PALETTE_UNKNOWN', `No palette ${id} in the catalog`);
  const problems = paletteProblems(palette);
  if (problems.length > 0) {
    throw new ValidationError('PALETTE_CONTRAST_TOO_LOW', `${id}: ${problems.join('; ')}`);
  }
}

const catalog: Readonly<Record<string, Palette>> = PALETTES;

export interface SchedulePaletteCommand {
  readonly palette: string;
  readonly from: LocalDate;
  readonly to: LocalDate;
}

/**
 * The superadmin shows a palette from one day to another (phase 30b). How the app looks is
 * not a decision of the building, so it is the auxiliary's (ADR-0031, ADR-0041). Audited.
 */
@Injectable()
export class SchedulePalette {
  private readonly policy = new WriteAccessPolicy();

  constructor(
    @Inject(PALETTE_SCHEDULE_REPOSITORY) private readonly schedules: PaletteScheduleRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, command: SchedulePaletteCommand): Promise<PaletteSchedule> {
    this.policy.assertCanAdminister(actor);
    assertUsablePalette(command.palette, catalog[command.palette]);
    const schedule = PaletteSchedule.schedule({ id: randomUUID(), ...command }, this.clock.today());
    return this.unitOfWork.run(async () => {
      assertNoOverlap(schedule, await this.schedules.findOverlapping(schedule.from, schedule.to));
      await this.schedules.add(schedule);
      await this.audit.record(
        actor,
        creationOf(PALETTE_AUDIT, PaletteAuditAction.SCHEDULED, schedule),
      );
      return schedule;
    });
  }
}

/** The superadmin takes a schedule back, whether it started or not. Audited. */
@Injectable()
export class RemovePaletteSchedule {
  private readonly policy = new WriteAccessPolicy();

  constructor(
    @Inject(PALETTE_SCHEDULE_REPOSITORY) private readonly schedules: PaletteScheduleRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    this.policy.assertCanAdminister(actor);
    await this.unitOfWork.run(async () => {
      const schedule = await this.schedules.findById(id);
      if (!schedule) {
        throw new NotFoundError('PALETTE_SCHEDULE_NOT_FOUND', `No palette schedule ${id}`);
      }
      await this.schedules.remove(id);
      await this.audit.record(
        actor,
        removalOf(PALETTE_AUDIT, PaletteAuditAction.REMOVED, schedule),
      );
    });
  }
}

/** Today's schedule and the ones ahead, earliest first; the past ones are of no use. */
@Injectable()
export class ListPaletteSchedules {
  constructor(
    @Inject(PALETTE_SCHEDULE_REPOSITORY) private readonly schedules: PaletteScheduleRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  execute(): Promise<PaletteSchedule[]> {
    return this.schedules.findEndingOnOrAfter(this.clock.today());
  }
}

/** The palette of today, for every screen, signed in or not. */
@Injectable()
export class GetCurrentPalette {
  constructor(
    @Inject(PALETTE_SCHEDULE_REPOSITORY) private readonly schedules: PaletteScheduleRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<PaletteSchedule | null> {
    const today = this.clock.today();
    return paletteOn(await this.schedules.findOverlapping(today, today), today);
  }
}
