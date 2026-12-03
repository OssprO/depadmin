import { Injectable } from '@nestjs/common';
import { translateViolations } from '../../../platform/prisma/db-errors.js';
import {
  fromDbDate,
  fromDbInstant,
  fromDbMonth,
  toDbDate,
  toDbInstant,
  toDbMonth,
} from '../../../platform/prisma/db-values.js';
import type { TemporaryDelegation as Row } from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import {
  ConflictError,
  type LocalDate,
  UnitNumber,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import { TemporaryDelegation, type TemporaryDelegationRepository } from '../domain/index.js';

const toDomain = (row: Row): TemporaryDelegation =>
  TemporaryDelegation.restore({
    id: row.id,
    period: fromDbMonth(row.periodStart),
    administratorUnit: UnitNumber.of(row.administratorUnit),
    delegateUnit: UnitNumber.of(row.delegateUnit),
    requestedBy: row.requestedBy,
    requestedAt: fromDbInstant(row.requestedAt),
    startsOn: fromDbDate(row.startsOn),
    endsOn: row.endsOn && fromDbDate(row.endsOn),
    lastDay: fromDbDate(row.lastDay),
    status: row.status,
    respondedAt: row.respondedAt && fromDbInstant(row.respondedAt),
    acceptedOn: row.acceptedOn && fromDbDate(row.acceptedOn),
    endedAt: row.endedAt && fromDbInstant(row.endedAt),
    endedBy: row.endedBy,
  });

@Injectable()
export class PrismaTemporaryDelegationRepository implements TemporaryDelegationRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async lockById(id: string): Promise<TemporaryDelegation | null> {
    const { db } = this.database;
    await db.$queryRaw`SELECT 1 FROM temporary_delegation WHERE id = ${id}::uuid FOR UPDATE`;
    const row = await db.temporaryDelegation.findUnique({ where: { id } });
    return row && toDomain(row);
  }

  async ofPeriod(period: YearMonth): Promise<TemporaryDelegation[]> {
    const rows = await this.database.db.temporaryDelegation.findMany({
      where: { periodStart: toDbMonth(period) },
      orderBy: { requestedAt: 'desc' },
    });
    return rows.map(toDomain);
  }

  async acceptedBetween(from: LocalDate, to: LocalDate): Promise<TemporaryDelegation[]> {
    const rows = await this.database.db.temporaryDelegation.findMany({
      where: {
        status: 'ACCEPTED',
        startsOn: { lte: toDbDate(to) },
        lastDay: { gte: toDbDate(from) },
      },
    });
    return rows.map(toDomain);
  }

  async save(delegation: TemporaryDelegation): Promise<void> {
    const data = {
      status: delegation.status,
      respondedAt: delegation.respondedAt && toDbInstant(delegation.respondedAt),
      acceptedOn: delegation.acceptedOn && toDbDate(delegation.acceptedOn),
      endedAt: delegation.endedAt && toDbInstant(delegation.endedAt),
      endedBy: delegation.endedBy,
    };
    await translateViolations(
      () =>
        this.database.db.temporaryDelegation.upsert({
          where: { id: delegation.id },
          update: data,
          create: {
            id: delegation.id,
            periodStart: toDbMonth(delegation.period),
            administratorUnit: delegation.administratorUnit.value,
            delegateUnit: delegation.delegateUnit.value,
            requestedBy: delegation.requestedBy,
            requestedAt: toDbInstant(delegation.requestedAt),
            startsOn: toDbDate(delegation.startsOn),
            endsOn: delegation.endsOn && toDbDate(delegation.endsOn),
            lastDay: toDbDate(delegation.lastDay),
            ...data,
          },
        }),
      {
        temporary_delegation_one_open_per_period: () =>
          new ConflictError(
            'TEMPORARY_DELEGATION_EXISTS',
            `The period of ${delegation.id} already has an open delegation`,
          ),
      },
    );
  }
}
