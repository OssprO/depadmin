import { Injectable } from '@nestjs/common';
import { translateViolations } from '../../../platform/prisma/db-errors.js';
import { fromDbDate, toDbDate } from '../../../platform/prisma/db-values.js';
import type { PaletteSchedule as PaletteScheduleRow } from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { ConflictError, type LocalDate } from '../../../shared-kernel/index.js';
import { PaletteSchedule, type PaletteScheduleRepository } from '../domain/index.js';

const toDomain = (row: PaletteScheduleRow): PaletteSchedule =>
  PaletteSchedule.restore({
    id: row.id,
    palette: row.palette,
    from: fromDbDate(row.startsOn),
    to: fromDbDate(row.endsOn),
  });

@Injectable()
export class PrismaPaletteScheduleRepository implements PaletteScheduleRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async add(schedule: PaletteSchedule): Promise<void> {
    await translateViolations(
      () =>
        this.database.db.paletteSchedule.create({
          data: {
            id: schedule.id,
            palette: schedule.palette,
            startsOn: toDbDate(schedule.from),
            endsOn: toDbDate(schedule.to),
          },
        }),
      {
        palette_schedule_no_overlap: () =>
          new ConflictError(
            'PALETTES_OVERLAP',
            `${schedule.from}..${schedule.to} overlaps another`,
          ),
      },
    );
  }

  async findById(id: string): Promise<PaletteSchedule | null> {
    const row = await this.database.db.paletteSchedule.findUnique({ where: { id } });
    return row && toDomain(row);
  }

  async remove(id: string): Promise<void> {
    await this.database.db.paletteSchedule.deleteMany({ where: { id } });
  }

  async findOverlapping(from: LocalDate, to: LocalDate): Promise<PaletteSchedule[]> {
    const rows = await this.database.db.paletteSchedule.findMany({
      where: { startsOn: { lte: toDbDate(to) }, endsOn: { gte: toDbDate(from) } },
      orderBy: { startsOn: 'asc' },
    });
    return rows.map(toDomain);
  }

  async findEndingOnOrAfter(day: LocalDate): Promise<PaletteSchedule[]> {
    const rows = await this.database.db.paletteSchedule.findMany({
      where: { endsOn: { gte: toDbDate(day) } },
      orderBy: { startsOn: 'asc' },
    });
    return rows.map(toDomain);
  }
}
