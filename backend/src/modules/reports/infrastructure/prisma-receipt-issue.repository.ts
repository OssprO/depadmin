import { Injectable } from '@nestjs/common';
import { translateViolations } from '../../../platform/prisma/db-errors.js';
import { fromDbInstant, toDbInstant } from '../../../platform/prisma/db-values.js';
import type { ReceiptIssue as IssueRow } from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { ConflictError, UnitNumber } from '../../../shared-kernel/index.js';
import type { ReceiptIssue, ReceiptIssueRepository } from '../domain/index.js';

const toDomain = (row: IssueRow): ReceiptIssue => ({
  id: row.id,
  movementId: row.movementId,
  folio: row.folio,
  fingerprint: row.fingerprint,
  issuedAt: fromDbInstant(row.issuedAt),
  issuedBy: { userId: row.issuedById, unit: UnitNumber.of(row.issuedByUnit) },
});

const ORDER = [{ issuedAt: 'asc' as const }, { id: 'asc' as const }];

@Injectable()
export class PrismaReceiptIssueRepository implements ReceiptIssueRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async ofMovements(movementIds: readonly string[]): Promise<ReceiptIssue[]> {
    if (movementIds.length === 0) return [];
    const rows = await this.database.db.receiptIssue.findMany({
      where: { movementId: { in: [...movementIds] } },
      orderBy: ORDER,
    });
    return rows.map(toDomain);
  }

  async ofFolio(folio: number): Promise<ReceiptIssue[]> {
    const rows = await this.database.db.receiptIssue.findMany({ where: { folio }, orderBy: ORDER });
    return rows.map(toDomain);
  }

  async add(issue: ReceiptIssue): Promise<void> {
    await translateViolations(
      () =>
        this.database.db.receiptIssue.create({
          data: {
            id: issue.id,
            movementId: issue.movementId,
            folio: issue.folio,
            fingerprint: issue.fingerprint,
            issuedAt: toDbInstant(issue.issuedAt),
            issuedById: issue.issuedBy.userId,
            issuedByUnit: issue.issuedBy.unit.value,
          },
        }),
      {
        receipt_issue_movement_id_fingerprint_key: () =>
          new ConflictError(
            'RECEIPT_ALREADY_ISSUED',
            `Receipt ${issue.folio} is already issued as it reads`,
          ),
      },
    );
  }
}
